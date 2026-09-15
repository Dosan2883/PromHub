export type SocialMetricPlatform = "instagram" | "youtube" | "facebook" | "x";

type CumulativeMetric = "views" | "likes";

type PostMetric = {
  views: number;
  likes: number;
  metricsSource: "estimated" | "measured";
};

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

function metricDateRange(periodDays: number, today: Date): string[] {
  const end = new Date(today);
  end.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: periodDays }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(date.getUTCDate() - (periodDays - index - 1));
    return date.toISOString().slice(0, 10);
  });
}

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

export type PostDailyViewPoint = { date: string; views: number };

/**
 * 한 게시물의 배포 후 일별 조회수 — D+0(배포일)부터 오늘까지(최대 windowDays 일).
 * 채널을 여럿에 냈으면 날짜별로 다 더한다.
 *
 * ⚠️ 관측은 하루 한 번(post-insight-sync.ts 스케줄러)이라 채널마다 관측일이 다를 수
 *    있다. 그날 값이 없는 채널은 **가장 최근 관측값을 그대로 이어 쓴다**(forward-fill) —
 *    누적 조회수는 줄지 않으므로 마지막으로 안 값이 그 날에도 유효한 하한이다.
 * ⚠️ 실측 스냅샷이 하나도 없으면(대부분의 예시 게시물) undefined 를 돌려준다.
 *    빈 배열이 아니라 undefined 인 이유: "0건짜리 그래프"와 "잴 것 자체가 없다"는
 *    다른 사실이다 — 화면은 후자를 "아직 쌓인 기록이 없습니다"로 보여야 한다.
 */
export function buildSinglePostDailyViews(
  post: DeployedPost,
  snapshots: SocialPostSnapshot[],
  windowDays = 14,
  today = new Date(),
): PostDailyViewPoint[] | undefined {
  const remoteKeys = new Set(publishedRemotePosts([post]).map((entry) => snapshotKey(entry.postId, entry.platform, entry.remoteId)));
  const relevant = snapshots.filter((snapshot) => snapshot.postId === post.id
    && remoteKeys.has(snapshotKey(snapshot.postId, snapshot.platform, snapshot.remoteId)));
  if (relevant.length === 0) return undefined;

  const publishedDate = dateFrom(post.deployment?.publishedAt ?? "");
  if (!publishedDate) return undefined;

  const todayIso = today.toISOString().slice(0, 10);
  const dates = Array.from({ length: windowDays }, (_, index) => {
    const date = new Date(`${publishedDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  }).filter((date) => date <= todayIso); // 아직 오지 않은 날은 그리지 않는다 — 짧으면 짧은 대로 정직하다.

  // 채널별로 날짜 오름차순 이력을 만들어 둔다 — 없는 날은 이전 값을 이어 쓴다.
  const byChannel = new Map<string, SocialPostSnapshot[]>();
  for (const snapshot of relevant) {
    const key = snapshotKey(snapshot.postId, snapshot.platform, snapshot.remoteId);
    const list = byChannel.get(key) ?? [];
    list.push(snapshot);
    byChannel.set(key, list);
  }
  for (const list of byChannel.values()) list.sort((left, right) => left.date.localeCompare(right.date));

  const points = dates.map((date) => {
    let total = 0;
    for (const list of byChannel.values()) {
      let known = 0;
      for (const snapshot of list) {
        if (snapshot.date > date) break;
        known = snapshot.views;
      }
      total += known;
    }
    return { date, views: total };
  });
  return points.length > 0 ? points : undefined;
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
 * 배포 글 표에 표시하는 최신 누적 실측값만 더한다. 해시로 만든 예시값은 실제 총계에
 * 섞지 않으며, 아직 실측한 글이 하나도 없을 때만 채널 기간 합계를 대신 쓴다.
 */
export function totalMeasuredPostMetric(
  posts: PostMetric[],
  metric: CumulativeMetric,
  periodFallback: number,
): { value: number; basis: "deployed-posts" | "period-trends" } {
  const measured = posts.filter((post) => post.metricsSource === "measured");
  if (measured.length === 0) return { value: periodFallback, basis: "period-trends" };
  return {
    value: measured.reduce((total, post) => total + Math.max(0, post[metric]), 0),
    basis: "deployed-posts",
  };
}

/**
 * 계정 단위 통계 API가 실패해도 저장된 게시물 스냅샷만으로 날짜별 선을 만들 수 있게 한다.
 * 누적값은 첫 관측일과 이후 증가가 실제로 관측된 날짜에만 놓인다.
 */
export function buildPostSnapshotTrend(
  platform: SocialMetricPlatform,
  periodDays: number,
  snapshots: SocialPostSnapshot[],
  posts: DeployedPost[],
  today = new Date(),
): SocialTrend | undefined {
  const publishedKeys = new Set(publishedRemotePosts(posts)
    .filter((post) => post.platform === platform)
    .map((post) => snapshotKey(post.postId, post.platform, post.remoteId)));
  const hasSnapshot = snapshots.some((snapshot) => snapshot.platform === platform
    && publishedKeys.has(snapshotKey(snapshot.postId, snapshot.platform, snapshot.remoteId)));
  if (!hasSnapshot) return undefined;

  const trend: SocialTrend = {
    platform,
    points: metricDateRange(periodDays, today).map((date) => ({ date, views: 0, likes: 0, followers: 0 })),
  };
  return redistributeCumulativePostMetrics(trend, snapshots, posts, ["views", "likes"]);
}

/** 계정 그래프의 해당 지표를 배포 글 스냅샷 증가분으로 교체해 총계와 기준을 맞춘다. */
export function replaceTrendMetrics(
  trend: SocialTrend,
  postTrend: SocialTrend | undefined,
  metrics: CumulativeMetric[],
): SocialTrend {
  if (!postTrend || metrics.length === 0) return trend;
  const postPoints = new Map(postTrend.points.map((point) => [point.date, point]));
  return {
    ...trend,
    points: trend.points.map((point) => {
      const postPoint = postPoints.get(point.date);
      if (!postPoint) return point;
      const next = { ...point };
      for (const metric of metrics) next[metric] = postPoint[metric];
      return next;
    }),
  };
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
