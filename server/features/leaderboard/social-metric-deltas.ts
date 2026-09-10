export type SocialMetricPlatform = "instagram" | "youtube" | "facebook" | "x";

type CumulativeMetric = "views" | "likes";

type TrendPoint = {
  date: string;
  views: number;
  likes: number;
  followers: number;
};

type SocialTrend = {
  platform: SocialMetricPlatform;
  points: TrendPoint[];
};

type SocialPostSnapshot = {
  postId: string;
  platform: SocialMetricPlatform;
  remoteId: string;
  date: string;
  views: number;
  likes: number;
};

type DeployedPost = {
  id: string;
  deployment?: {
    publishedAt: string;
    results?: Array<{
      platform: SocialMetricPlatform | "promhub" | "manual";
      status: "published" | "failed" | "manual";
      remoteId?: string;
    }>;
  };
};

export type PublishedRemotePost = {
  postId: string;
  platform: SocialMetricPlatform;
  remoteId: string;
  publishedAt: string;
};

function isSocialPlatform(value: string): value is SocialMetricPlatform {
  return value === "instagram" || value === "youtube" || value === "facebook" || value === "x";
}

function dateFrom(value: string): string | undefined {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? undefined : parsed.toISOString().slice(0, 10);
}

function snapshotKey(postId: string, platform: SocialMetricPlatform, remoteId: string): string {
  return [postId, platform, remoteId].join("\u0000");
}

export function publishedRemotePosts(posts: DeployedPost[]): PublishedRemotePost[] {
  const entries = new Map<string, PublishedRemotePost>();
  for (const post of posts) {
    if (!post.deployment) continue;
    for (const result of post.deployment.results ?? []) {
      if (result.status !== "published" || !isSocialPlatform(result.platform) || !result.remoteId) continue;
      const entry = {
        postId: post.id,
        platform: result.platform,
        remoteId: result.remoteId,
        publishedAt: post.deployment.publishedAt,
      };
      entries.set(snapshotKey(entry.postId, entry.platform, entry.remoteId), entry);
    }
  }
  return [...entries.values()];
}

/**
 * 게시물 API가 주는 누적값을 게시일에 전부 놓지 않고, 저장된 누적 스냅샷의 증가분을
 * 관측일에 옮긴다. 첫 스냅샷도 게시일로 추정하지 않고 실제로 수집한 날짜에 둔다.
 */
export function redistributeCumulativePostMetrics(
  trend: SocialTrend,
  snapshots: SocialPostSnapshot[],
  posts: DeployedPost[],
  metrics: CumulativeMetric[],
): SocialTrend {
  if (metrics.length === 0) return trend;
  const points = trend.points.map((point) => ({ ...point }));
  const pointsByDate = new Map(points.map((point) => [point.date, point]));
  const snapshotsByPost = new Map<string, SocialPostSnapshot[]>();

  for (const snapshot of snapshots) {
    if (snapshot.platform !== trend.platform) continue;
    const key = snapshotKey(snapshot.postId, snapshot.platform, snapshot.remoteId);
    const entries = snapshotsByPost.get(key) ?? [];
    entries.push(snapshot);
    snapshotsByPost.set(key, entries);
  }

  for (const published of publishedRemotePosts(posts)) {
    if (published.platform !== trend.platform) continue;
    const history = snapshotsByPost.get(snapshotKey(published.postId, published.platform, published.remoteId))
      ?.sort((left, right) => left.date.localeCompare(right.date));
    const publishedDate = dateFrom(published.publishedAt);
    const latest = history?.at(-1);
    if (!history || !latest || !publishedDate) continue;

    for (const metric of metrics) {
      const publishedPoint = pointsByDate.get(publishedDate);
      if (publishedPoint) publishedPoint[metric] = Math.max(0, publishedPoint[metric] - Math.max(0, latest[metric]));

      let previous = 0;
      for (const [index, snapshot] of history.entries()) {
        const current = Math.max(0, snapshot[metric]);
        const increase = index === 0 ? current : Math.max(0, current - previous);
        const targetPoint = pointsByDate.get(snapshot.date);
        if (targetPoint) targetPoint[metric] += increase;
        previous = current;
      }
    }
  }

  return { ...trend, points };
}
