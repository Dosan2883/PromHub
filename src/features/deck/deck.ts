import { getCurrentUser } from "../auth/auth-state";
import { fetchPhotos } from "../gallery/gallery-api";
import type { Photo } from "../gallery/types";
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
/**
 * ⚠️ 부제(note)는 하드코딩이다. 고치는 사람은 **서버와 스튜디오 양쪽에 맞춰야** 한다.
 *
 * 제공자 이름 — `content-studio.ts` 의 `PROVIDER_LABELS` · `CARD_PROVIDER_LABELS`
 * 모델 이름   — `server/features/content-studio/config.ts` 의 기본값
 *               (`GEMINI_MODEL` · `POLLINATIONS_IMAGE_MODEL` 환경변수로 덮인다)
 *
 * 모으지 않은 이유: 기능 간 직접 import 를 하지 않는 규칙이 있고(content-studio ↔
 * post-feed 의 같은 라벨도 각자 둔다), 모델 이름은 클라이언트 상수가 아니라
 * 서버 응답(`/api/content-studio/config`)이라 상수로는 절반만 모인다.
 * 부제 세 줄 때문에 요청을 하나 더 만들 일이 아니다 — 결정문 38절.
 */
const AI_TOOLS: { tone: string; mark: string; label: string; note: string }[] = [
  { tone: "violet", mark: "Aa", label: "문구 만들기", note: "Gemini · gemini-3.6-flash" },
  { tone: "pink", mark: "1:1", label: "카드뉴스 만들기", note: "Pollinations.ai · flux" },
  // 앞 두 줄은 「제공자 · 모델」인데 Shotstack 에는 고를 모델이 없다. 그 자리에 있던
  // "stage" 는 샌드박스 환경 이름이라 이용자가 알 이유가 없고 「아직 시험 중」으로 읽힌다.
  // 대신 무엇을 받는지를 적는다.
  { tone: "mint", mark: "9:16", label: "숏폼 만들기", note: "Shotstack · MP4" },
];

/** 로딩 카드 안 막대 폭. 카드마다 달라야 같은 그림 세 장으로 안 보인다. */
const TOP_SKELETON_WIDTHS = [200, 160, 180];

/**
 * 서랍 지역 칩. 사진첩 본 화면(gallery.ts)의 REGIONS 와 같은 목록이다 —
 * 같은 기능이 두 곳에서 다르게 걸리면 안 된다. 320px 폭에서 두 줄이 되는 것은 감수한다.
 * 시안이 3개만 그린 것은 자리표시자다(패널에 PLACEHOLDER 라고 적혀 있다).
 */
const DRAWER_REGIONS = ["전체", "서울", "부산", "강원", "충청", "전라", "경상", "제주"];
const ALL_REGIONS = DRAWER_REGIONS[0];

/** 한 번에 담을 수 있는 사진 수. 시안 4b 의 「최대 5장」이다. */
const MAX_SELECTED = 5;

/** 서랍 격자 스켈레톤 칸 수. 한 화면에 들어오는 6칸을 채운다. */
const DRAWER_SKELETON = 6;

const todayFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

/** 로딩 막대 폭. 카드마다 조금씩 달라야 같은 그림 세 장으로 안 보인다. */
const SKELETON_VALUE_WIDTHS = [160, 120, 140];

type DeckState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: LeaderboardData };

/** 서랍은 자기 데이터를 따로 든다 — 성과 데이터와 섞지 않는다. */
type DrawerState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; photos: Photo[] };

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

/**
 * 800px 이하에서만 보이는 상단바. 레일이 드로어로 숨으므로 여는 단추가 필요하다.
 * ⚠️ 오프라인 띠를 여기 한 벌 더 둔다 — 레일 안의 띠는 드로어를 닫으면 함께 사라져
 * 오프라인인 줄 모르게 된다. `position: fixed` 로 빼내는 길은 막혀 있다:
 * 드로어를 transform 으로 밀면 transform 이 fixed 자손의 컨테이닝 블록이 되어
 * 띠가 함께 딸려 나간다. 규칙은 두 벌이지만 화면에 보이는 것은 항상 하나다 —
 * 801 이상은 레일 것만, 800 이하는 상단바 것만. 결정문 31절.
 */
function topbarMarkup(): string {
  return `
      <div class="deck-topbar">
        <div class="deck-topbar__row">
          <button class="deck-topbar__menu" type="button" data-action="rail-open" aria-label="메뉴 열기">☰</button>
          <span class="deck-topbar__mark" aria-hidden="true"></span>
          <span class="deck-topbar__name">PromHub</span>
        </div>
        <p class="deck-topbar__offline" role="status">
          <span class="deck-rail__offline-dot" aria-hidden="true"></span>
          <span class="deck-rail__offline-text">오프라인 · 저장된 화면만 사용할 수 있습니다</span>
        </p>
      </div>`;
}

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
          <button class="deck-head__drawer-open" type="button" data-action="drawer-open">사진첩</button>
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

/* ── 서랍 ────────────────────────────────────────────────────── */

/**
 * 썸네일 한 칸. 156×113 고정이라 순번 배지가 모든 칸에서 같은 자리에 온다 —
 * 정렬(justified) 배치는 행마다 높이가 달라져 배지가 흔들린다.
 */
function thumbMarkup(photo: Photo, order: number): string {
  const selected = order > 0;
  return `
          <button class="deck-drawer__thumb" type="button" data-photo-id="${escapeHtml(photo.id)}"
            data-selected="${selected}" aria-pressed="${selected}"
            title="${escapeHtml(photo.title)}">
            <img class="deck-drawer__image" src="${escapeHtml(photo.imageUrl)}" alt="" loading="lazy" />
            ${selected ? `<span class="deck-drawer__veil" aria-hidden="true"></span>
            <span class="deck-drawer__order" aria-hidden="true">${order}</span>` : ""}
            <span class="deck-drawer__name">${escapeHtml(photo.title)}</span>
          </button>`;
}

function drawerBodyMarkup(state: DrawerState, selected: Photo[], region: string, keyword: string): string {
  if (state.kind === "loading") {
    return `<div class="deck-drawer__grid" aria-hidden="true">${Array.from({ length: DRAWER_SKELETON }, () => `
          <span class="deck-drawer__thumb deck-drawer__thumb--loading"></span>`).join("")}
        </div>`;
  }
  if (state.kind === "error") {
    return `
        <div class="deck-drawer__notice" role="alert" data-kind="error">
          <p class="deck-drawer__notice-label">CONNECTION ERROR</p>
          <p class="deck-drawer__notice-text">사진을 불러올 수 없습니다</p>
          <p class="deck-drawer__notice-hint">${escapeHtml(state.message)}</p>
          <button class="deck-drawer__notice-action" type="button" data-action="drawer-reload">다시 시도</button>
        </div>`;
  }
  if (state.photos.length === 0) {
    // 문구는 사진첩 본 화면의 빈 상태와 같은 규칙으로 만든다 — 조건을 되짚어 준다.
    const conditions = [region === ALL_REGIONS ? "" : `'${region}'`, keyword ? `'${keyword}'` : ""].filter(Boolean);
    const hint = conditions.length > 0
      ? `${conditions.join(" · ")} 조건에 맞는 사진을 찾지 못했습니다.`
      : "조건을 바꿔 다시 찾아보세요.";
    return `
        <div class="deck-drawer__notice" role="status">
          <p class="deck-drawer__notice-label">EMPTY STATE</p>
          <p class="deck-drawer__notice-text">검색 결과가 없습니다</p>
          <p class="deck-drawer__notice-hint">${escapeHtml(hint)}</p>
        </div>`;
  }
  const order = new Map(selected.map((photo, index) => [photo.id, index + 1]));
  return `<div class="deck-drawer__grid">${state.photos.map((photo) => thumbMarkup(photo, order.get(photo.id) ?? 0)).join("")}
        </div>`;
}

function drawerMarkup(state: DrawerState, selected: Photo[], region: string, keyword: string): string {
  const chips = DRAWER_REGIONS.map((item) => `
            <button class="deck-drawer__chip" type="button" data-region="${escapeHtml(item)}" data-active="${item === region}" aria-pressed="${item === region}">${escapeHtml(item)}</button>`).join("");
  const count = selected.length;
  return `
      <div class="deck-drawer__head">
        <div class="deck-drawer__copy">
          <p class="deck-drawer__eyebrow">DRAWER · 사진첩${count > 0 ? ` · 선택 ${count}장 / 최대 ${MAX_SELECTED}장` : ""}</p>
          <h2 class="deck-drawer__title">소재 찾기</h2>
        </div>
        <button class="deck-drawer__close" type="button" data-action="drawer-close" aria-label="사진첩 닫기">✕</button>
      </div>
      <input class="deck-drawer__search" type="search" data-drawer-search
        placeholder="관광지나 지역으로 검색" aria-label="사진 검색" value="${escapeHtml(keyword)}" />
      <div class="deck-drawer__chips" role="group" aria-label="지역 선택">${chips}
      </div>
      ${drawerBodyMarkup(state, selected, region, keyword)}
      <div class="deck-drawer__foot">
        <button class="deck-drawer__submit" type="button" data-action="drawer-submit"${count === 0 ? " disabled" : ""}>${
          count === 0 ? "사진을 먼저 고르세요" : `${count}장으로 홍보물 만들기`}</button>
        <p class="deck-drawer__hint">${count === 0
          ? `한 번에 ${MAX_SELECTED}장까지 담을 수 있습니다.`
          : `다시 누르면 담기가 풀립니다. 최대 ${MAX_SELECTED}장.`}</p>
      </div>`;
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

  // 서랍 — 열림 여부·데이터·필터·선택을 deck 안에 들고 있는다.
  // 서랍을 닫아도 선택은 남는다. 실수로 닫았을 때 다시 고르는 수고를 없앤다.
  let drawerOpen = false;
  // 800px 이하에서만 뜻이 있다. 넓은 폭에서는 레일이 늘 보이므로 이 값이 무엇이든
  // 화면이 같다 — CSS 가 미디어 쿼리 안에서만 이 상태를 읽는다.
  let railOpen = false;
  let drawer: DrawerState = { kind: "loading" };
  let drawerRegion = ALL_REGIONS;
  let drawerKeyword = "";
  let selected: Photo[] = [];
  let drawerPending: AbortController | undefined;

  const render = (): void => {
    // 서랍은 상태가 바뀔 때마다 통째로 다시 그린다. 검색칸도 새 요소가 되므로
    // 엔터로 검색하면 커서가 빠진다. 치던 자리까지 되살린다.
    // 서랍을 닫는 render 는 검색칸이 사라지므로 next 가 없어 저절로 건너뛴다.
    const live = document.activeElement;
    const keepSearch = live instanceof HTMLInputElement && live.matches("[data-drawer-search]");
    const caret = keepSearch ? live.selectionStart : null;

    root.innerHTML = `
      <div class="deck" data-rail-open="${railOpen}">
        <aside class="deck__rail">${railMarkup(state)}</aside>
        <div class="deck__scrim" data-action="rail-close" aria-hidden="true"></div>
        <div class="deck__body">${topbarMarkup()}${headMarkup(periodDays)}${summaryMarkup(state)}${chartMarkup(state, metric)}${toolsMarkup()}${topMarkup(state)}
        </div>
        <aside class="deck__drawer"${drawerOpen ? "" : " hidden"} aria-label="사진첩">${
          drawerOpen ? drawerMarkup(drawer, selected, drawerRegion, drawerKeyword) : ""}
        </aside>
      </div>`;

    if (!keepSearch) return;
    const next = root.querySelector<HTMLInputElement>("[data-drawer-search]");
    if (!next) return;
    next.focus();
    if (caret !== null) next.setSelectionRange(caret, caret);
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

  const loadPhotos = async (): Promise<void> => {
    drawerPending?.abort();
    const controller = new AbortController();
    drawerPending = controller;
    drawer = { kind: "loading" };
    render();
    try {
      const page = await fetchPhotos(1, {
        ...(drawerRegion === ALL_REGIONS ? {} : { region: drawerRegion }),
        ...(drawerKeyword ? { keyword: drawerKeyword } : {}),
      }, controller.signal);
      if (controller.signal.aborted) return;
      drawer = { kind: "ready", photos: page.photos };
    } catch (error) {
      if (controller.signal.aborted) return;
      drawer = { kind: "error", message: error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다." };
    }
    render();
  };

  /** 다시 누르면 풀린다. 순번은 담은 차례라 중간을 빼면 뒤가 앞으로 당겨진다. */
  const toggleSelected = (photoId: string): void => {
    if (drawer.kind !== "ready") return;
    const photo = drawer.photos.find((item) => item.id === photoId);
    if (!photo) return;
    const at = selected.findIndex((item) => item.id === photoId);
    if (at >= 0) selected = selected.filter((item) => item.id !== photoId);
    else if (selected.length < MAX_SELECTED) selected = [...selected, photo];
    else return; // 가득 찼다. 무엇도 바꾸지 않는다.
    render();
  };

  render();

  // ⚠️ 마운트 시점에는 부르지 않는다. 모든 화면이 부팅 때 함께 마운트되는데
  // 그때는 로그인 전이라 /api/leaderboard 가 401 을 받는다.
  // 같은 API·같은 자격을 쓰는 성과 화면(leaderboard.ts)이 이미 「화면에 들어올 때」
  // 부르고 있어 그 방법을 그대로 가져왔다.
  //
  // queueMicrotask 로 미룬 뒤 실제로 착지한 화면을 다시 보는 것이 핵심이다 —
  // navigate 는 「요청」이고, 홍보 계정이 아니면 main.ts 가 홈으로 되돌린다.
  const loadIfOnDeck = (): void => {
    if (document.documentElement.dataset.screen === "deck") void load();
  };
  window.addEventListener("promhub:navigate", (event) => {
    const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
    if (screen !== "deck") return;
    queueMicrotask(loadIfOnDeck);
  });

  // 로그인·로그아웃으로 계정 카드와 성과 데이터가 함께 달라진다.
  // ⚠️ deck 에 있을 때만이다. 로그아웃은 홈으로 물러나므로 조건 없이 부르면
  // deck 에 있지도 않은데 두 번째 401 이 난다.
  window.addEventListener("promhub:auth-changed", () => { queueMicrotask(loadIfOnDeck); });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest('[data-action="reload"]')) {
      void load();
      return;
    }

    if (target.closest('[data-action="rail-open"]')) {
      railOpen = true;
      render();
      return;
    }
    if (target.closest('[data-action="rail-close"]')) {
      railOpen = false;
      render();
      return;
    }

    if (target.closest('[data-action="drawer-open"]')) {
      drawerOpen = true;
      render();
      // 처음 열 때만 불러온다. 다시 열면 앞서 본 목록과 선택이 그대로 남는다.
      if (drawer.kind === "loading") void loadPhotos();
      return;
    }
    if (target.closest('[data-action="drawer-close"]')) {
      drawerOpen = false;
      render();
      return;
    }
    if (target.closest('[data-action="drawer-reload"]')) {
      void loadPhotos();
      return;
    }
    if (target.closest('[data-action="drawer-submit"]')) {
      if (selected.length === 0) return;
      // gallery.ts 가 사진 상세에서 보내는 것과 같은 모양이다. provider 문구도 같게 둔다 —
      // 스튜디오가 출처를 그대로 본문에 적으므로 두 경로가 다르면 글이 갈린다.
      const photos = selected.map((photo) => ({
        title: photo.title,
        region: photo.region,
        imageUrl: photo.imageUrl,
        provider: "한국관광공사 관광사진 API",
      }));
      window.dispatchEvent(new CustomEvent("promhub:studio-photo-selected", { detail: { photos } }));
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "studio" } }));
      // 넘겼으니 남길 이유가 없다. 서랍을 닫고 선택을 비운다.
      drawerOpen = false;
      selected = [];
      render();
      return;
    }

    const chip = target.closest<HTMLElement>(".deck-drawer__chip[data-region]");
    if (chip) {
      drawerRegion = chip.dataset.region ?? ALL_REGIONS;
      void loadPhotos();
      return;
    }

    const thumb = target.closest<HTMLElement>(".deck-drawer__thumb[data-photo-id]");
    if (thumb?.dataset.photoId) {
      toggleSelected(thumb.dataset.photoId);
      return;
    }

    const tab = target.closest<HTMLElement>(".deck-chart__tab[data-metric]");
    if (tab) {
      // 지표만 바꾸는 것이라 다시 불러오지 않는다 — 세 지표가 한 응답에 다 들어 있다.
      metric = (tab.dataset.metric ?? "views") as LeaderboardMetric;
      render();
      return;
    }

    // ⚠️ 요소 종류로 먼저 좁힌다. main.ts 가 <html> 에도 data-screen 을 박으므로
    // (showScreen), 속성만으로 훑으면 closest 가 거기까지 올라가 deck 안 아무 클릭이나
    // 자기 화면 이동을 부른다 — 포커스를 뺏기고 화면이 맨 위로 튄다.
    // deck 의 이동 단추는 레일 6칸 · 계정 관리 · SNS 연결 · AI 카드 3종 · 첫 홍보물 ·
    // 표 전체 보기까지 전부 button 이다.
    const link = target.closest<HTMLElement>("button[data-screen]");
    const screen = link?.dataset.screen;
    if (screen) {
      // 좁은 폭에서 레일은 덮개다. 눌러서 화면을 옮겼으면 덮개는 걷혀야 한다 —
      // 안 그러면 돌아왔을 때 열린 채로 맞는다.
      railOpen = false;
      render();
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
    }
  });

  // 좁은 폭에서 서랍은 화면을 통째로 덮는다. 되돌아갈 길이 ✕ 하나뿐이면 부족하다.
  // 덮고 있는 쪽부터 걷는다 — 서랍이 레일 위에 온다.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (document.documentElement.dataset.screen !== "deck") return;
    if (drawerOpen) drawerOpen = false;
    else if (railOpen) railOpen = false;
    else return;
    render();
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !target.matches("[data-period]")) return;
    periodDays = Number(target.value);
    void load();
  });

  // 검색은 엔터로만 건다. 글자마다 부르면 12장을 받아 오는 요청이 줄줄이 쌓인다.
  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.matches("[data-drawer-search]")) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    drawerKeyword = target.value.trim();
    void loadPhotos();
  });
}
