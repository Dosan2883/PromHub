import type { SocialConnection } from "./social-store.js";
import type { SocialPlatform, SocialTrend, TrendPoint } from "./types.js";

export type LiveSocialMetric = {
  trend: SocialTrend;
  observedViews: number;
  observedLikes: number;
  followers: number;
};

const META_GRAPH_VERSION = process.env.PROMHUB_META_GRAPH_VERSION?.trim() || "v23.0";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function numberValue(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return 0;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

async function fetchJson(url: string | URL, accessToken: string): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = record(await response.json().catch(() => ({})));
  if (!response.ok) {
    const error = record(body.error);
    throw new Error(stringValue(error.message) ?? stringValue(body.detail) ?? `SNS 성과 조회에 실패했습니다. (${response.status})`);
  }
  return body;
}

async function fetchMetaCollection(initialUrl: URL, accessToken: string): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  const visited = new Set<string>();
  let nextUrl: URL | undefined = new URL(initialUrl);
  while (nextUrl) {
    const href = nextUrl.href;
    if (visited.has(href)) break;
    visited.add(href);
    const body = await fetchJson(nextUrl, accessToken);
    if (Array.isArray(body.data)) items.push(...body.data.map(record));
    const nextValue = stringValue(record(body.paging).next);
    if (!nextValue) break;
    const candidate = new URL(nextValue);
    if (candidate.protocol !== "https:" || candidate.hostname !== initialUrl.hostname) {
      throw new Error("SNS가 안전하지 않은 다음 페이지 주소를 반환했습니다.");
    }
    nextUrl = candidate;
  }
  return items;
}

async function fetchXCollection(initialUrl: URL, accessToken: string): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  const visitedTokens = new Set<string>();
  let paginationToken: string | undefined;
  do {
    const pageUrl = new URL(initialUrl);
    if (paginationToken) pageUrl.searchParams.set("pagination_token", paginationToken);
    const body = await fetchJson(pageUrl, accessToken);
    if (Array.isArray(body.data)) items.push(...body.data.map(record));
    const nextToken = stringValue(record(body.meta).next_token);
    if (!nextToken || visitedTokens.has(nextToken)) break;
    visitedTokens.add(nextToken);
    paginationToken = nextToken;
  } while (paginationToken);
  return items;
}

function isoDateOffset(daysAgo: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function dateRange(periodDays: number): string[] {
  return Array.from({ length: periodDays }, (_, index) => isoDateOffset(periodDays - index - 1));
}

function dateFrom(value: unknown): string | undefined {
  const text = stringValue(value);
  if (!text) return undefined;
  const parsed = new Date(text);
  return Number.isNaN(parsed.valueOf()) ? undefined : parsed.toISOString().slice(0, 10);
}

function pointMap(periodDays: number, followers: number): Map<string, TrendPoint> {
  return new Map(dateRange(periodDays).map((date) => [date, { date, views: 0, likes: 0, followers }]));
}

function metricResult(platform: SocialPlatform, points: Map<string, TrendPoint>, followers: number, observedViews?: number): LiveSocialMetric {
  const trendPoints = [...points.values()];
  return {
    trend: { platform, points: trendPoints },
    observedViews: observedViews ?? trendPoints.reduce((sum, point) => sum + point.views, 0),
    observedLikes: trendPoints.reduce((sum, point) => sum + point.likes, 0),
    followers,
  };
}

async function youtubeMetric(connection: SocialConnection, periodDays: number): Promise<LiveSocialMetric> {
  const channelUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
  channelUrl.search = new URLSearchParams({ part: "statistics", mine: "true" }).toString();
  const channelBody = await fetchJson(channelUrl, connection.accessToken);
  const channel = record(Array.isArray(channelBody.items) ? channelBody.items[0] : undefined);
  const statistics = record(channel.statistics);
  const followers = numberValue(statistics.subscriberCount);
  const channelViews = numberValue(statistics.viewCount);
  const dates = dateRange(periodDays);
  const analyticsUrl = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
  analyticsUrl.search = new URLSearchParams({
    ids: "channel==MINE",
    startDate: dates[0],
    endDate: dates.at(-1) ?? dates[0],
    metrics: "views,likes,subscribersGained,subscribersLost",
    dimensions: "day",
    sort: "day",
  }).toString();
  const analytics = await fetchJson(analyticsUrl, connection.accessToken);
  const points = pointMap(periodDays, followers);
  const rows = Array.isArray(analytics.rows) ? analytics.rows : [];
  let netFollowerChange = 0;
  for (const rawRow of rows) {
    if (!Array.isArray(rawRow)) continue;
    const date = stringValue(rawRow[0]);
    const point = date ? points.get(date) : undefined;
    if (!point) continue;
    point.views = numberValue(rawRow[1]);
    point.likes = numberValue(rawRow[2]);
    netFollowerChange += numberValue(rawRow[3]) - numberValue(rawRow[4]);
  }
  let runningFollowers = Math.max(0, followers - netFollowerChange);
  for (const rawRow of rows) {
    if (!Array.isArray(rawRow)) continue;
    runningFollowers += numberValue(rawRow[3]) - numberValue(rawRow[4]);
    const date = stringValue(rawRow[0]);
    const point = date ? points.get(date) : undefined;
    if (point) point.followers = runningFollowers;
  }
  return metricResult("youtube", points, followers, channelViews);
}

function readInsightSeries(body: Record<string, unknown>, metricName: string): Map<string, number> {
  const result = new Map<string, number>();
  const metrics = Array.isArray(body.data) ? body.data : [];
  const metric = metrics.map(record).find((item) => item.name === metricName);
  const values = metric && Array.isArray(metric.values) ? metric.values : [];
  for (const rawValue of values) {
    const value = record(rawValue);
    const date = dateFrom(value.end_time);
    if (date) result.set(date, numberValue(value.value));
  }
  return result;
}

async function instagramMetric(connection: SocialConnection, periodDays: number): Promise<LiveSocialMetric> {
  const profileUrl = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/me`);
  profileUrl.search = new URLSearchParams({ fields: "followers_count", access_token: connection.accessToken }).toString();
  const profile = await fetchJson(profileUrl, connection.accessToken);
  const followers = numberValue(profile.followers_count);
  const dates = dateRange(periodDays);
  const since = `${dates[0]}T00:00:00Z`;
  const until = `${dates.at(-1) ?? dates[0]}T23:59:59Z`;
  const insightsUrl = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/${connection.accountId}/insights`);
  insightsUrl.search = new URLSearchParams({
    metric: "views",
    period: "day",
    since,
    until,
    access_token: connection.accessToken,
  }).toString();
  const mediaUrl = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/${connection.accountId}/media`);
  mediaUrl.search = new URLSearchParams({
    fields: "id,timestamp,like_count",
    since,
    until,
    limit: "100",
    access_token: connection.accessToken,
  }).toString();
  const [insights, media] = await Promise.all([
    fetchJson(insightsUrl, connection.accessToken),
    fetchMetaCollection(mediaUrl, connection.accessToken),
  ]);
  const views = readInsightSeries(insights, "views");
  const points = pointMap(periodDays, followers);
  for (const [date, value] of views) {
    const point = points.get(date);
    if (point) point.views = value;
  }
  for (const item of media) {
    const date = dateFrom(item.timestamp);
    const point = date ? points.get(date) : undefined;
    if (point) point.likes += numberValue(item.like_count);
  }
  return metricResult("instagram", points, followers);
}

async function facebookMetric(connection: SocialConnection, periodDays: number): Promise<LiveSocialMetric> {
  const pageUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${connection.accountId}`);
  pageUrl.search = new URLSearchParams({ fields: "fan_count", access_token: connection.accessToken }).toString();
  const page = await fetchJson(pageUrl, connection.accessToken);
  const followers = numberValue(page.fan_count);
  const dates = dateRange(periodDays);
  const since = `${dates[0]}T00:00:00Z`;
  const until = `${dates.at(-1) ?? dates[0]}T23:59:59Z`;
  const insightsUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${connection.accountId}/insights`);
  insightsUrl.search = new URLSearchParams({
    metric: "page_impressions",
    period: "day",
    since,
    until,
    access_token: connection.accessToken,
  }).toString();
  const postsUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${connection.accountId}/posts`);
  postsUrl.search = new URLSearchParams({
    fields: "created_time,reactions.limit(0).summary(true)",
    since,
    until,
    limit: "100",
    access_token: connection.accessToken,
  }).toString();
  const [insights, posts] = await Promise.all([
    fetchJson(insightsUrl, connection.accessToken),
    fetchMetaCollection(postsUrl, connection.accessToken),
  ]);
  const points = pointMap(periodDays, followers);
  for (const [date, value] of readInsightSeries(insights, "page_impressions")) {
    const point = points.get(date);
    if (point) point.views = value;
  }
  for (const post of posts) {
    const date = dateFrom(post.created_time);
    const point = date ? points.get(date) : undefined;
    const summary = record(record(post.reactions).summary);
    if (point) point.likes += numberValue(summary.total_count);
  }
  return metricResult("facebook", points, followers);
}

async function xMetric(connection: SocialConnection, periodDays: number): Promise<LiveSocialMetric> {
  const profile = await fetchJson("https://api.x.com/2/users/me?user.fields=public_metrics", connection.accessToken);
  const publicMetrics = record(record(profile.data).public_metrics);
  const followers = numberValue(publicMetrics.followers_count);
  const dates = dateRange(periodDays);
  const tweetsUrl = new URL(`https://api.x.com/2/users/${connection.accountId}/tweets`);
  tweetsUrl.search = new URLSearchParams({
    max_results: "100",
    start_time: `${dates[0]}T00:00:00Z`,
    end_time: `${dates.at(-1) ?? dates[0]}T23:59:59Z`,
    "tweet.fields": "created_at,public_metrics",
    exclude: "retweets,replies",
  }).toString();
  const tweets = await fetchXCollection(tweetsUrl, connection.accessToken);
  const points = pointMap(periodDays, followers);
  for (const tweet of tweets) {
    const date = dateFrom(tweet.created_at);
    const point = date ? points.get(date) : undefined;
    const metrics = record(tweet.public_metrics);
    if (!point) continue;
    point.views += numberValue(metrics.impression_count);
    point.likes += numberValue(metrics.like_count);
  }
  return metricResult("x", points, followers);
}

export async function fetchLiveSocialMetric(connection: SocialConnection, periodDays: number): Promise<LiveSocialMetric> {
  if (connection.platform === "youtube") return youtubeMetric(connection, periodDays);
  if (connection.platform === "instagram") return instagramMetric(connection, periodDays);
  if (connection.platform === "facebook") return facebookMetric(connection, periodDays);
  return xMetric(connection, periodDays);
}
