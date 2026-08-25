import type { IncomingMessage, ServerResponse } from "node:http";
import type { DeployedPostMetric, LeaderboardPost, SocialPlatform, SocialTrend, TrendPoint } from "./types.js";

type SendJson = (response: ServerResponse, statusCode: number, body: unknown) => void;

type LeaderboardRouteDependencies = {
  getAuthenticatedUser: () => Promise<{ id: string; role: "creator" | "viewer" } | undefined>;
  readPosts: () => Promise<LeaderboardPost[]>;
  sendJson: SendJson;
};

const PLATFORMS: SocialPlatform[] = ["instagram", "youtube", "facebook", "x"];

const ACCOUNT_COPY: Record<SocialPlatform, { name: string; handle: string; connected: boolean }> = {
  instagram: { name: "Instagram", handle: "@promhub_tour", connected: true },
  youtube: { name: "YouTube", handle: "PromHub Tourism", connected: true },
  facebook: { name: "Facebook", handle: "PromHub 여행", connected: false },
  x: { name: "X", handle: "@promhub_tour", connected: false },
};

function hash(value: string): number {
  let result = 2_166_136_261;
  for (const character of value) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16_777_619);
  }
  return result >>> 0;
}

function readPeriodDays(requestUrl: URL): number {
  const value = Number(requestUrl.searchParams.get("days"));
  return value === 7 || value === 14 || value === 30 ? value : 14;
}

function isoDateOffset(daysAgo: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function trendFor(platform: SocialPlatform, periodDays: number, postCount: number): SocialTrend {
  const seed = hash(platform);
  const platformIndex = PLATFORMS.indexOf(platform);
  const baselineFollowers = 2_800 + platformIndex * 1_350 + postCount * 37;
  let followers = baselineFollowers;
  const points: TrendPoint[] = [];

  for (let index = 0; index < periodDays; index += 1) {
    const daysAgo = periodDays - index - 1;
    const wave = Math.sin((index + platformIndex * 1.7) / 2.4);
    const activity = 1 + ((seed + index * 31) % 7);
    const postLift = postCount * (18 + platformIndex * 4);
    const views = Math.max(0, Math.round(640 + platformIndex * 310 + wave * 190 + activity * 42 + postLift));
    const likes = Math.max(0, Math.round(views * (0.045 + platformIndex * 0.008)));
    followers += 2 + ((seed + index * 13) % 8);
    points.push({ date: isoDateOffset(daysAgo), views, likes, followers });
  }

  return { platform, points };
}

function platformsFor(post: LeaderboardPost): SocialPlatform[] {
  if (post.deployment) {
    const platforms = new Set<SocialPlatform>();
    for (const channel of post.deployment.channels) {
      if (channel.startsWith("instagram")) platforms.add("instagram");
      if (channel === "shortform" || channel === "youtube") platforms.add("youtube");
      if (channel === "facebook") platforms.add("facebook");
      if (channel === "x") platforms.add("x");
    }
    return [...platforms];
  }

  const seed = hash(post.id);
  const platforms: SocialPlatform[] = ["instagram"];
  if (post.media?.shortFormVideoUrl) platforms.push("youtube");
  if (seed % 2 === 0) platforms.push("facebook");
  if (seed % 3 !== 0) platforms.push("x");
  return platforms;
}

function metricFor(post: LeaderboardPost): DeployedPostMetric {
  const seed = hash(post.id);
  const platforms = platformsFor(post);
  const views = 720 + (seed % 7_900) + platforms.length * 260;
  const likes = Math.max(1, Math.round(views * (0.038 + (seed % 35) / 1_000)));
  return {
    id: post.id,
    title: post.title,
    content: post.content,
    author: post.author,
    createdAt: post.deployment?.publishedAt ?? post.createdAt,
    ...(post.media?.cardNewsImageUrl ? { imageUrl: post.media.cardNewsImageUrl } : {}),
    ...(post.media?.shortFormVideoUrl ? { videoUrl: post.media.shortFormVideoUrl } : {}),
    platforms,
    views,
    likes,
  };
}

function percentChange(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 1_000) / 10;
}

export async function handleLeaderboardRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  dependencies: LeaderboardRouteDependencies,
): Promise<boolean> {
  const detailMatch = requestUrl.pathname.match(/^\/api\/leaderboard\/posts\/([^/]+)$/);
  if (requestUrl.pathname !== "/api/leaderboard" && !detailMatch) return false;
  if (request.method !== "GET") {
    dependencies.sendJson(response, 405, { message: "지원하지 않는 요청입니다." });
    return true;
  }

  const user = await dependencies.getAuthenticatedUser();
  if (!user) {
    dependencies.sendJson(response, 401, { message: "리더보드를 보려면 로그인해야 합니다." });
    return true;
  }
  if (user.role !== "creator") {
    dependencies.sendJson(response, 403, { message: "성과 리더보드는 홍보물 제작 계정만 이용할 수 있습니다." });
    return true;
  }

  const periodDays = readPeriodDays(requestUrl);
  const userPosts = (await dependencies.readPosts()).filter((post) => post.creatorId === user.id);
  const recordedDeployments = userPosts.filter((post) => post.deployment);
  // 이전 버전에서 만든 데이터는 배포 기록 필드가 없다. 기록이 하나도 없는 환경에서만
  // 이 사용자의 기존 게시물을 시연용 배포 글로 간주하고, 새 기록이 생긴 뒤에는 실제 배포 글만 쓴다.
  const posts = (recordedDeployments.length > 0 ? recordedDeployments : userPosts)
    .sort((left, right) => (right.deployment?.publishedAt ?? right.createdAt).localeCompare(left.deployment?.publishedAt ?? left.createdAt));
  if (detailMatch) {
    const postId = decodeURIComponent(detailMatch[1]);
    const post = posts.find((item) => item.id === postId);
    if (!post) {
      dependencies.sendJson(response, 404, { message: "배포 글을 찾을 수 없습니다." });
      return true;
    }
    dependencies.sendJson(response, 200, metricFor(post));
    return true;
  }

  const trends = PLATFORMS.map((platform) => trendFor(platform, periodDays, posts.length));
  const connectedTrends = trends.filter((trend) => ACCOUNT_COPY[trend.platform].connected);
  const totalViews = connectedTrends.reduce((total, trend) => total + trend.points.reduce((sum, point) => sum + point.views, 0), 0);
  const totalLikes = connectedTrends.reduce((total, trend) => total + trend.points.reduce((sum, point) => sum + point.likes, 0), 0);
  const totalFollowers = connectedTrends.reduce((total, trend) => total + (trend.points.at(-1)?.followers ?? 0), 0);
  const midpoint = Math.max(1, Math.floor(periodDays / 2));
  const currentViews = connectedTrends.reduce((total, trend) => total + trend.points.slice(midpoint).reduce((sum, point) => sum + point.views, 0), 0);
  const previousViews = connectedTrends.reduce((total, trend) => total + trend.points.slice(0, midpoint).reduce((sum, point) => sum + point.views, 0), 0);
  const currentLikes = connectedTrends.reduce((total, trend) => total + trend.points.slice(midpoint).reduce((sum, point) => sum + point.likes, 0), 0);
  const previousLikes = connectedTrends.reduce((total, trend) => total + trend.points.slice(0, midpoint).reduce((sum, point) => sum + point.likes, 0), 0);
  const firstFollowers = connectedTrends.reduce((total, trend) => total + (trend.points[0]?.followers ?? 0), 0);

  dependencies.sendJson(response, 200, {
    source: "demo",
    generatedAt: new Date().toISOString(),
    periodDays,
    accounts: PLATFORMS.map((platform) => ({ platform, ...ACCOUNT_COPY[platform] })),
    summary: {
      totalViews,
      totalLikes,
      totalFollowers,
      viewChange: percentChange(currentViews, previousViews),
      likeChange: percentChange(currentLikes, previousLikes),
      followerChange: percentChange(totalFollowers, firstFollowers),
    },
    trends,
    posts: posts.map(metricFor),
  });
  return true;
}
