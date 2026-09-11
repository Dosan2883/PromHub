import assert from "node:assert/strict";
import {
  buildPostSnapshotTrend,
  redistributeCumulativePostMetrics,
  replaceTrendMetrics,
  totalMeasuredPostMetric,
} from "../../server/features/leaderboard/social-metric-deltas.ts";

const post = {
  id: "post-1",
  deployment: {
    publishedAt: "2026-09-08T03:00:00.000Z",
    results: [{ platform: "instagram" as const, status: "published" as const, remoteId: "media-1" }],
  },
};
const trend = {
  platform: "instagram" as const,
  points: [
    { date: "2026-09-08", views: 100, likes: 14, followers: 20 },
    { date: "2026-09-09", views: 120, likes: 0, followers: 20 },
    { date: "2026-09-10", views: 90, likes: 0, followers: 20 },
  ],
};
const snapshots = [
  { postId: "post-1", platform: "instagram" as const, remoteId: "media-1", date: "2026-09-08", views: 100, likes: 8 },
  { postId: "post-1", platform: "instagram" as const, remoteId: "media-1", date: "2026-09-09", views: 130, likes: 9 },
  { postId: "post-1", platform: "instagram" as const, remoteId: "media-1", date: "2026-09-10", views: 150, likes: 10 },
];

const corrected = redistributeCumulativePostMetrics(trend, snapshots, [post], ["likes"]);
assert.deepEqual(corrected.points.map((point) => point.likes), [12, 1, 1]);
assert.deepEqual(corrected.points.map((point) => point.views), [100, 120, 90]);
assert.deepEqual(trend.points.map((point) => point.likes), [14, 0, 0]);

const xPost = {
  ...post,
  deployment: {
    ...post.deployment,
    results: [{ platform: "x" as const, status: "published" as const, remoteId: "tweet-1" }],
  },
};
const xCorrected = redistributeCumulativePostMetrics({
  platform: "x",
  points: trend.points.map((point, index) => ({ ...point, likes: index === 0 ? 10 : 0, views: index === 0 ? 150 : 0 })),
}, snapshots.map((snapshot) => ({
  ...snapshot,
  platform: "x" as const,
  remoteId: "tweet-1",
  likes: snapshot.likes,
  views: snapshot.views,
})), [xPost], ["views", "likes"]);
assert.deepEqual(xCorrected.points.map((point) => point.likes), [8, 1, 1]);
assert.deepEqual(xCorrected.points.map((point) => point.views), [100, 30, 20]);

const delayedFirstSnapshot = redistributeCumulativePostMetrics({
  ...trend,
  points: trend.points.map((point, index) => ({ ...point, likes: index === 0 ? 1 : 0 })),
}, [{
  postId: "post-1",
  platform: "instagram",
  remoteId: "media-1",
  date: "2026-09-10",
  views: 0,
  likes: 1,
}], [post], ["likes"]);
assert.deepEqual(delayedFirstSnapshot.points.map((point) => point.likes), [0, 0, 1]);

assert.deepEqual(totalMeasuredPostMetric([
  { views: 150, likes: 10, metricsSource: "measured" },
  { views: 8_000, likes: 400, metricsSource: "estimated" },
  { views: 75, likes: 5, metricsSource: "measured" },
], "views", 999), { value: 225, basis: "deployed-posts" });
assert.deepEqual(totalMeasuredPostMetric([
  { views: 8_000, likes: 400, metricsSource: "estimated" },
], "views", 321), { value: 321, basis: "period-trends" });

const postSnapshotTrend = buildPostSnapshotTrend("x", 3, snapshots.map((snapshot) => ({
  ...snapshot,
  platform: "x" as const,
  remoteId: "tweet-1",
})), [xPost], new Date("2026-09-10T12:00:00.000Z"));
assert.deepEqual(postSnapshotTrend?.points.map((point) => point.views), [100, 30, 20]);
assert.deepEqual(postSnapshotTrend?.points.map((point) => point.likes), [8, 1, 1]);
assert.equal(buildPostSnapshotTrend("facebook", 3, snapshots, [post], new Date("2026-09-10T12:00:00.000Z")), undefined);

const replacedViews = replaceTrendMetrics(trend, postSnapshotTrend, ["views"]);
assert.deepEqual(replacedViews.points.map((point) => point.views), [100, 30, 20]);
assert.deepEqual(replacedViews.points.map((point) => point.likes), [14, 0, 0]);

console.log("SNS 누적 성과 날짜별 증가량·총 조회수·그래프 복구 계산 통과");
