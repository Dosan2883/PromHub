/**
 * 내비게이션 항목 아이콘 — **레일과 상단바가 함께 쓴다.**
 *
 * ⚠️ 원래 `deck/rail.ts` 안에만 있었다. 상단바에도 같은 다섯 개가 필요해지면서 여기로 모았다 —
 *    40절 「막는 길은 가져다 쓰는 것(import)이거나 검사로 세우는 것뿐」. `brand/brand-mark.ts`
 *    가 P 마크를 모은 것과 같은 자리다.
 *    ⚠️ 옮겨 적었으면 **같은 그림이 두 벌**이 되어, 한쪽 도형만 고쳐도 아무도 모른다.
 *    레일에는 「홈」이 보이는데 상단바 「홈」만 아이콘이 다른 식이다.
 *
 * ⚠️ 그래픽 예외 — `stroke-width: 1.5` 는 「경계선 1px 한 종」과 다른 것이다.
 *    그 규칙은 면을 가르는 `border` 의 것이고 이것은 그림의 획이다. 46절.
 *
 * ⚠️ 색은 `currentColor` 다. 활성/비활성 색을 쓰는 쪽 CSS 한 곳에서 정한다.
 *
 * ⚠️ 클래스를 문자열로 안 받고 **유니온으로 받는다.** 값이 마크업에 그대로 들어가는데
 *    유니온이면 escapeHtml 이 필요 없다 — `brand-mark.ts` 와 같은 방식이다.
 */
export type NavIconClass =
  | "deck-rail__icon" | "app-nav__icon"
  /* 하위 항목은 16px 이다 — 상위와 같은 크기면 층이 안 갈린다. */
  | "deck-rail__subicon" | "app-nav__subicon";

/**
 * 상위 다섯은 화면 이름을 그대로 쓴다. 두 목록(RAIL_ITEMS · NAV_ITEMS)이 같은 키로 같은 그림을 집는다.
 * 뒤의 다섯은 하위 항목 것이다 — 「성과」가 지표 셋을 번갈아 쓰고, 피드가 내 것/전체로 갈린다.
 */
export type NavIconName =
  | "home" | "deck" | "studio" | "feed" | "gallery"
  | "views" | "likes" | "subscribers"
  | "feed-mine" | "feed-all";

/**
 * 「성과」가 돌려 쓰는 셋. 성과 화면이 보여 주는 지표가 정확히 이 셋이다 —
 * 조회 수 · 좋아요 · 구독자(leaderboard-metrics.ts 의 METRICS 와 같은 셋).
 */
export const DASHBOARD_ICONS = ["views", "likes", "subscribers"] as const;
export type DashboardIconName = (typeof DASHBOARD_ICONS)[number];

/**
 * 펼칠 때마다 하나 고른다.
 *
 * ⚠️ **직전 것은 빼고 고른다.** 셋 중에서 그냥 뽑으면 세 번에 한 번은 같은 것이 나와
 * 「안 바뀌었다」로 보인다 — 바뀌는 것이 눈에 보여야 한다는 요청이라 그 경우를 없앤다.
 */
export function pickDashboardIcon(previous?: DashboardIconName): DashboardIconName {
  const pool = DASHBOARD_ICONS.filter((name) => name !== previous);
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/**
 * 캐럿처럼 목록 항목이 아닌 그림도 같은 상자(20×20 · 획 1.5)를 쓴다.
 * 그것들까지 위 유니온에 넣지 않으려고 저수준 조립을 따로 연다.
 */
export function navSvg(paths: string, className: NavIconClass): string {
  return `<svg class="${className}" viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false"`
    + ` stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

const PATHS: Record<NavIconName, string> = {
  // 지붕과 몸통 — 돌아갈 곳
  home: '<path d="M3 9.4 10 3.75l7 5.65"/><path d="M4.9 8.6v7.65h10.2V8.6"/><path d="M8.2 16.25v-4.4h3.6v4.4"/>',
  // 격자 4칸 — 여러 블록이 한 화면에 모인 곳
  deck: '<rect x="2.75" y="2.75" width="6" height="6" rx="1.5"/><rect x="11.25" y="2.75" width="6" height="6" rx="1.5"/><rect x="2.75" y="11.25" width="6" height="6" rx="1.5"/><rect x="11.25" y="11.25" width="6" height="6" rx="1.5"/>',
  // 네모 안 십자 — 새로 만드는 곳
  studio: '<rect x="2.75" y="2.75" width="14.5" height="14.5" rx="3.5"/><path d="M10 6.75v6.5M6.75 10h6.5"/>',
  // 길이가 다른 가로 줄 — 흘러가는 목록
  feed: '<path d="M3.25 5.25h13.5M3.25 10h9.5M3.25 14.75h6.5"/>',
  // 지구 — 지역 데이터
  gallery: '<circle cx="10" cy="10" r="7.25"/><path d="M2.9 10h14.2"/><ellipse cx="10" cy="10" rx="3.1" ry="7.25"/>',

  // ── 하위 항목 ─────────────────────────────────────────────
  // 눈 — 조회 수
  views: '<path d="M2.5 10s2.9-4.9 7.5-4.9 7.5 4.9 7.5 4.9-2.9 4.9-7.5 4.9S2.5 10 2.5 10Z"/><circle cx="10" cy="10" r="2.2"/>',
  // 엄지척 — 좋아요
  likes: '<path d="M11.67 7.5V4.17A2.5 2.5 0 0 0 9.17 1.67L5.83 9.17v9.16h9.4a1.67 1.67 0 0 0 1.66-1.42l1.15-7.5a1.67 1.67 0 0 0-1.66-1.91z"/><path d="M5.83 18.33H3.33a1.67 1.67 0 0 1-1.66-1.67v-5.83a1.67 1.67 0 0 1 1.66-1.67h2.5"/>',
  // 사람 옆에 + — 구독자
  subscribers: '<circle cx="7.25" cy="6.5" r="3.25"/><path d="M1.75 16.75v-1.1a3.6 3.6 0 0 1 3.6-3.6h3.8a3.6 3.6 0 0 1 3.6 3.6v1.1"/><path d="M16.25 6.75v4.5M14 9h4.5"/>',
  // 사람 하나 — 내 피드
  "feed-mine": '<circle cx="10" cy="6.5" r="3.25"/><path d="M4.25 16.75v-1.1a3.6 3.6 0 0 1 3.6-3.6h4.3a3.6 3.6 0 0 1 3.6 3.6v1.1"/>',
  // 사람 여럿 — 전체 피드. 「내 피드」와 사람 수로만 갈린다.
  "feed-all": '<circle cx="8" cy="6.75" r="3"/><path d="M2.5 16.5v-1a3.5 3.5 0 0 1 3.5-3.5h4a3.5 3.5 0 0 1 3.5 3.5v1"/><path d="M13.9 4.15a3 3 0 0 1 0 5.2"/><path d="M15.1 12.15a3.5 3.5 0 0 1 2.4 3.32v1.03"/>',
};

export function navIcon(name: NavIconName, className: NavIconClass): string {
  return navSvg(PATHS[name], className);
}
