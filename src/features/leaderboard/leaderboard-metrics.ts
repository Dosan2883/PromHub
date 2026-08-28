import type { LeaderboardMetric, SocialPlatform, SocialTrend } from "./types";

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
