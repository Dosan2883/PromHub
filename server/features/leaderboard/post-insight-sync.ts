import {
  readSocialConnections,
  upsertSocialConnection,
  upsertSocialPostSnapshots,
  type SocialConnection,
  type SocialPostMetricSnapshot,
} from "./social-store.js";
import { readSocialProviderConfigs, refreshSocialConnection } from "./social-oauth.js";
import { fetchLiveSocialPostMetric } from "./social-post-metrics.js";
import type { LeaderboardPost, SocialPlatform } from "./types.js";

type PostInsightSyncDependencies = {
  dataDirectory: string;
  publicApiOrigin: string;
  socialTokenSecret: string;
};

export type PostInsightSyncResult = {
  connections: SocialConnection[];
  failures: string[];
};

type PostInsightSchedulerDependencies = PostInsightSyncDependencies & {
  readPosts: () => Promise<LeaderboardPost[]>;
};

function isSocialPlatform(value: string): value is SocialPlatform {
  return value === "instagram" || value === "youtube" || value === "facebook" || value === "x";
}

function publishedRemotePosts(posts: LeaderboardPost[]): Array<{
  postId: string;
  platform: SocialPlatform;
  remoteId: string;
}> {
  const entries = new Map<string, { postId: string; platform: SocialPlatform; remoteId: string }>();
  for (const post of posts) {
    for (const result of post.deployment?.results ?? []) {
      if (result.status !== "published" || !isSocialPlatform(result.platform) || !result.remoteId) continue;
      const entry = { postId: post.id, platform: result.platform, remoteId: result.remoteId };
      entries.set([entry.postId, entry.platform, entry.remoteId].join("\u0000"), entry);
    }
  }
  return [...entries.values()];
}

export async function syncSocialPostInsightsForUser(
  userId: string,
  posts: LeaderboardPost[],
  connections: SocialConnection[],
  dependencies: PostInsightSyncDependencies,
): Promise<PostInsightSyncResult> {
  const remotePosts = publishedRemotePosts(posts);
  if (remotePosts.length === 0) return { connections, failures: [] };
  const configs = readSocialProviderConfigs(dependencies.publicApiOrigin, dependencies.socialTokenSecret);
  const refreshedConnections: SocialConnection[] = [];
  const failures: string[] = [];
  const snapshots: SocialPostMetricSnapshot[] = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const storedConnection of connections) {
    const targets = remotePosts.filter((entry) => entry.platform === storedConnection.platform);
    if (targets.length === 0) {
      refreshedConnections.push(storedConnection);
      continue;
    }
    let connection = storedConnection;
    try {
      connection = await refreshSocialConnection(storedConnection, configs[storedConnection.platform]);
      if (connection.updatedAt !== storedConnection.updatedAt) {
        await upsertSocialConnection(dependencies.dataDirectory, dependencies.socialTokenSecret, connection);
      }
    } catch (error) {
      failures.push(error instanceof Error ? error.message : `${storedConnection.platform} 연결 갱신에 실패했습니다.`);
      refreshedConnections.push(storedConnection);
      continue;
    }
    refreshedConnections.push(connection);

    for (const target of targets) {
      try {
        const metric = await fetchLiveSocialPostMetric(connection, target.remoteId);
        snapshots.push({
          userId,
          postId: target.postId,
          platform: target.platform,
          remoteId: target.remoteId,
          date: today,
          views: metric.views,
          likes: metric.likes,
        });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : `${target.platform} 게시물 성과 조회에 실패했습니다.`);
      }
    }
  }

  await upsertSocialPostSnapshots(dependencies.dataDirectory, snapshots);
  return { connections: refreshedConnections, failures };
}

function millisecondsUntilNextDailyRun(now = new Date()): number {
  const next = new Date(now);
  next.setUTCHours(0, 10, 0, 0);
  if (next.valueOf() <= now.valueOf()) next.setUTCDate(next.getUTCDate() + 1);
  return next.valueOf() - now.valueOf();
}

export function startSocialPostInsightScheduler(dependencies: PostInsightSchedulerDependencies): () => void {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;

  const schedule = (): void => {
    if (stopped) return;
    timer = setTimeout(() => void run(), millisecondsUntilNextDailyRun());
    timer.unref();
  };

  const run = async (): Promise<void> => {
    try {
      const [posts, connections] = await Promise.all([
        dependencies.readPosts(),
        readSocialConnections(dependencies.dataDirectory, dependencies.socialTokenSecret),
      ]);
      const userIds = new Set(connections.map((connection) => connection.userId));
      for (const userId of userIds) {
        const userPosts = posts.filter((post) => post.creatorId === userId);
        const userConnections = connections.filter((connection) => connection.userId === userId);
        const result = await syncSocialPostInsightsForUser(userId, userPosts, userConnections, dependencies);
        if (result.failures.length > 0) {
          console.warn(`게시물 성과 ${result.failures.length}건을 동기화하지 못했습니다.`, result.failures[0]);
        }
      }
    } catch (error) {
      console.error("게시물 성과 정기 동기화에 실패했습니다.", error);
    } finally {
      schedule();
    }
  };

  void run();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
