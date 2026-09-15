import type { IncomingMessage, ServerResponse } from "node:http";
import {
  SOCIAL_PUBLISH_SCOPE,
  createAuthorizationRequest,
  exchangeAuthorizationCode,
  readSocialProviderConfigs,
  refreshSocialConnection,
  revokeSocialConnection,
} from "./social-oauth.js";
import { fetchLiveSocialMetric } from "./social-metrics.js";
import { syncSocialPostInsightsForUser } from "./post-insight-sync.js";
import {
  buildPostSnapshotTrend,
  buildSinglePostDailyViews,
  redistributeCumulativePostMetrics,
  replaceTrendMetrics,
  totalMeasuredPostMetric,
} from "./social-metric-deltas.js";
import {
  consumePendingAuthorization,
  deleteSocialConnection,
  readSocialConnections,
  readSocialPostSnapshots,
  readSocialSnapshots,
  savePendingAuthorization,
  upsertSocialConnection,
  upsertSocialSnapshot,
} from "./social-store.js";
import type { DeployedPostMetric, LeaderboardPost, SocialAccount, SocialPlatform, SocialTrend } from "./types.js";
import type { SocialMetricSnapshot, SocialPostMetricSnapshot } from "./social-store.js";

type SendJson = (response: ServerResponse, statusCode: number, body: unknown) => void;

type LeaderboardRouteDependencies = {
  getAuthenticatedUser: () => Promise<{ id: string; role: "creator" } | undefined>;
  getUserById: (userId: string) => Promise<{ id: string; role: "creator" } | undefined>;
  readPosts: () => Promise<LeaderboardPost[]>;
  sendJson: SendJson;
  dataDirectory: string;
  frontendOrigin: string;
  publicApiOrigin: string;
  socialTokenSecret?: string;
};

const PLATFORMS: SocialPlatform[] = ["instagram", "youtube", "facebook", "x"];

const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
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

function platformsFor(post: LeaderboardPost): SocialPlatform[] {
  if (post.deployment) {
    const platforms = new Set<SocialPlatform>();
    if (post.deployment.results) {
      for (const result of post.deployment.results) {
        if (result.status === "published" && isSocialPlatform(result.platform)) platforms.add(result.platform);
      }
      return [...platforms];
    }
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

function metricFor(post: LeaderboardPost, snapshots: SocialPostMetricSnapshot[], includeDailyViews: boolean): DeployedPostMetric {
  const seed = hash(post.id);
  const platforms = platformsFor(post);
  const publishedRemoteKeys = new Set((post.deployment?.results ?? []).flatMap((result) => (
    result.status === "published" && isSocialPlatform(result.platform) && result.remoteId
      ? [`${result.platform}\u0000${result.remoteId}`]
      : []
  )));
  const latestByRemotePost = new Map<string, SocialPostMetricSnapshot>();
  for (const snapshot of snapshots) {
    if (snapshot.postId !== post.id) continue;
    const key = `${snapshot.platform}\u0000${snapshot.remoteId}`;
    if (!publishedRemoteKeys.has(key)) continue;
    const current = latestByRemotePost.get(key);
    if (!current || current.date < snapshot.date) latestByRemotePost.set(key, snapshot);
  }
  const measured = [...latestByRemotePost.values()];
  const estimatedViews = 720 + (seed % 7_900) + platforms.length * 260;
  const views = measured.length > 0
    ? measured.reduce((total, snapshot) => total + snapshot.views, 0)
    : estimatedViews;
  const likes = measured.length > 0
    ? measured.reduce((total, snapshot) => total + snapshot.likes, 0)
    : Math.max(1, Math.round(estimatedViews * (0.038 + (seed % 35) / 1_000)));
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
    /**
     * 실제로 올라간 게시물로 가는 주소.
     *
     * ⚠️ **이미 저장돼 있던 값이다.** 배포할 때 인스타는 permalink 를 따로 조회해 넣고,
     *    X·유튜브는 주소를 조립해 넣는다(social-publishing.ts). 그런데 성과 화면까지
     *    안 보내 줘서, 담당자가 「내가 올린 글」로 갈 방법이 없었다.
     * ⚠️ `published` 인 것만 보낸다 — 실패했거나 수동 업로드로 남은 것은 열 곳이 없다.
     */
    links: (post.deployment?.results ?? [])
      .filter((result) => result.status === "published" && result.remoteUrl && isSocialPlatform(result.platform))
      .map((result) => ({ platform: result.platform as SocialPlatform, url: result.remoteUrl! })),
    metricsSource: measured.length > 0 ? "measured" : "estimated",
    /**
     * 상세창 미니 차트(배포 후 일별 조회수)용 — 목록 응답에는 안 붙인다. 글 하나만
     * 보이는 자리라 계산 비용(스냅샷 훑기)을 상세를 열 때만 치른다.
     */
    ...(includeDailyViews ? { dailyViews: buildSinglePostDailyViews(post, snapshots) } : {}),
  };
}

function percentChange(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 1_000) / 10;
}

function isSocialPlatform(value: string): value is SocialPlatform {
  return value === "instagram" || value === "youtube" || value === "facebook" || value === "x";
}

function redirectToFrontend(response: ServerResponse, frontendOrigin: string, parameters: Record<string, string>): void {
  const url = new URL(frontendOrigin);
  for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, value);
  response.writeHead(302, { Location: url.toString(), "Cache-Control": "no-store" });
  response.end();
}

function applyFollowerSnapshots(trend: SocialTrend, snapshots: SocialMetricSnapshot[]): SocialTrend {
  const platformSnapshots = snapshots
    .filter((snapshot) => snapshot.platform === trend.platform)
    .sort((left, right) => left.date.localeCompare(right.date));
  if (platformSnapshots.length === 0) return trend;
  let followers = platformSnapshots[0].followers;
  let snapshotIndex = 0;
  return {
    ...trend,
    points: trend.points.map((point) => {
      while (platformSnapshots[snapshotIndex] && platformSnapshots[snapshotIndex].date <= point.date) {
        followers = platformSnapshots[snapshotIndex].followers;
        snapshotIndex += 1;
      }
      return { ...point, followers };
    }),
  };
}

export async function handleLeaderboardRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  dependencies: LeaderboardRouteDependencies,
): Promise<boolean> {
  const detailMatch = requestUrl.pathname.match(/^\/api\/leaderboard\/posts\/([^/]+)$/);
  const connectionMatch = requestUrl.pathname.match(
    /^\/api\/leaderboard\/connections\/(instagram|youtube|facebook|x)(?:\/(authorize|callback))?$/,
  );
  if (requestUrl.pathname !== "/api/leaderboard" && !detailMatch && !connectionMatch) return false;

  if (connectionMatch?.[2] === "callback") {
    if (request.method !== "GET") {
      dependencies.sendJson(response, 405, { message: "지원하지 않는 요청입니다." });
      return true;
    }
    const platformValue = connectionMatch[1];
    if (!isSocialPlatform(platformValue)) {
      dependencies.sendJson(response, 404, { message: "지원하지 않는 SNS입니다." });
      return true;
    }
    const stateValue = requestUrl.searchParams.get("state") ?? "";
    const pending = stateValue ? await consumePendingAuthorization(dependencies.dataDirectory, stateValue) : undefined;
    const pendingUser = pending ? await dependencies.getUserById(pending.userId) : undefined;
    if (!pending || pending.platform !== platformValue || pendingUser?.role !== "creator") {
      redirectToFrontend(response, dependencies.frontendOrigin, { social: "error", message: "SNS 연결 요청이 만료되었거나 올바르지 않습니다." });
      return true;
    }
    const providerError = requestUrl.searchParams.get("error");
    const code = requestUrl.searchParams.get("code");
    if (providerError || !code || !dependencies.socialTokenSecret) {
      redirectToFrontend(response, dependencies.frontendOrigin, {
        social: "error",
        message: providerError ? "SNS 연결이 취소되었습니다." : "SNS 연결 설정을 확인해 주세요.",
      });
      return true;
    }
    try {
      const providerConfigs = readSocialProviderConfigs(dependencies.publicApiOrigin, dependencies.socialTokenSecret);
      const connection = await exchangeAuthorizationCode(providerConfigs[platformValue], pending, code);
      await upsertSocialConnection(dependencies.dataDirectory, dependencies.socialTokenSecret, connection);
      redirectToFrontend(response, dependencies.frontendOrigin, { social: "connected", platform: platformValue });
    } catch (error) {
      redirectToFrontend(response, dependencies.frontendOrigin, {
        social: "error",
        message: error instanceof Error ? error.message : "SNS 계정을 연결하지 못했습니다.",
      });
    }
    return true;
  }

  const user = await dependencies.getAuthenticatedUser();
  if (!user) {
    dependencies.sendJson(response, 401, { message: "리더보드를 보려면 로그인해야 합니다." });
    return true;
  }

  const providerConfigs = readSocialProviderConfigs(dependencies.publicApiOrigin, dependencies.socialTokenSecret);
  if (connectionMatch) {
    const platformValue = connectionMatch[1];
    const action = connectionMatch[2];
    if (!isSocialPlatform(platformValue)) {
      dependencies.sendJson(response, 404, { message: "지원하지 않는 SNS입니다." });
      return true;
    }
    const config = providerConfigs[platformValue];

    if (action === "authorize") {
      if (request.method !== "GET") {
        dependencies.sendJson(response, 405, { message: "지원하지 않는 요청입니다." });
        return true;
      }
      try {
        const authorization = createAuthorizationRequest(config, user.id);
        await savePendingAuthorization(dependencies.dataDirectory, authorization.pending);
        dependencies.sendJson(response, 200, { authorizationUrl: authorization.authorizationUrl });
      } catch (error) {
        dependencies.sendJson(response, 503, { message: error instanceof Error ? error.message : "SNS 연결을 시작하지 못했습니다." });
      }
      return true;
    }

    if (request.method !== "DELETE") {
      dependencies.sendJson(response, 405, { message: "지원하지 않는 요청입니다." });
      return true;
    }
    const connections = dependencies.socialTokenSecret
      ? await readSocialConnections(dependencies.dataDirectory, dependencies.socialTokenSecret)
      : [];
    const connection = connections.find((item) => item.userId === user.id && item.platform === platformValue);
    if (connection) await revokeSocialConnection(connection, config);
    await deleteSocialConnection(dependencies.dataDirectory, user.id, platformValue);
    dependencies.sendJson(response, 200, { ok: true });
    return true;
  }

  if (request.method !== "GET") {
    dependencies.sendJson(response, 405, { message: "지원하지 않는 요청입니다." });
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
    const postSnapshots = await readSocialPostSnapshots(dependencies.dataDirectory, user.id);
    dependencies.sendJson(response, 200, metricFor(post, postSnapshots, true));
    return true;
  }

  const storedConnections = dependencies.socialTokenSecret
    ? (await readSocialConnections(dependencies.dataDirectory, dependencies.socialTokenSecret))
      .filter((connection) => connection.userId === user.id)
    : [];
  const insightSync = dependencies.socialTokenSecret
    ? await syncSocialPostInsightsForUser(user.id, posts, storedConnections, {
      dataDirectory: dependencies.dataDirectory,
      publicApiOrigin: dependencies.publicApiOrigin,
      socialTokenSecret: dependencies.socialTokenSecret,
    })
    : { connections: storedConnections, failures: [] };
  const activeConnections = insightSync.connections;
  const results = await Promise.all(activeConnections.map(async (storedConnection) => {
    const config = providerConfigs[storedConnection.platform];
    try {
      const connection = await refreshSocialConnection(storedConnection, config);
      const metric = await fetchLiveSocialMetric(connection, periodDays);
      return { status: "fulfilled" as const, connection, metric };
    } catch (error) {
      return {
        status: "rejected" as const,
        connection: storedConnection,
        message: error instanceof Error ? error.message : "SNS 성과를 불러오지 못했습니다.",
      };
    }
  }));

  const today = new Date().toISOString().slice(0, 10);
  for (const result of results) {
    if (result.status !== "fulfilled" || !dependencies.socialTokenSecret) continue;
    if (result.connection.updatedAt !== activeConnections.find((item) => item.platform === result.connection.platform)?.updatedAt) {
      await upsertSocialConnection(dependencies.dataDirectory, dependencies.socialTokenSecret, result.connection);
    }
    await upsertSocialSnapshot(dependencies.dataDirectory, {
      userId: user.id,
      platform: result.connection.platform,
      date: today,
      views: result.metric.observedViews,
      likes: result.metric.observedLikes,
      followers: result.metric.followers,
    });
  }

  const snapshots = await readSocialSnapshots(dependencies.dataDirectory, user.id);
  const postSnapshots = await readSocialPostSnapshots(dependencies.dataDirectory, user.id);
  const postTrends = new Map(PLATFORMS.flatMap((platform) => {
    const trend = buildPostSnapshotTrend(platform, periodDays, postSnapshots, posts);
    return trend ? [[platform, trend] as const] : [];
  }));
  const trends: SocialTrend[] = results.flatMap((result) => {
    const postTrend = postTrends.get(result.connection.platform);
    if (result.status !== "fulfilled") {
      return postTrend ? [applyFollowerSnapshots(postTrend, snapshots)] : [];
    }
    const cumulativeMetrics = result.connection.platform === "x"
      ? ["likes"] as const
      : result.connection.platform === "instagram" || result.connection.platform === "facebook"
        ? ["likes"] as const
        : [];
    const correctedTrend = redistributeCumulativePostMetrics(
      result.metric.trend,
      postSnapshots,
      posts,
      [...cumulativeMetrics],
    );
    const postAlignedTrend = replaceTrendMetrics(correctedTrend, postTrend, ["views"]);
    return [applyFollowerSnapshots(postAlignedTrend, snapshots)];
  });
  const connectedTrends = trends;
  const postMetrics = posts.map((post) => metricFor(post, postSnapshots, false));
  const periodViews = connectedTrends.reduce((total, trend) => total + trend.points.reduce((sum, point) => sum + point.views, 0), 0);
  const totalViews = totalMeasuredPostMetric(postMetrics, "views", periodViews);
  const totalLikes = connectedTrends.reduce((total, trend) => total + trend.points.reduce((sum, point) => sum + point.likes, 0), 0);
  const totalFollowers = connectedTrends.reduce((total, trend) => total + (trend.points.at(-1)?.followers ?? 0), 0);
  const midpoint = Math.max(1, Math.floor(periodDays / 2));
  const currentViews = connectedTrends.reduce((total, trend) => total + trend.points.slice(midpoint).reduce((sum, point) => sum + point.views, 0), 0);
  const previousViews = connectedTrends.reduce((total, trend) => total + trend.points.slice(0, midpoint).reduce((sum, point) => sum + point.views, 0), 0);
  const currentLikes = connectedTrends.reduce((total, trend) => total + trend.points.slice(midpoint).reduce((sum, point) => sum + point.likes, 0), 0);
  const previousLikes = connectedTrends.reduce((total, trend) => total + trend.points.slice(0, midpoint).reduce((sum, point) => sum + point.likes, 0), 0);
  const firstFollowers = connectedTrends.reduce((total, trend) => total + (trend.points[0]?.followers ?? 0), 0);

  const connectionByPlatform = new Map(activeConnections.map((connection) => [connection.platform, connection]));
  const resultByPlatform = new Map(results.map((result) => [result.connection.platform, result]));
  const accounts: SocialAccount[] = PLATFORMS.map((platform) => {
    const config = providerConfigs[platform];
    const connection = connectionByPlatform.get(platform);
    const result = resultByPlatform.get(platform);
    const needsPublishPermission = connection && !connection.scopes.includes(SOCIAL_PUBLISH_SCOPE[platform]);
    return {
      platform,
      name: PLATFORM_NAMES[platform],
      handle: connection?.handle ?? "",
      connected: Boolean(connection),
      configured: config.configured,
      ...(connection ? { connectedAt: connection.connectedAt } : {}),
      ...(!config.configured && config.configurationMessage ? { statusMessage: config.configurationMessage } : {}),
      ...(needsPublishPermission ? { statusMessage: "실제 게시 권한을 추가하려면 계정을 다시 연결해 주세요." } : {}),
      ...(result?.status === "rejected" ? { statusMessage: result.message } : {}),
    };
  });

  dependencies.sendJson(response, 200, {
    source: "live",
    generatedAt: new Date().toISOString(),
    periodDays,
    accounts,
    summary: {
      totalViews: totalViews.value,
      viewTotalBasis: totalViews.basis,
      totalLikes,
      totalFollowers,
      viewChange: percentChange(currentViews, previousViews),
      likeChange: percentChange(currentLikes, previousLikes),
      followerChange: percentChange(totalFollowers, firstFollowers),
    },
    trends,
    posts: postMetrics,
  });
  return true;
}
