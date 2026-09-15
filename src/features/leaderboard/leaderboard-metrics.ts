import type { DeployedPostMetric, LeaderboardMetric, LeaderboardSummary, SocialPlatform, SocialTrend } from "./types";

/**
 * 성과 숫자를 만드는 계산·포맷·어휘.
 *
 * 성과 화면(leaderboard.ts)과 deck 화면(deck.ts)이 함께 쓴다.
 * 겉모습은 두 화면이 다르지만 **숫자는 같아야 한다** — 같은 데이터로 다른 값이
 * 보이면 명백한 버그다. 그래서 표현이 아니라 계산만 여기로 모았다.
 *
 * ⚠️ 마크업을 만드는 것은 여기 두지 않는다. SVG 기하도 표현이라 각자 그린다.
 *    (결정문 25절 — "계산은 공유, 표현은 분리")
 */

export const PERIOD_OPTIONS = [7, 14, 30] as const;

export const METRICS: { id: LeaderboardMetric; label: string }[] = [
  { id: "views", label: "조회수" },
  { id: "likes", label: "좋아요" },
  { id: "followers", label: "구독자" },
];

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
};

export const PLATFORM_MARKS: Record<SocialPlatform, string> = {
  instagram: "IG",
  youtube: "YT",
  facebook: "FB",
  x: "X",
};

export const numberFormatter = new Intl.NumberFormat("ko-KR");
export const compactFormatter = new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 });
export const dateFormatter = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric" });
/** 표와 상세 다이얼로그가 함께 쓴다. 복제하면 두 자리의 날짜 모양이 갈린다. */
export const fullDateFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

export function formatDate(value: string, formatter = dateFormatter): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : formatter.format(date);
}

export function changeText(value: number): string {
  if (value === 0) return "변화 없음";
  return `${value > 0 ? "+" : ""}${value.toLocaleString("ko-KR")}%`;
}

/**
 * 구독자는 흐르는 값이 아니라 현재값이라 마지막 점만 더한다.
 * 조회수·좋아요는 기간 안에서 쌓이는 값이라 전부 더한다.
 */
export function sumTrend(trends: SocialTrend[], metric: LeaderboardMetric): number {
  if (metric === "followers") {
    return trends.reduce((sum, trend) => sum + (trend.points.at(-1)?.followers ?? 0), 0);
  }
  return trends.reduce((sum, trend) => sum + trend.points.reduce((subtotal, point) => subtotal + point[metric], 0), 0);
}

/** 서버가 계산한 요약값을 성과 화면과 deck이 똑같이 표시한다. */
export function summaryMetricValue(summary: LeaderboardSummary, metric: LeaderboardMetric): number {
  if (metric === "views") return summary.totalViews;
  if (metric === "likes") return summary.totalLikes;
  return summary.totalFollowers;
}

/**
 * 「상위」의 정의. 조회수 내림차순이다 — 시안의 8,968 / 7,319 / 6,763 이 그 순서이고,
 * 좋아요(413 / 527 / 345)는 순서가 아니다.
 *
 * 여기 두는 이유는 성과 화면과 deck 이 "상위"를 다르게 세면 안 되기 때문이다.
 * 지금은 deck 만 쓰지만, 성과 화면 표가 정렬을 갖게 되면 같은 것을 써야 한다.
 */
export function topPosts(posts: DeployedPostMetric[], count = 3): DeployedPostMetric[] {
  return [...posts].sort((left, right) => right.views - left.views).slice(0, count);
}

/** "만든 홍보물" 캐러셀의 정렬 갈래. */
export type PostSortKey = "latest" | "views" | "likes";

export const POST_SORT_OPTIONS: { id: PostSortKey; label: string }[] = [
  { id: "latest", label: "최신순" },
  { id: "views", label: "조회순" },
  { id: "likes", label: "좋아요순" },
];

/** 자르지 않는다 — topPosts(상위 몇 건)와 달리 캐러셀은 전부를 순서만 바꿔 보여준다. */
export function sortPosts(posts: DeployedPostMetric[], key: PostSortKey): DeployedPostMetric[] {
  if (key === "latest") return [...posts].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  if (key === "likes") return [...posts].sort((left, right) => right.likes - left.likes);
  return [...posts].sort((left, right) => right.views - left.views);
}

/** 기간을 반으로 갈라 뒤쪽이 앞쪽보다 얼마나 늘었는지. 구독자만 첫 점 대비 마지막 점이다. */
export function trendChange(trends: SocialTrend[], metric: LeaderboardMetric): number {
  if (trends.length === 0) return 0;
  if (metric === "followers") {
    const first = trends.reduce((sum, trend) => sum + (trend.points[0]?.followers ?? 0), 0);
    const last = trends.reduce((sum, trend) => sum + (trend.points.at(-1)?.followers ?? 0), 0);
    return first === 0 ? 0 : Math.round(((last - first) / first) * 1_000) / 10;
  }
  const midpoint = Math.max(1, Math.floor(trends[0]?.points.length / 2));
  const previous = trends.reduce((sum, trend) => sum + trend.points.slice(0, midpoint).reduce((subtotal, point) => subtotal + point[metric], 0), 0);
  const current = trends.reduce((sum, trend) => sum + trend.points.slice(midpoint).reduce((subtotal, point) => subtotal + point[metric], 0), 0);
  return previous === 0 ? 0 : Math.round(((current - previous) / previous) * 1_000) / 10;
}

/**
 * 한 채널의 기간 합계. sumTrend 와 같은 규칙을 한 줄에만 적용한다 —
 * 범례 합계가 요약 카드 값과 어긋나면 안 되므로 규칙을 나눠 쓰지 않는다.
 */
export function sumPlatform(trend: SocialTrend, metric: LeaderboardMetric): number {
  if (metric === "followers") return trend.points.at(-1)?.followers ?? 0;
  return trend.points.reduce((sum, point) => sum + point[metric], 0);
}

/**
 * 날짜별 전 채널 합계. 스파크라인이 쓴다 — 요약 카드가 보이는 값과 같은 계산이라야
 * 선 끝과 카드 숫자가 따로 놀지 않는다.
 *
 * ⚠️ 구독자는 흐르는 값이 아니라 현재값이라 sumTrend 가 마지막 점만 더한다.
 *    날짜별로는 그날의 전 채널 현재값을 더하면 되므로 여기서는 세 지표가 같다.
 */
export function dailyTotals(trends: SocialTrend[], metric: LeaderboardMetric): number[] {
  const length = trends.reduce((max, trend) => Math.max(max, trend.points.length), 0);
  return Array.from({ length }, (_, index) =>
    trends.reduce((sum, trend) => sum + (trend.points[index]?.[metric] ?? 0), 0));
}

/**
 * 「2026. 8. 30. 15:04 기준 · 3분 전 동기화」.
 *
 * 절대와 상대를 함께 보인다 — 상대만이면 언제 받은 값인지 남지 않고, 절대만이면
 * 얼마나 묵었는지 바로 안 읽힌다. 46절.
 *
 * ⚠️ 상대 표기는 그릴 때 계산한다. 저절로 흐르지 않으므로 다시 그리기 전까지는
 *    「3분 전」에 멈춰 있다. 값 자체는 정직하다 — 그때 받은 데이터가 맞다.
 */
export function syncedAtText(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const stamp = at.toLocaleString("ko-KR", {
    year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return `${stamp} 기준 · ${relativeText(at, now)} 동기화`;
}

/** 「방금」 · 「3분 전」. syncedAtText 의 뒷조각을 따로 쓸 때. */
export function syncedRelative(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "" : relativeText(at, now);
}

function relativeText(at: Date, now: Date): string {
  const seconds = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
  if (seconds < 60) return "방금";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.round(hours / 24)}일 전`;
}
