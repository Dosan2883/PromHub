import { getCurrentUser } from "../auth/auth-state";
import { fetchLeaderboard } from "../leaderboard/leaderboard-api";
import {
  METRICS,
  PERIOD_OPTIONS,
  PLATFORM_LABELS,
  PLATFORM_MARKS,
  changeText,
  compactFormatter,
  formatDate,
  numberFormatter,
  sumTrend,
  topPosts,
  trendChange,
} from "../leaderboard/leaderboard-metrics";
import type { DeployedPostMetric, LeaderboardData, LeaderboardMetric, SocialTrend } from "../leaderboard/types";

/**
 * 로그인 후 첫 화면(홍보 계정) — 3분할 셸.
 *
 * 시안   design-reference/post-login-home.html
 * 기준값 design-reference/post-login-home-baseline.md
 *
 * 숫자는 성과 화면과 같은 계산을 쓴다(leaderboard-metrics.ts). 겉모습만 다르다 —
 * 같은 데이터로 두 화면이 다른 값을 보이면 명백한 버그다.
 *
 * 상태는 블록마다 따로 간다. 성과 화면은 오류가 나면 화면을 통째로 갈아 끼우지만,
 * 이 화면에는 성과 말고도 AI 도구와 TOP 3 가 있어 그 방식이면 함께 사라진다.
 */

type RailItem = {
  label: string;
  /** 이 화면 자신이면 screen을 비운다 — 눌러도 갈 곳이 없다. */
  screen?: string;
};

/**
 * 여섯 항목이 언제나 다 보인다. 이 화면 자체가 홍보 계정 전용이라
 * .app-nav 처럼 "홍보물 만들기·성과를 숨기는" 처리가 필요 없다.
 *
 * 「작업 홈」이 맨 위인 이유: 레일이 있는 화면은 이 화면뿐이다. 레일을 보는 사람은
 * 이미 작업 홈에 들어와 있으므로 현재 위치가 먼저고, 밖으로 나가는 문(홈)이 그다음이다.
 * 상단 헤더는 반대로 「홈」이 먼저다 — 헤더는 홈의 것이고 레일은 이 화면의 것이다.
 */
const RAIL_ITEMS: RailItem[] = [
  { label: "작업 홈" },
  { label: "홈", screen: "home" },
  { label: "홍보물 만들기", screen: "studio" },
  { label: "피드", screen: "feed" },
  { label: "성과", screen: "dashboard" },
  { label: "관광 데이터", screen: "gallery" },
];

const SUMMARY_CARDS: { metric: LeaderboardMetric; label: string; note: string }[] = [
  { metric: "views", label: "총 조회수", note: "선택 기간 합계 · 이전 기간 대비" },
  { metric: "likes", label: "총 좋아요", note: "선택 기간 합계 · 이전 기간 대비" },
  { metric: "followers", label: "총 구독자", note: "연결 계정 현재값 · 이전 기간 대비" },
];

/**
 * AI 도구 3종. 표식은 고정 상자 안에 놓인 글자라 행간을 1로 못 박는다 — 2절 예외 (1).
 *
 * 부제의 모델 이름은 content-studio 의 기본 제공자다. 사용자가 스튜디오에서 고른 값을
 * 그대로 비추지는 못한다 — 그 값이 스튜디오 안에만 있다. 미결로 남긴다(26절).
 */
const AI_TOOLS: { tone: string; mark: string; label: string; note: string }[] = [
  { tone: "violet", mark: "Aa", label: "문구 만들기", note: "Gemini · gemini-3.6-flash" },
  { tone: "pink", mark: "1:1", label: "카드뉴스 만들기", note: "Pollinations.ai · flux" },
  { tone: "mint", mark: "9:16", label: "숏폼 만들기", note: "Shotstack · stage" },
];

/** 로딩 카드 안 막대 폭. 카드마다 달라야 같은 그림 세 장으로 안 보인다. */
const TOP_SKELETON_WIDTHS = [200, 160, 180];

const todayFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

/** 로딩 막대 폭. 카드마다 조금씩 달라야 같은 그림 세 장으로 안 보인다. */
const SKELETON_VALUE_WIDTHS = [160, 120, 140];

type DeckState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: LeaderboardData };

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

/* ── 레일 ────────────────────────────────────────────────────── */

function railMarkup(state: DeckState): string {
  const user = getCurrentUser();
  const accounts = state.kind === "ready" ? state.data.accounts : [];
  const connected = accounts.filter((account) => account.connected).length;
  const initial = user ? [...user.name][0] ?? "·" : "·";
  // 지역이 없는 계정(가입 때 고르지 않은 경우)은 이름을 대신 보여준다.
  const province = user?.province ?? "";
  const district = user?.district ?? user?.name ?? "";

  const links = RAIL_ITEMS.map((item) => {
    const active = item.screen ? "" : " deck-rail__link--active";
    const current = item.screen ? "" : ' aria-current="page"';
    const target = item.screen ? ` data-screen="${escapeHtml(item.screen)}"` : "";
    return `<button class="deck-rail__link${active}" type="button"${target}${current}>${escapeHtml(item.label)}</button>`;
  }).join("");

  return `
    <div class="deck-rail__brand">
      <span class="deck-rail__mark" aria-hidden="true"></span>
      <span class="deck-rail__name">PromHub</span>
    </div>
    <nav class="deck-rail__nav" aria-label="주요 기능">${links}</nav>
    <div class="deck-rail__sns">
      <span class="deck-rail__sns-label">SNS 연결</span>
      <span class="deck-rail__sns-count">${connected} / ${accounts.length || 4} 채널</span>
      ${connected > 0
        ? `<span class="deck-rail__sns-marks">${accounts.filter((account) => account.connected).map((account) => `
            <span class="deck-rail__sns-mark" data-platform="${account.platform}">${escapeHtml(PLATFORM_MARKS[account.platform])}</span>`).join("")}
        </span>`
        : '<span class="deck-rail__sns-note">연결하면 성과가 채워집니다</span>'}
      <button class="deck-rail__sns-manage" type="button" data-screen="dashboard">계정 관리 →</button>
    </div>
    <div class="deck-rail__foot">
      <p class="deck-rail__offline" role="status">
        <span class="deck-rail__offline-dot" aria-hidden="true"></span>
        <span class="deck-rail__offline-text">오프라인 · 저장된 화면만 사용할 수 있습니다</span>
      </p>
      <!-- 계정 메뉴(마이페이지·로그아웃)는 아직 안 붙였다. 눌러도 아무 일도 없다 — 결정문 24절 (8). -->
      <button class="deck-rail__account" type="button">
        <span class="deck-rail__avatar" aria-hidden="true">${escapeHtml(initial)}</span>
        <span class="deck-rail__identity">
          ${province ? `<span class="deck-rail__province">${escapeHtml(province)}</span>` : ""}
          <span class="deck-rail__district">${escapeHtml(district)}</span>
        </span>
      </button>
    </div>`;
}

/* ── 제목 줄 ─────────────────────────────────────────────────── */

function headMarkup(periodDays: number): string {
  const user = getCurrentUser();
  const region = user?.district ?? user?.name ?? "내";
  const periods = PERIOD_OPTIONS
    .map((days) => `<option value="${days}"${days === periodDays ? " selected" : ""}>최근 ${days}일</option>`)
    .join("");
  return `
      <header class="deck-head">
        <div class="deck-head__copy">
          <p class="deck-head__eyebrow">TODAY · ${escapeHtml(todayFormatter.format(new Date()))} · 최근 ${periodDays}일</p>
          <h1 class="deck-head__title">${escapeHtml(region)} 채널, 지금 이 상태입니다</h1>
        </div>
        <div class="deck-head__actions">
          <select class="deck-head__period" data-period aria-label="조회 기간">${periods}</select>
          <!-- 서랍은 3단계다. 지금은 자리만 있고 눌러도 아무 일도 없다. -->
          <button class="deck-head__drawer-open" type="button" disabled>사진첩</button>
        </div>
      </header>`;
}

/* ── 블록 오류 · 요약 · 차트 ─────────────────────────────────── */

function blockErrorMarkup(label: string, title: string, message: string): string {
  return `
      <section class="deck-block-error" role="alert">
        <div class="deck-block-error__copy">
          <p class="deck-block-error__label">${escapeHtml(label)}</p>
          <p class="deck-block-error__title">${escapeHtml(title)}</p>
          <p class="deck-block-error__message">${escapeHtml(message)}</p>
        </div>
        <div class="deck-block-error__actions">
          <button class="deck-block-error__retry" type="button" data-action="reload">다시 시도</button>
        </div>
      </section>`;
}

function summaryMarkup(state: DeckState): string {
  if (state.kind === "error") {
    return blockErrorMarkup("ERROR · 성과 데이터", "성과를 불러오지 못했습니다", state.message);
  }
  if (state.kind === "loading") {
    const cards = SKELETON_VALUE_WIDTHS.map((width) => `
        <article class="deck-summary__card deck-summary__card--loading" aria-hidden="true">
          <span class="deck-summary__bar" style="width: 64px; height: 20px"></span>
          <span class="deck-summary__bar" style="width: ${width}px; height: 36px"></span>
          <span class="deck-summary__bar" style="width: 200px; height: 20px"></span>
        </article>`).join("");
    return `<section class="deck-summary" role="status" aria-label="성과 요약을 불러오는 중">${cards}
      </section>`;
  }

  const trends = connectedTrends(state.data);
  const cards = SUMMARY_CARDS.map((card) => {
    const change = trendChange(trends, card.metric);
    // 연결 계정이 없으면 변화율이 0이라 "변화 없음"으로 나오는데, 잴 것이 없는 것과
    // 재 보니 그대로인 것은 다른 사실이다. 시안대로 NO DATA 로 가른다.
    const badge = trends.length === 0
      ? '<span class="deck-summary__change" data-direction="none">NO DATA</span>'
      : `<span class="deck-summary__change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${escapeHtml(changeText(change))}</span>`;
    return `
        <article class="deck-summary__card" data-metric="${card.metric}">
          <div class="deck-summary__head">
            <span class="deck-summary__label">${escapeHtml(card.label)}</span>
            ${badge}
          </div>
          <strong class="deck-summary__value">${escapeHtml(numberFormatter.format(sumTrend(trends, card.metric)))}</strong>
          <span class="deck-summary__note">${escapeHtml(card.note)}</span>
        </article>`;
  }).join("");
  return `<section class="deck-summary" aria-label="성과 요약">${cards}
      </section>`;
}

/** 연결된 계정의 추이만 센다 — 성과 화면과 같은 규칙이다. */
function connectedTrends(data: LeaderboardData): SocialTrend[] {
  const connected = new Set(data.accounts.filter((account) => account.connected).map((account) => account.platform));
  return data.trends.filter((trend) => connected.has(trend.platform));
}

/**
 * 시안 크기(1046×160)로 그리는 꺾은선. 성과 화면의 chart()와 따로 두는 이유는
 * SVG 기하가 표현이기 때문이다 — 눈금이 조금 달라도 사용자가 읽는 숫자는
 * 요약 카드에 있어 갈라지지 않는다 (결정문 25절).
 */
function chartSvg(trends: SocialTrend[], metric: LeaderboardMetric): string {
  const width = 1046;
  const height = 160;
  const padding = { top: 16, right: 16, bottom: 16, left: 56 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const values = trends.flatMap((trend) => trend.points.map((point) => point[metric]));
  if (values.length === 0) return "";

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const minimum = metric === "followers" ? Math.floor(rawMin * 0.98) : 0;
  const maximum = Math.max(minimum + 1, Math.ceil(rawMax * 1.08));
  const range = maximum - minimum;
  const yFor = (value: number): number => padding.top + plotHeight - ((value - minimum) / range) * plotHeight;
  const xFor = (index: number, count: number): number => padding.left + (count <= 1 ? 0 : (index / (count - 1)) * plotWidth);

  const grid = Array.from({ length: 4 }, (_, index) => {
    const ratio = index / 3;
    const y = padding.top + ratio * plotHeight;
    const value = maximum - range * ratio;
    return `<g class="deck-chart__grid"><line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" /><text x="${padding.left - 12}" y="${y + 4}" text-anchor="end">${escapeHtml(compactFormatter.format(value))}</text></g>`;
  }).join("");

  const lines = trends.map((trend) => {
    const points = trend.points.map((point, index) => `${xFor(index, trend.points.length).toFixed(1)},${yFor(point[metric]).toFixed(1)}`).join(" ");
    const last = trend.points.at(-1);
    const lastIndex = trend.points.length - 1;
    return `<polyline class="deck-chart__line" data-platform="${trend.platform}" points="${points}" />`
      + (last ? `<circle class="deck-chart__dot" data-platform="${trend.platform}" cx="${xFor(lastIndex, trend.points.length)}" cy="${yFor(last[metric])}" r="3.5" />` : "");
  }).join("");

  const label = METRICS.find((item) => item.id === metric)?.label ?? metric;
  return `<svg class="deck-chart__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="SNS별 일자별 ${escapeHtml(label)} 추이">${grid}${lines}</svg>`;
}

function chartMarkup(state: DeckState, metric: LeaderboardMetric): string {
  const tabs = METRICS.map((item) => `
            <button class="deck-chart__tab" type="button" data-metric="${item.id}" aria-pressed="${item.id === metric}">${escapeHtml(item.label)}</button>`).join("");

  let body: string;
  if (state.kind === "loading") {
    body = '<div class="deck-chart__canvas deck-chart__canvas--loading" aria-hidden="true"></div>';
  } else if (state.kind === "error") {
    body = `
          <div class="deck-chart__notice" role="alert">
            <p class="deck-chart__notice-label" data-kind="error">ERROR · 추이</p>
            <p class="deck-chart__notice-text">추이를 불러오지 못했습니다</p>
            <button class="deck-chart__notice-action" type="button" data-action="reload">다시 시도</button>
          </div>`;
  } else {
    const trends = connectedTrends(state.data);
    if (trends.length === 0) {
      body = `
          <div class="deck-chart__notice" role="status">
            <p class="deck-chart__notice-label">EMPTY STATE · 기본값</p>
            <p class="deck-chart__notice-text">연결된 SNS 계정이 없습니다. 계정을 연결하면 추이가 표시됩니다.</p>
            <button class="deck-chart__notice-action" type="button" data-screen="dashboard">SNS 계정 연결</button>
          </div>`;
    } else {
      const points = trends[0]?.points ?? [];
      const dates = points.map((point, index) => {
        const show = index === 0 || index === points.length - 1 || index === Math.floor((points.length - 1) / 2);
        return show ? `<span>${escapeHtml(formatDate(point.date))}</span>` : "";
      }).join("");
      body = `
          <div class="deck-chart__plot">
            <div class="deck-chart__canvas">${chartSvg(trends, metric)}</div>
            <div class="deck-chart__dates" aria-hidden="true">${dates}</div>
          </div>`;
    }
  }

  return `
      <section class="deck-chart" aria-labelledby="deck-chart-title">
        <div class="deck-chart__head">
          <div class="deck-chart__copy">
            <p class="deck-chart__eyebrow">DAILY TREND</p>
            <h2 class="deck-chart__title" id="deck-chart-title">날짜별 채널 추이</h2>
          </div>
          <div class="deck-chart__tabs" role="group" aria-label="그래프 지표">${tabs}
          </div>
        </div>${body}
      </section>`;
}

/* ── AI 도구 · TOP 3 ─────────────────────────────────────────── */

function toolsMarkup(): string {
  const cards = AI_TOOLS.map((tool) => `
        <button class="deck-tool" type="button" data-screen="studio">
          <span class="deck-tool__mark" data-tone="${tool.tone}" aria-hidden="true">${escapeHtml(tool.mark)}</span>
          <span class="deck-tool__copy">
            <span class="deck-tool__label">${escapeHtml(tool.label)}</span>
            <span class="deck-tool__note">${escapeHtml(tool.note)}</span>
          </span>
        </button>`).join("");
  return `<section class="deck-tools" aria-label="AI 도구">${cards}
      </section>`;
}

function topCardMarkup(post: DeployedPostMetric, rank: number): string {
  const marks = post.platforms.map((platform) => `
              <span class="deck-top__platform" data-platform="${platform}" title="${escapeHtml(PLATFORM_LABELS[platform])}">${escapeHtml(PLATFORM_MARKS[platform])}</span>`).join("");
  // 지어낸 값이면 칩을 붙인다. 서버가 "measured" 를 보내기 시작하면 저절로 빠진다.
  const chip = post.metricsSource === "estimated"
    ? '<span class="deck-top__estimated">예시</span>'
    : "";
  return `
          <button class="deck-top__card" type="button" data-post-id="${escapeHtml(post.id)}">
            <span class="deck-top__card-head">
              <span class="deck-top__rank-group">
                <span class="deck-top__rank">TOP ${rank}</span>
                ${chip}
              </span>
              <span class="deck-top__date">${escapeHtml(formatDate(post.createdAt))}</span>
            </span>
            <span class="deck-top__card-title">${escapeHtml(post.title)}</span>
            <span class="deck-top__platforms">${marks}
            </span>
            <span class="deck-top__metrics">
              <span class="deck-top__metric"><strong>${escapeHtml(numberFormatter.format(post.views))}</strong><small>조회수</small></span>
              <span class="deck-top__metric"><strong>${escapeHtml(numberFormatter.format(post.likes))}</strong><small>좋아요</small></span>
            </span>
          </button>`;
}

function topMarkup(state: DeckState): string {
  const posts = state.kind === "ready" ? state.data.posts : [];
  const count = state.kind === "ready"
    ? `<span class="deck-top__count">${escapeHtml(numberFormatter.format(posts.length))}건 중 상위 3건</span>`
    : "";

  let body: string;
  if (state.kind === "loading") {
    body = `<div class="deck-top__row" aria-hidden="true">${TOP_SKELETON_WIDTHS.map((width) => `
          <div class="deck-top__card deck-top__card--loading">
            <span class="deck-top__bar" style="width: 72px; height: 16px"></span>
            <span class="deck-top__bar" style="width: ${width}px; height: 24px"></span>
            <span class="deck-top__bar" style="width: 96px; height: 16px"></span>
          </div>`).join("")}
        </div>`;
  } else if (state.kind === "error") {
    body = `
        <div class="deck-top__notice" role="alert" data-kind="error">
          <p class="deck-top__notice-text">배포한 글 성과를 불러오지 못했습니다</p>
          <button class="deck-top__notice-action" type="button" data-action="reload">다시 시도</button>
        </div>`;
  } else if (posts.length === 0) {
    body = `
        <div class="deck-top__notice" role="status">
          <p class="deck-top__notice-text">아직 배포한 홍보물이 없습니다. 만들고 채널을 골라 배포하면 여기에 성과가 쌓입니다.</p>
          <button class="deck-top__notice-action" type="button" data-screen="studio">첫 홍보물 만들기</button>
        </div>`;
  } else {
    body = `<div class="deck-top__row">${topPosts(posts).map((post, index) => topCardMarkup(post, index + 1)).join("")}
        </div>`;
  }

  return `
      <section class="deck-top" aria-labelledby="deck-top-title">
        <div class="deck-top__head">
          <div class="deck-top__copy">
            <h2 class="deck-top__title" id="deck-top-title">배포한 글 성과</h2>
            ${count}
          </div>
          <button class="deck-top__more" type="button" data-screen="dashboard">성과 → 표 전체 보기</button>
        </div>${body}
      </section>`;
}

function slotMarkup(modifier: string, label: string, note?: string): string {
  return `
      <div class="deck__slot deck__slot--${modifier}">
        <span class="deck__slot-label">${escapeHtml(label)}</span>
        ${note ? `<span class="deck__slot-note">${escapeHtml(note)}</span>` : ""}
      </div>`;
}

/* ── 조립 ────────────────────────────────────────────────────── */

export function mountDeck(root: HTMLElement): void {
  let periodDays: number = PERIOD_OPTIONS[1];
  let metric: LeaderboardMetric = "views";
  let state: DeckState = { kind: "loading" };
  let pending: AbortController | undefined;

  const render = (): void => {
    root.innerHTML = `
      <div class="deck">
        <aside class="deck__rail">${railMarkup(state)}</aside>
        <div class="deck__body">${headMarkup(periodDays)}${summaryMarkup(state)}${chartMarkup(state, metric)}${toolsMarkup()}${topMarkup(state)}
        </div>
        <aside class="deck__drawer" hidden>
          ${slotMarkup("drawer", "DRAWER · 사진첩", "소재 찾기 — 관광지 검색과 사진 고르기")}
        </aside>
      </div>`;
  };

  const load = async (): Promise<void> => {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    state = { kind: "loading" };
    render();
    try {
      const data = await fetchLeaderboard(periodDays, controller.signal);
      if (controller.signal.aborted) return;
      state = { kind: "ready", data };
    } catch (error) {
      if (controller.signal.aborted) return;
      state = { kind: "error", message: error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다." };
    }
    render();
  };

  render();
  void load();

  // 로그인·로그아웃으로 계정 카드와 성과 데이터가 함께 달라진다.
  window.addEventListener("promhub:auth-changed", () => { void load(); });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest('[data-action="reload"]')) {
      void load();
      return;
    }

    const tab = target.closest<HTMLElement>(".deck-chart__tab[data-metric]");
    if (tab) {
      // 지표만 바꾸는 것이라 다시 불러오지 않는다 — 세 지표가 한 응답에 다 들어 있다.
      metric = (tab.dataset.metric ?? "views") as LeaderboardMetric;
      render();
      return;
    }

    const link = target.closest<HTMLElement>("[data-screen]");
    const screen = link?.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !target.matches("[data-period]")) return;
    periodDays = Number(target.value);
    void load();
  });
}
