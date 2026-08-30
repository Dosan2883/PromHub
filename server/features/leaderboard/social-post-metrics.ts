import type { SocialConnection } from "./social-store.js";
import type { SocialPlatform } from "./types.js";

export type LiveSocialPostMetric = {
  platform: SocialPlatform;
  remoteId: string;
  views: number;
  likes: number;
};

const META_GRAPH_VERSION = process.env.PROMHUB_META_GRAPH_VERSION?.trim() || "v23.0";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function numberValue(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return 0;
}

async function fetchJson(url: string | URL, accessToken: string): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = record(await response.json().catch(() => ({})));
  if (!response.ok) {
    const nested = record(body.error);
    throw new Error(
      stringValue(nested.message)
        ?? stringValue(body.detail)
        ?? `SNS 게시물 성과 조회에 실패했습니다. (${response.status})`,
    );
  }
  return body;
}

function insightValue(body: Record<string, unknown>, metricName: string): number {
  const metrics = Array.isArray(body.data) ? body.data.map(record) : [];
  const metric = metrics.find((item) => item.name === metricName);
  if (!metric) return 0;
  const totalValue = record(metric.total_value);
  if (totalValue.value !== undefined) return numberValue(totalValue.value);
  const values = Array.isArray(metric.values) ? metric.values.map(record) : [];
  return numberValue(values.at(-1)?.value);
}

async function youtubePostMetric(connection: SocialConnection, remoteId: string): Promise<LiveSocialPostMetric> {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.search = new URLSearchParams({ part: "statistics", id: remoteId }).toString();
  const body = await fetchJson(url, connection.accessToken);
  const video = record(Array.isArray(body.items) ? body.items[0] : undefined);
  if (!stringValue(video.id)) throw new Error("YouTube 게시물을 찾을 수 없습니다.");
  const statistics = record(video.statistics);
  return {
    platform: "youtube",
    remoteId,
    views: numberValue(statistics.viewCount),
    likes: numberValue(statistics.likeCount),
  };
}

async function instagramPostMetric(connection: SocialConnection, remoteId: string): Promise<LiveSocialPostMetric> {
  const insightUrl = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/${remoteId}/insights`);
  insightUrl.search = new URLSearchParams({ metric: "views", access_token: connection.accessToken }).toString();
  const mediaUrl = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/${remoteId}`);
  mediaUrl.search = new URLSearchParams({ fields: "id,like_count", access_token: connection.accessToken }).toString();
  const [insights, media] = await Promise.all([
    fetchJson(insightUrl, connection.accessToken),
    fetchJson(mediaUrl, connection.accessToken),
  ]);
  return {
    platform: "instagram",
    remoteId,
    views: insightValue(insights, "views"),
    likes: numberValue(media.like_count),
  };
}

async function facebookPostMetric(connection: SocialConnection, remoteId: string): Promise<LiveSocialPostMetric> {
  const insightUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${remoteId}/insights`);
  insightUrl.search = new URLSearchParams({
    metric: "post_impressions",
    period: "lifetime",
    access_token: connection.accessToken,
  }).toString();
  const postUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${remoteId}`);
  postUrl.search = new URLSearchParams({
    fields: "id,reactions.type(LIKE).limit(0).summary(true)",
    access_token: connection.accessToken,
  }).toString();
  const [insights, post] = await Promise.all([
    fetchJson(insightUrl, connection.accessToken),
    fetchJson(postUrl, connection.accessToken),
  ]);
  const reactionSummary = record(record(post.reactions).summary);
  return {
    platform: "facebook",
    remoteId,
    views: insightValue(insights, "post_impressions"),
    likes: numberValue(reactionSummary.total_count),
  };
}

async function xPostMetric(connection: SocialConnection, remoteId: string): Promise<LiveSocialPostMetric> {
  const url = new URL(`https://api.x.com/2/tweets/${remoteId}`);
  url.search = new URLSearchParams({ "tweet.fields": "public_metrics" }).toString();
  const body = await fetchJson(url, connection.accessToken);
  const metrics = record(record(body.data).public_metrics);
  return {
    platform: "x",
    remoteId,
    views: numberValue(metrics.impression_count),
    likes: numberValue(metrics.like_count),
  };
}

export async function fetchLiveSocialPostMetric(
  connection: SocialConnection,
  remoteId: string,
): Promise<LiveSocialPostMetric> {
  if (connection.platform === "youtube") return youtubePostMetric(connection, remoteId);
  if (connection.platform === "instagram") return instagramPostMetric(connection, remoteId);
  if (connection.platform === "facebook") return facebookPostMetric(connection, remoteId);
  return xPostMetric(connection, remoteId);
}
