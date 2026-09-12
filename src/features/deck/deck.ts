import { getCurrentUser } from "../auth/auth-state";
import { fetchPhotos, fetchTourismPhotoStatus } from "../gallery/gallery-api";
import { GALLERY_REGIONS } from "../gallery/region-data";
import type { Photo } from "../gallery/types";
import { fetchLeaderboard, fetchLeaderboardPost } from "../leaderboard/leaderboard-api";
import { bindPostDialog, closePostDialog, openPostDialog } from "../leaderboard/post-dialog";
// 저장·무효화는 공용 모듈이 맡는다 — 스튜디오와 같은 규칙을 써야 두 벌이 안 된다.
import {
  METRICS,
  PERIOD_OPTIONS,
  PLATFORM_LABELS,
  PLATFORM_MARKS,
  changeText,
  compactFormatter,
  dailyTotals,
  formatDate,
  numberFormatter,
  sumPlatform,
  summaryMetricValue,
  syncedAtText,
  syncedRelative,
  topPosts,
  trendChange,
} from "../leaderboard/leaderboard-metrics";
import type { DeployedPostMetric, LeaderboardData, LeaderboardMetric, SocialAccount, SocialTrend } from "../leaderboard/types";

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

/**
 * 레일(왼쪽 메뉴)과 그 안의 "워크스페이스" 이름은 rail.ts로 옮겼다 — 작업요청
 * "레일 고정 셸" 1단계로 studio 화면에도 같은 레일이 걸쳐 있어야 해서, deck 전용
 * 화면 밖(main.ts가 마운트)으로 뺐다. 이 파일은 이제 본문(레일 오른쪽)만 그린다.
 */

const SUMMARY_CARDS: { metric: LeaderboardMetric; label: string; note: string }[] = [
  { metric: "views", label: "총 조회수", note: "선택 기간 합계 · 이전 기간 대비" },
  { metric: "likes", label: "총 좋아요", note: "선택 기간 합계 · 이전 기간 대비" },
  { metric: "followers", label: "총 구독자", note: "연결 계정 현재값 · 이전 기간 대비" },
];

/**
 * ⚠️ **AI 도구 카드 3종을 걷었다.** 「문구·카드뉴스·숏폼 만들기」는 상단바의
 * 「홍보물 만들기」와 **같은 곳으로 가는 같은 길**이었다. 작업 홈은 성과를 보는 자리이지
 * 도구를 고르는 자리가 아니다 — AI_TOOLS·toolsMarkup 과 .deck-tool* 을 함께 지웠다.
 */

/** 로딩 카드 안 막대 폭. 카드마다 달라야 같은 그림 세 장으로 안 보인다. */
const TOP_SKELETON_WIDTHS = [200, 160, 180];

/**
 * 서랍 지역 칩. 사진첩 본 화면(gallery.ts)과 **같은 목록을 그대로 가져다 쓴다** —
 * 같은 기능이 두 곳에서 다르게 걸리면 안 된다. 320px 폭에서 두 줄이 되는 것은 감수한다.
 * 시안이 3개만 그린 것은 자리표시자다(패널에 PLACEHOLDER 라고 적혀 있다).
 *
 * ⚠️ 예전에는 이름 일곱 개를 여기 따로 적어 두고 주석으로만 「사진첩과 같다」고 했다.
 * 사진첩이 열일곱 곳으로 늘고 광주가 전남과 합쳐졌을 때 이쪽은 그대로 남아 조용히 갈라졌다.
 * 베껴 적지 말고 가져다 쓴다.
 *
 * 시/군/구까지는 두지 않는다 — 서랍은 좁아 칩이 한 줄 더 늘면 사진 자리를 먹는다.
 * 좁혀 찾는 일은 사진첩 본 화면이 맡고, 서랍은 소재를 훑는 자리다.
 */
const ALL_REGIONS = "전체";
const DRAWER_REGIONS: Array<{ label: string; query: string }> = [
  { label: ALL_REGIONS, query: "" },
  ...GALLERY_REGIONS.map((region) => ({ label: region.label, query: region.query })),
];

/** 칩에 보이는 이름으로 검색어를 찾는다. 「전체」이거나 모르는 이름이면 지역을 안 건다. */
function drawerRegionQuery(label: string): string {
  return DRAWER_REGIONS.find((item) => item.label === label)?.query ?? "";
}

/**
 * 한 번에 담을 수 있는 사진 수. 사진첩의 MAX_STUDIO_PHOTOS 와 같은 값이어야 한다 —
 * 받는 쪽(content-studio)에는 상한이 없어 보내는 쪽 둘이 각자 지킨다.
 * 한쪽만 바꾸면 같은 스튜디오에 경로마다 다른 장수가 들어간다.
 */
const MAX_SELECTED = 10;

/** 서랍 격자 스켈레톤 칸 수. 한 화면에 들어오는 6칸을 채운다. */
const DRAWER_SKELETON = 6;

/**
 * 서랍 한 쪽에 보여 줄 사진 수.
 *
 * ⚠️ 더 받아 뒤에 붙이지 않는다. 붙이면 서랍 칸이 계속 길어져 아래가 화면 밖으로 나간다.
 *    쪽을 넘겨서 보는 쪽이 칸 높이가 일정하다.
 */
const DRAWER_PAGE_SIZE = 14;

const todayFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

/**
 * 차트 좌우 여백을 폭에 따라 가른다. `styles.css` 의 `@media (max-width: 800px)` 와
 * 반드시 같은 경계여야 한다 — 어긋나면 그림만 넓어지고 블록은 안 따라온다.
 *
 * ⚠️ **이 숫자는 CSS 와 JS 두 곳에 있다.** CSS 쪽은 `styles.css` 의 `@media` 세 곳
 * (`max-width: 800px` 하나 · `min-width: 801px` 둘)이고 JS 쪽은 여기 하나다.
 * 한 벌 더 만들지 않으려고 `rail.ts` 도 이것을 import 해서 쓴다 —
 * 그쪽은 이 경계에서 레일이 드로어로 바뀌는지를 알아야 `inert` 를 붙이고 뗀다(62절 · E).
 * 경계를 바꾸면 **CSS 세 곳과 여기를 함께** 고칠 것.
 */
export const NARROW = window.matchMedia("(max-width: 800px)");

/** 로딩 막대 폭. 카드마다 조금씩 달라야 같은 그림 세 장으로 안 보인다. */
const SKELETON_VALUE_WIDTHS = [160, 120, 140];

type DeckState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: LeaderboardData };

/** 서랍은 자기 데이터를 따로 든다 — 성과 데이터와 섞지 않는다. */
type DrawerState =
  /**
   * photos 는 **앞서 보고 있던** 사진이다. 지역을 바꿀 때 화면을 뼈대로 비우지 않고
   * 앞 사진을 흐리게 남겨 둔 채 새것으로 갈아 끼우기 위해 들고 간다 —
   * 비웠다 채우면 매번 뼈대가 한 번 번쩍인다. 첫 열림에는 앞 사진이 없어 뼈대가 나온다.
   */
  | { kind: "loading"; photos?: Photo[] }
  | { kind: "error"; message: string }
  /** page·totalPages 로 화살표를 그린다. 한 쪽에 DRAWER_PAGE_SIZE 장씩 보여 준다. */
  | { kind: "ready"; photos: Photo[]; page: number; totalPages: number };

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

/* ── 제목 줄 ─────────────────────────────────────────────────── */

/**
 * ⚠️ 그래픽 예외 — SVG 선 굵기는 「경계선 1px 한 종」과 다른 것이다.
 *
 * 그 규칙은 면을 가르는 `border` 의 것이고, 여기 `stroke-width` 는 그림의 획이다.
 * 아이콘 1.5 · 스파크라인 2 · 꺾은선 2(대표 채널 3) · 격자 1 을 쓴다. 46절.
 */
const REFRESH_ICON = `<svg class="deck-head__refresh-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false"><path d="M16.5 8.5A6.5 6.5 0 1 0 15 13.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 4.5v4h-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/**
 * 알약은 "지금 보고 있는 기간"을 알리는 표시이고 옆 select 는 그것을 바꾸는 도구다.
 * 같은 글자가 두 번 나오지만 역할이 달라 시안대로 둔다 — 46절.
 */
/**
 * 서랍이 열렸다는 것을 `.deck` 에 **직접** 표시한다.
 *
 * ⚠️⚠️ 예전에는 `.deck:has(.deck__drawer:not([hidden]))` 로 **서랍을 찾아서** 알아냈다.
 *    그러면 **서랍이 `.deck` 안에 있어야만** 본문이 반응한다 —
 *    서랍을 화면 밖으로 옮기는 순간 규칙 **일곱 개가 한꺼번에 조용히 끊긴다**(101절).
 * ⚠️ 표시를 직접 붙이면 **서랍이 어디에 있든** 본문이 같이 움직인다.
 *    `:has` 는 「그 자리에 있는가」를 묻고 이 표시는 「열렸는가」를 말한다 —
 *    본문이 알고 싶은 것은 **뒤엣것**이다.
 * ⚠️ `data-drawer-search`·`data-drawer-page` 와 **속성 이름이 다르다**(`data-drawer`).
 *    `[data-drawer]` 로 고르면 저 둘은 안 걸린다 — 셋은 각각 다른 속성이다.
 */
function markDrawer(root: HTMLElement, open: boolean): void {
  root.querySelector<HTMLElement>(".deck")?.setAttribute("data-drawer", open ? "open" : "closed");
}

function headMarkup(periodDays: number, state: DeckState, drawerOpen: boolean): string {
  const user = getCurrentUser();
  const region = user?.district ?? user?.name ?? "내";
  const periods = PERIOD_OPTIONS
    .map((days) => `<option value="${days}"${days === periodDays ? " selected" : ""}>최근 ${days}일</option>`)
    .join("");
  const busy = state.kind === "loading";
  // 받기 전에는 기준 시각이 없다. 자리를 비우면 제목이 위로 튀므로 오늘 날짜만 둔다.
  const synced = state.kind === "ready"
    ? syncedAtText(state.data.generatedAt)
    : `${todayFormatter.format(new Date())} · 불러오는 중`;
  return `
      <header class="deck-head">
        <div class="deck-head__copy">
          <p class="deck-head__eyebrow">
            <span class="deck-head__pill">최근 ${periodDays}일</span>
            <span class="deck-head__synced">${escapeHtml(synced)}</span>
          </p>
          <h1 class="deck-head__title">${escapeHtml(region)} 채널, 지금 이 상태입니다</h1>
        </div>
        <div class="deck-head__actions">
          <button class="deck-head__refresh" type="button" data-action="reload"
            aria-label="성과 다시 불러오기" aria-busy="${busy}">${REFRESH_ICON}</button>
          <select class="deck-head__period" data-period aria-label="조회 기간">${periods}</select>
          <button class="deck-head__drawer-open" type="button" data-action="drawer-open"
            aria-expanded="${drawerOpen}">사진첩</button>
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

function summaryMarkup(state: DeckState, metric: LeaderboardMetric): string {
  if (state.kind === "error") {
    return blockErrorMarkup("ERROR · 성과 데이터", "성과를 불러오지 못했습니다", state.message);
  }
  if (state.kind === "loading") {
    // ⚠️ 막대 높이 28 / 36 / 20 은 실제 카드의 머리 28 · 값 36 · 설명 20 과 같다.
    // 자리표시자가 실제보다 낮으면 값이 도착할 때 블록이 튄다 — spec 5절 「같은 높이」.
    //
    // ⚠️ 블록 높이를 바꾸면 이 값도 함께 바꿔야 한다. ② 와 ③ 에서 두 번 어긋났다 —
    //    ② 가 요약 머리를 24 → 28 로 키웠고, ③ 이 TOP 제목을 17/24 → 20/28 로 올렸다.
    //    46절 ⑤ 에 세 블록 대조표가 있다.
    const cards = SKELETON_VALUE_WIDTHS.map((width) => `
        <article class="deck-summary__card deck-summary__card--loading" aria-hidden="true">
          <span class="deck-summary__bar deck-summary__bar--head" style="width: 64px"></span>
          <span class="deck-summary__bar deck-summary__bar--value" style="width: ${width}px"></span>
          <span class="deck-summary__bar deck-summary__bar--note" style="width: 200px"></span>
        </article>`).join("");
    return `<section class="deck-summary" role="status" aria-label="성과 요약을 불러오는 중">${cards}
      </section>`;
  }

  const trends = connectedTrends(state.data);
  const stale = staleAccounts(state.data);
  const staleNames = stale.map((account: SocialAccount) => PLATFORM_LABELS[account.platform] ?? account.platform).join(" · ");
  /**
   * 값 오른쪽 96×32. 같은 기간 일별 합계라 카드 숫자와 같은 데이터를 그린다.
   * 점이 하나뿐이면 선이 안 그려지므로 자리를 아예 비운다 — 빈 상자를 남기지 않는다.
   */
  const sparklineSvg = (list: SocialTrend[], metric: LeaderboardMetric): string => {
    const totals = dailyTotals(list, metric);
    if (totals.length < 2) return "";
    const lowest = Math.min(...totals);
    const span = Math.max(1, Math.max(...totals) - lowest);
    // 선 굵기 2 가 잘리지 않게 위아래로 2씩 물린다.
    const points = totals
      .map((value, index) => `${(2 + (index / (totals.length - 1)) * 92).toFixed(1)},${(30 - ((value - lowest) / span) * 28).toFixed(1)}`)
      .join(" ");
    return `<svg class="deck-summary__spark" viewBox="0 0 96 32" aria-hidden="true" focusable="false"><polyline points="${points}" /></svg>`;
  };
  const cards = SUMMARY_CARDS.map((card) => {
    const change = trendChange(trends, card.metric);
    // 연결 계정이 없으면 변화율이 0이라 "변화 없음"으로 나오는데, 잴 것이 없는 것과
    // 재 보니 그대로인 것은 다른 사실이다. 시안대로 NO DATA 로 가른다.
    // 일부 채널이 늦었으면 증감보다 그 사실이 먼저다 — 늦은 값으로 잰 증감은 오해를 만든다.
    const badge = stale.length > 0
      ? '<span class="deck-summary__change" data-direction="stale">일부 지연</span>'
      : trends.length === 0
        ? '<span class="deck-summary__change" data-direction="none">NO DATA</span>'
        : `<span class="deck-summary__change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${escapeHtml(changeText(change))}</span>`;
    // ⚠️ <article> 이 아니라 <button> 이다. 눌러서 차트 지표를 바꾸는 자리라
    //    키보드로도 닿아야 한다. 차트 탭과 같은 metric 하나를 본다.
    const chosen = card.metric === metric;
    // 잴 것이 없을 때는 계산 방식을 설명해 봐야 소용이 없다. 무엇을 하면 채워지는지 말한다.
    const defaultNote = card.metric === "views" && state.data.summary.viewTotalBasis === "deployed-posts"
      ? "동기화된 배포 글 누적 합계 · 이전 기간 대비"
      : card.note;
    const note = stale.length > 0
      ? `${staleNames} 저장된 최신값 포함 · ${formatDate(state.data.generatedAt)}까지`
      : trends.length === 0 && summaryMetricValue(state.data.summary, card.metric) === 0
        ? "계정을 연결하면 채워집니다"
        : defaultNote;
    return `
        <button class="deck-summary__card" type="button" data-metric="${card.metric}"
          aria-pressed="${chosen}">
          <div class="deck-summary__head">
            <span class="deck-summary__label">${escapeHtml(card.label)}</span>
            ${badge}
          </div>
          <div class="deck-summary__figure">
            <strong class="deck-summary__value">${escapeHtml(numberFormatter.format(summaryMetricValue(state.data.summary, card.metric)))}</strong>
            ${sparklineSvg(trends, card.metric)}
          </div>
          <span class="deck-summary__note">${escapeHtml(note)}</span>
        </button>`;
  }).join("");
  return `<section class="deck-summary" role="group" aria-label="성과 요약 · 누르면 그래프 지표가 바뀝니다">${cards}
      </section>`;
}

/**
 * 이번에 값을 못 받은 채널. **연결은 돼 있는데** 갱신이 실패한 것이다.
 *
 * 서버가 실제로 보내는 상태다 — `leaderboard-routes.ts` 가 저장된 연결마다 갱신을
 * 시도하고, 실패하면 그 계정에 `statusMessage` 를 붙인다(`result.status === "rejected"`).
 * **연결이 없어서 붙는 `statusMessage`(서버 설정 필요)와는 `connected` 로 갈린다.**
 *
 * ⚠️ 지금 화면에는 안 나타난다 — 시험 계정에 연결된 SNS 가 없어서다.
 *    미실측이 아니라 **「지금은 나타나지 않는 상태」**다. 응답을 물려 확인했다.
 */
function staleAccounts(data: LeaderboardData): SocialAccount[] {
  return data.accounts.filter((account) => account.connected && Boolean(account.statusMessage));
}

/**
 * 부분 동기화 실패 띠.
 *
 * ⚠️ 붉은색을 새로 만들지 않는다(시안 5절). 일부가 늦은 것은 **못 쓰는 상태가 아니다** —
 * 값은 보이고 일부만 묵었다. 붉은 면은 아무것도 못 받은 오류(`blockErrorMarkup`)의 것이다.
 */
function staleMarkup(data: LeaderboardData): string {
  const stale = staleAccounts(data);
  if (stale.length === 0) return "";
  const names = stale.map((account: SocialAccount) => PLATFORM_LABELS[account.platform] ?? account.platform).join(" · ");
  const rest = data.accounts.filter((account) => account.connected).length - stale.length;
  /**
   * ⚠️ 연결된 채널이 **전부** 묵으면 문장 둘이 같이 거짓이 된다.
   *   ① 제목의 「만」은 「나머지는 새 값이다」를 뜻하는데 나머지가 없다.
   *   ② 「나머지 0개 채널은 … 들어온 값입니다」는 **가리킬 대상이 없는 문장**이다.
   * 그래서 문구만 바꾸지 않고 ②는 **줄째로 뺀다** — 0을 다른 말로 적는 것이 아니라,
   * 할 말이 없으면 안 하는 것이 맞다. 「다시 시도하거나 그대로 볼 수 있습니다」는
   * 두 경우 다 필요해서 남긴다.
   * ⚠️ 붉은 면으로 바꾸지도 않는다 — 전부 묵었어도 **값은 보인다**(위 주석·시안 5절).
   *    아무것도 못 받은 오류(blockErrorMarkup)와는 여전히 다른 상태다.
   */
  const title = rest === 0
    ? `${escapeHtml(names)} 채널이 예전 값입니다`
    : `${escapeHtml(names)} 채널만 예전 값입니다`;
  const restLine = rest === 0
    ? ""
    : `나머지 ${rest}개 채널은 ${escapeHtml(syncedRelative(data.generatedAt))} 들어온 값입니다. `;
  return `
      <section class="deck-stale" role="status">
        <span class="deck-stale__mark" aria-hidden="true">!</span>
        <div class="deck-stale__copy">
          <p class="deck-stale__title">${title}</p>
          <p class="deck-stale__text">${restLine}다시 시도하거나 그대로 볼 수 있습니다.</p>
        </div>
        <div class="deck-stale__actions">
          <button class="deck-stale__retry" type="button" data-action="reload">다시 동기화</button>
          <button class="deck-stale__dismiss" type="button" data-action="stale-dismiss">그대로 보기</button>
        </div>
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
  // 시안 플롯 140. CSS 의 .deck-chart__canvas 높이와 반드시 같아야 한다 —
  // 어긋나면 viewBox 가 맞춰 줄면서 위아래에 빈 띠가 생긴다.
  const height = 140;
  /**
   * ⚠️ 좁은 폭에서는 y축 라벨을 접는다(시안 6절). 왼쪽 여백도 함께 줄여야 한다 —
   * 글자만 숨기면 56px 이 이유 없는 빈자리로 남는다.
   *
   * 이 값이 CSS 가 아니라 여기 있는 이유: SVG 좌표계라 미디어 쿼리가 못 건드린다.
   * 대신 폭이 800 경계를 넘으면 mountDeck 의 리스너가 다시 그린다.
   */
  const narrow = NARROW.matches;
  const padding = { top: 16, right: 16, bottom: 16, left: narrow ? 16 : 56 };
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
    const label = narrow ? "" : `<text x="${padding.left - 12}" y="${y + 4}" text-anchor="end">${escapeHtml(compactFormatter.format(value))}</text>`;
    // 마지막 줄이 바닥이다. 시안은 격자를 --line 으로 옅게 두고 밑선만 --line-strong 으로
    // 세운다 — 그림이 어디서 끝나는지 알리는 선이라 격자와 역할이 다르다.
    const base = index === 3 ? ' data-base="true"' : "";
    return `<g class="deck-chart__grid"${base}><line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" />${label}</g>`;
  }).join("");

  const lines = trends.map((trend) => {
    const points = trend.points.map((point, index) => `${xFor(index, trend.points.length).toFixed(1)},${yFor(point[metric]).toFixed(1)}`).join(" ");
    const last = trend.points.at(-1);
    const lastIndex = trend.points.length - 1;
    return `<polyline class="deck-chart__line" data-platform="${trend.platform}" points="${points}" />`
      + (last ? `<circle class="deck-chart__dot" data-platform="${trend.platform}" cx="${xFor(lastIndex, trend.points.length)}" cy="${yFor(last[metric])}" r="3.5" />` : "");
  }).join("");

  /**
   * 기준선과 점을 SVG 안에 둔다 — 꺾은선과 같은 좌표계라 점이 선 위에 정확히 앉는다.
   * HTML 로 띄우면 좁은 폭에서 viewBox 가 letterbox 되며 어긋난다.
   *
   * ⚠️ 미리 그려 두고 좌표만 옮긴다. 열 때마다 만들면 render() 를 부르게 되고,
   *    그러면 마우스가 움직일 때마다 본문이 통째로 다시 그려진다 — 30절·41절.
   * ⚠️ SVG 에는 HTML 의 hidden 이 안 먹는다. data-open 으로 여닫는다.
   */
  const cursor = `<g class="deck-chart__cursor" data-cursor>`
    + `<line class="deck-chart__cursor-line" x1="0" x2="0" y1="${padding.top}" y2="${padding.top + plotHeight}" />`
    + trends.map((trend) => `<circle class="deck-chart__cursor-dot" data-platform="${trend.platform}" cx="0" cy="0" r="4" />`).join("")
    + `</g>`;

  const label = METRICS.find((item) => item.id === metric)?.label ?? metric;
  return `<svg class="deck-chart__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="SNS별 일자별 ${escapeHtml(label)} 추이">${grid}${lines}${cursor}</svg>`;
}

function chartMarkup(state: DeckState, metric: LeaderboardMetric): string {
  const tabs = METRICS.map((item) => `
            <button class="deck-chart__tab" type="button" data-metric="${item.id}" aria-pressed="${item.id === metric}">${escapeHtml(item.label)}</button>`).join("");

  let body: string;
  if (state.kind === "loading") {
    // ⚠️ 실제 차트와 같은 높이라야 한다 — 그림만 두면 dates(16)와 범례(32.6)가 빠져
    //    값이 도착할 때 블록이 72.5 자란다. 실제 구조를 그대로 두고 안을 비운다.
    body = `
          <div class="deck-chart__plot" aria-hidden="true">
            <div class="deck-chart__canvas deck-chart__canvas--loading"></div>
            <div class="deck-chart__dates"><span>&nbsp;</span></div>
          </div>
          <ul class="deck-chart__legend" aria-hidden="true">
            <li class="deck-chart__legend-item"><span class="deck-top__bar" style="width: 120px; height: 20px"></span></li>
          </ul>`;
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
      // 라벨(EMPTY STATE)이 아니라 제목으로 말한다 — 시안 5절. 무엇을 하면 되는지도 함께.
      body = `
          <div class="deck-chart__notice" role="status">
            <p class="deck-chart__notice-title">아직 연결된 채널이 없습니다</p>
            <p class="deck-chart__notice-text">인스타그램 · 유튜브 · 페이스북 · X 중 하나만 연결해도 이 자리에 추이가 그려집니다.</p>
            <button class="deck-chart__notice-action" type="button" data-action="manage-social-accounts">SNS 계정 연결</button>
          </div>`;
    } else {
      const points = trends[0]?.points ?? [];
      const dates = points.map((point, index) => {
        const show = index === 0 || index === points.length - 1 || index === Math.floor((points.length - 1) / 2);
        return show ? `<span>${escapeHtml(formatDate(point.date))}</span>` : "";
      }).join("");
      // 채널 순서는 응답 순서를 그대로 따른다. 값 크기로 재정렬하지 않는다 —
      // 자리가 매번 바뀌면 같은 채널을 눈으로 좇을 수 없다.
      const legend = trends.map((trend) => `
            <li class="deck-chart__legend-item">
              <span class="deck-chart__legend-mark" data-platform="${trend.platform}" aria-hidden="true"></span>
              <span class="deck-chart__legend-name">${escapeHtml(PLATFORM_LABELS[trend.platform] ?? trend.platform)}</span>
              <span class="deck-chart__legend-value">${escapeHtml(numberFormatter.format(sumPlatform(trend, metric)))}</span>
            </li>`).join("");
      // 툴팁 줄은 채널 수만큼 미리 만들어 둔다. 열 때마다 만들면 render() 를 부르게 되고,
      // 그러면 마우스가 움직일 때마다 본문이 통째로 다시 그려진다 — 30절·41절과 같은 자리.
      const tipRows = trends.map((trend) => `
              <li class="deck-chart__tip-row">
                <span class="deck-chart__tip-mark" data-platform="${trend.platform}" aria-hidden="true"></span>
                <span class="deck-chart__tip-name">${escapeHtml(PLATFORM_LABELS[trend.platform] ?? trend.platform)}</span>
                <span class="deck-chart__tip-value" data-value>-</span>
              </li>`).join("");
      body = `
          <div class="deck-chart__plot" data-plot>
            <div class="deck-chart__canvas">${chartSvg(trends, metric)}</div>
            <div class="deck-chart__tip" data-tip hidden role="status">
              <p class="deck-chart__tip-date" data-date></p>
              <ul class="deck-chart__tip-list">${tipRows}
              </ul>
            </div>
            <div class="deck-chart__dates" aria-hidden="true">${dates}</div>
          </div>
          <ul class="deck-chart__legend">${legend}
          </ul>`;
    }
  }

  return `
      <section class="deck-chart" aria-labelledby="deck-chart-title">
        <div class="deck-chart__head">
          <div class="deck-chart__copy">
            <h2 class="deck-chart__title" id="deck-chart-title">날짜별 채널 추이</h2>
            <p class="deck-chart__hint">선 위에서 날짜별 값을 봅니다</p>
          </div>
          <div class="deck-chart__tabs" role="group" aria-label="그래프 지표">${tabs}
          </div>
        </div>${body}
      </section>`;
}

/* ── AI 도구 · TOP 3 ─────────────────────────────────────────── */


function topCardMarkup(post: DeployedPostMetric, rank: number): string {
  const marks = post.platforms.map((platform) => `
              <span class="deck-top__platform" data-platform="${platform}" title="${escapeHtml(PLATFORM_LABELS[platform])}">${escapeHtml(PLATFORM_MARKS[platform])}</span>`).join("");
  // 실측이라고 확인되지 않으면 칩을 붙인다. 서버가 "measured" 를 보내기 시작하면 저절로 빠진다.
  //
  // ⚠️ `=== "estimated"` 가 아니라 `!== "measured"` 다. 타입은 두 값뿐이지만
  //    (types.ts: "estimated" | "measured") 응답이 그 타입을 지키는지는 런타임이
  //    보장하지 않는다 — 필드가 없거나 셋 밖의 값이 오면 여기만 칩이 빠져
  //    **지어낸 값이 실측처럼 보인다.** 실측으로 확인되지 않으면 예시라고 말하는 편이 정직하다.
  //    성과 표(leaderboard.ts) · 상세 다이얼로그(post-dialog.ts)가 이미 그 규칙이다.
  // ⚠️ 타입이 두 값뿐이라 tsc 는 이 줄을 되돌려도 아무것도 잡지 못한다.
  const chip = post.metricsSource !== "measured"
    ? '<span class="deck-top__estimated">예시</span>'
    : "";
  return `
          <button class="deck-top__card" type="button" data-post-id="${escapeHtml(post.id)}">
            <span class="deck-top__card-head">
              <span class="deck-top__rank-group">
                <span class="deck-top__rank">${rank}<span class="deck-top__rank-unit">위</span></span>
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
  // ⚠️ 로딩에도 부제 자리를 남긴다. 비워 두면 800·520 에서 머리가 한 줄로 서다가
  //    값이 도착하며 두 줄이 되어 블록이 24 자란다 — 실측으로 잡았다. 46절 ⑤.
  const count = state.kind === "ready"
    ? `<span class="deck-top__count">${escapeHtml(numberFormatter.format(posts.length))}건 중 상위 3건</span>`
    : '<span class="deck-top__count" aria-hidden="true">&nbsp;</span>';

  let body: string;
  if (state.kind === "loading") {
    // ⚠️ 실제 카드의 칸(head · title · platforms · metrics)을 그대로 쓴다. 그래야 폭이
    //    바뀌어 카드가 세로에서 가로로 서도 자리표시자가 따라간다 — 막대만 세로로 쌓으면
    //    800 에서 실제(77)보다 훨씬 높아진다. 높이는 CSS 가 정한다(폭마다 달라서).
    body = `<div class="deck-top__row" aria-hidden="true">${TOP_SKELETON_WIDTHS.map((width) => `
          <div class="deck-top__card deck-top__card--loading">
            <span class="deck-top__card-head"><span class="deck-top__bar deck-top__bar--head" style="width: 72px"></span></span>
            <span class="deck-top__card-title"><span class="deck-top__bar deck-top__bar--title" style="width: ${width}px"></span></span>
            <span class="deck-top__platforms"><span class="deck-top__bar deck-top__bar--chips" style="width: 96px"></span></span>
            <span class="deck-top__metrics"><span class="deck-top__bar deck-top__bar--metrics" style="width: 120px"></span></span>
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
    // 앞서 보던 사진이 있으면 그것을 흐리게 남긴다. 누를 수는 없게 해 둔다 —
    // 곧 사라질 사진을 고르면 새 목록에 그 사진이 없어 선택만 남는다.
    if (state.photos?.length) {
      const pendingOrder = new Map(selected.map((photo, index) => [photo.id, index + 1]));
      return `<div class="deck-drawer__grid deck-drawer__grid--pending" aria-busy="true">${
        state.photos.map((photo) => thumbMarkup(photo, pendingOrder.get(photo.id) ?? 0)).join("")}
        </div>`;
    }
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
  if (state.kind === "ready" && state.photos.length === 0) {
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
  // 한 쪽뿐이면 넘길 곳이 없어 화살표를 아예 안 그린다.
  const pager = state.totalPages > 1 ? `
        <div class="deck-drawer__pager">
          <button class="deck-drawer__page-arrow" type="button" data-action="drawer-prev"
            aria-label="앞 쪽 사진"${state.page <= 1 ? " disabled" : ""}>←</button>
          <label class="deck-drawer__page-jump">
            <span class="deck-drawer__page-label">쪽</span>
            <input class="deck-drawer__page-input" type="text" inputmode="numeric"
              data-drawer-page value="${state.page}" aria-label="쪽 번호 (전체 ${state.totalPages}쪽)" />
          </label>
          <span class="deck-drawer__page-count">/ ${state.totalPages}</span>
          <button class="deck-drawer__page-arrow" type="button" data-action="drawer-next"
            aria-label="다음 쪽 사진"${state.page >= state.totalPages ? " disabled" : ""}>→</button>
        </div>` : "";
  return `<div class="deck-drawer__grid">${state.photos.map((photo) => thumbMarkup(photo, order.get(photo.id) ?? 0)).join("")}
        </div>${pager}`;
}

function drawerMarkup(state: DrawerState, selected: Photo[], region: string, keyword: string): string {
  const chips = DRAWER_REGIONS.map((item) => `
            <button class="deck-drawer__chip" type="button" data-region="${escapeHtml(item.label)}" data-active="${item.label === region}" aria-pressed="${item.label === region}">${escapeHtml(item.label)}</button>`).join("");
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

/* ── 조립 ────────────────────────────────────────────────────── */

export function mountDeck(root: HTMLElement): void {
  let periodDays: number = PERIOD_OPTIONS[1];
  let metric: LeaderboardMetric = "views";
  let state: DeckState = { kind: "loading" };
  /**
   * 「그대로 보기」로 닫았을 때의 **늦은 채널 집합**.
   *
   * 같은 집합이면 다시 안 띄우고, **집합이 달라지면 다시 띄운다** — X 만 늦다가
   * X·페이스북이 늦어지면 새 사실이므로 알려야 하고, X 만 늦은 채로 이어지면
   * 이미 알린 것이다. `load()` 마다 푸는 방식은 화면을 오갈 때마다 떠서(36절) 성가시고,
   * 영영 안 푸는 방식은 다른 채널이 늦어져도 안 알린다.
   *
   * ⚠️ **정렬해서 이어 붙인다.** 응답 순서가 바뀌어도 같은 집합은 같게 봐야 한다.
   *
   * ⚠️ **클로저에 둔다 — localStorage 가 아니다.** 새로고침은 「처음부터 다시 보겠다」는
   * 뜻이고, 저장하면 기기·브라우저마다 달라져 어디서는 뜨고 어디서는 안 뜬다.
   * 이 값은 한 번의 방문 안에서의 「알겠다」이지 영구 설정이 아니다 —
   * 영구로 만들려면 문구가 「다시 보지 않기」여야 하는데 시안은 「그대로 보기」다.
   */
  let staleDismissedKey: string | null = null;
  const staleKey = (data: LeaderboardData): string =>
    staleAccounts(data).map((account) => account.platform).sort().join("·");
  let pending: AbortController | undefined;
  /** TOP 카드 상세. 목록을 부르는 pending 과 따로 둔다 — 서로 끊으면 안 된다. */
  let detailPending: AbortController | undefined;

  // 서랍 — 열림 여부·데이터·필터·선택을 deck 안에 들고 있는다.
  // 서랍을 닫아도 선택은 남는다. 실수로 닫았을 때 다시 고르는 수고를 없앤다.
  let drawerOpen = false;
  let drawer: DrawerState = { kind: "loading" };
  let drawerRegion = ALL_REGIONS;
  let drawerKeyword = "";
  let selected: Photo[] = [];
  let drawerPending: AbortController | undefined;

  let shown: {
    state: DeckState; periodDays: number; metric: LeaderboardMetric;
    staleDismissedKey: string | null; drawerOpen: boolean;
    drawer: DrawerState; selected: Photo[]; drawerRegion: string; drawerKeyword: string;
  } = {
    state: { kind: "loading" }, periodDays: -1, metric: "views",
    staleDismissedKey: " ", drawerOpen: !drawerOpen,
    drawer: { kind: "loading" }, selected: [], drawerRegion: " ", drawerKeyword: " ",
  };

  /**
   * 고른 것만 달라졌을 때 격자를 그대로 두고 표시만 고친다.
   *
   * ⚠️ 다시 그리면 <img> 가 전부 새 요소가 된다. loading="lazy" 라 새로 붙은 그림은
   *    비어 있는 상태로 시작해 한 번 번쩍인다 — 사진을 고를 때마다 서랍이 깜빡이던 원인이다.
   */
  const applySelection = (panel: HTMLElement): void => {
    const order = new Map(selected.map((photo, index) => [photo.id, index + 1]));
    for (const thumb of panel.querySelectorAll<HTMLElement>(".deck-drawer__thumb[data-photo-id]")) {
      const rank = order.get(thumb.dataset.photoId ?? "") ?? 0;
      const on = rank > 0;
      thumb.dataset.selected = String(on);
      thumb.setAttribute("aria-pressed", String(on));
      thumb.querySelector(".deck-drawer__veil")?.remove();
      thumb.querySelector(".deck-drawer__order")?.remove();
      if (!on) continue;
      const name = thumb.querySelector(".deck-drawer__name");
      const veil = document.createElement("span");
      veil.className = "deck-drawer__veil";
      veil.setAttribute("aria-hidden", "true");
      const badge = document.createElement("span");
      badge.className = "deck-drawer__order";
      badge.setAttribute("aria-hidden", "true");
      badge.textContent = String(rank);
      thumb.insertBefore(veil, name);
      thumb.insertBefore(badge, name);
    }

    // 고른 장수를 말하는 자리 셋도 함께 고친다. 격자만 고치면 숫자가 옛것으로 남는다.
    const count = selected.length;
    const eyebrow = panel.querySelector(".deck-drawer__eyebrow");
    if (eyebrow) eyebrow.textContent = `DRAWER · 사진첩${count > 0 ? ` · 선택 ${count}장 / 최대 ${MAX_SELECTED}장` : ""}`;
    const submit = panel.querySelector<HTMLButtonElement>(".deck-drawer__submit");
    if (submit) {
      submit.disabled = count === 0;
      submit.textContent = count === 0 ? "사진을 먼저 고르세요" : `${count}장으로 홍보물 만들기`;
    }
    const hint = panel.querySelector(".deck-drawer__hint");
    if (hint) {
      hint.textContent = count === 0
        ? `한 번에 ${MAX_SELECTED}장까지 담을 수 있습니다.`
        : `다시 누르면 담기가 풀립니다. 최대 ${MAX_SELECTED}장.`;
    }
  };

  const render = (): void => {
    // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. 계기(폭 800 경계 ·
    //    auth-changed · model-changed)마다 막지 않고 여기서 한 번 막는다 —
    //    원인은 「다시 그리면 사라진다」이므로 다시 그리는 자리가 맞고, 계기가
    //    하나 더 늘어도 저절로 덮인다. 열린 것이 없으면 아무 일도 없다.
    // ⚠️ 본문을 갈아 끼울 때만 닫는다. 서랍만 바뀌는 render 에서도 닫으면,
    //    사진을 고를 때마다 열어 둔 상세가 함께 닫힌다.
    if (shown.state !== state || shown.periodDays !== periodDays || shown.metric !== metric
      || shown.staleDismissedKey !== staleDismissedKey) {
      closePostDialog(root);
    }

    // 서랍을 다시 그리면 입력칸도 새 요소가 된다. 엔터를 누른 칸에 커서를 되돌려 놓는다 —
    // 검색칸과 쪽 번호칸이 같은 처지라 어느 쪽이든 살린다.
    // 서랍을 닫는 render 는 그 칸이 사라지므로 next 가 없어 저절로 건너뛴다.
    const live = document.activeElement;
    const keptField = live instanceof HTMLInputElement
      && (live.matches("[data-drawer-search]") ? "[data-drawer-search]"
        : live.matches("[data-drawer-page]") ? "[data-drawer-page]" : "");
    const caret = keptField ? (live as HTMLInputElement).selectionStart : null;

    /**
     * ⚠️ 바뀐 쪽만 다시 그린다.
     *
     * 예전에는 무엇이 바뀌든 본문과 서랍을 **둘 다** 새로 그렸다. 그래서 사진 한 장을
     * 고르거나 지역을 누를 때마다 총 조회수·총 좋아요 카드와 차트까지 새 요소가 되어
     * 화면 전체가 깜빡였다. selected 는 서랍만 쓰는 값이라 본문은 건드릴 이유가 없다.
     */
    /**
     * ⚠️ drawerOpen 은 넣지 않는다. 서랍을 여닫아도 본문 마크업은 같다 —
     *    본문 padding 과 요약 글자 크기는 `.deck:has(.deck__drawer:not([hidden]))` 가 맡고,
     *    단추의 aria-expanded 는 applyDrawer 가 직접 고친다.
     *    넣어 두면 서랍을 열 때마다 본문이 통째로 새로 그려져 요약 카드가 깜빡인다.
     */
    const bodyDirty = shown.state !== state
      || shown.periodDays !== periodDays
      || shown.metric !== metric
      || shown.staleDismissedKey !== staleDismissedKey;
    const drawerDirty = shown.drawer !== drawer
      || shown.selected !== selected
      || shown.drawerRegion !== drawerRegion
      || shown.drawerKeyword !== drawerKeyword;
    /** 고른 것만 달라졌으면 격자를 새로 만들지 않는다 — 새 <img> 는 다시 그려져 깜빡인다. */
    const onlySelectionChanged = drawerDirty
      && shown.drawer === drawer
      && shown.drawerRegion === drawerRegion
      && shown.drawerKeyword === drawerKeyword;
    const bodyHtml = `${headMarkup(periodDays, state, drawerOpen)}${
      state.kind === "ready" && staleKey(state.data) !== staleDismissedKey ? staleMarkup(state.data) : ""}${summaryMarkup(state, metric)}${chartMarkup(state, metric)}${topMarkup(state)}`;
    const drawerHtml = drawerMarkup(drawer, selected, drawerRegion, drawerKeyword);

    /**
     * ⚠️ 서랍 요소는 살려 두고 **안쪽만** 갈아 끼운다.
     *
     * root.innerHTML 로 통째로 다시 그리면 서랍이 매번 **새 요소**가 된다. 새 요소는
     * 브라우저가 「막 나타난 것」으로 보아 @starting-style 을 다시 태우므로,
     * 이미 열려 있던 서랍이 옆에서 또 미끄러져 들어온다 — 지역 칩을 한 번 누르면
     * loadPhotos 가 render 를 두 번(불러오는 중 · 다 받음) 부르니 **두 번 열린다**.
     * 요소가 살아 있으면 @starting-style 은 진짜로 열 때(hidden 이 풀릴 때)만 돈다.
     *
     * applyDrawer 의 주석이 예고한 「요소가 살아남아야 한다」가 여기다.
     */
    const body = root.querySelector<HTMLElement>(".deck__body");
    const panel = root.querySelector<HTMLElement>(".deck__drawer");
    if (body && panel) {
      if (bodyDirty) body.innerHTML = bodyHtml;
      if (onlySelectionChanged) applySelection(panel);
      else if (drawerDirty) panel.innerHTML = drawerHtml;
      panel.hidden = !drawerOpen;
      // 통째로 다시 그린 뒤 표시가 날아가는 것을 막는다. 여닫는 일은 applyDrawer 가 맡는다.
      markDrawer(root, drawerOpen);
    } else {
      root.innerHTML = `
      <div class="deck" data-drawer="${drawerOpen ? "open" : "closed"}">
        <div class="deck__body">${bodyHtml}
        </div>
        <aside class="deck__drawer"${drawerOpen ? "" : " hidden"} aria-label="사진첩">${drawerHtml}
        </aside>
      </div>`;
    }

    shown = { state, periodDays, metric, staleDismissedKey, drawerOpen, drawer, selected, drawerRegion, drawerKeyword };

    if (!keptField) return;
    const next = root.querySelector<HTMLInputElement>(keptField);
    if (!next) return;
    next.focus();
    if (caret !== null) next.setSelectionRange(caret, caret);
  };

  /**
   * 서랍만 여닫는다 — render() 를 부르지 않는다.
   *
   * ⚠️ render() 는 root.innerHTML 을 갈아 끼워 서랍을 **새 요소**로 만든다.
   *    그러면 전환할 「이전 상태」가 없어 transition 이 안 먹는다(실측으로 확인했다 —
   *    #deck-root 만 살아남고 서랍·본문·카드가 전부 새 요소였다).
   *    2단계에서 전환을 넣으려면 요소가 살아남아야 해서 먼저 구조를 바꾼다.
   *
   * ⚠️ 본문 padding 과 요약 값 글자 크기는 CSS 가 따라온다 —
   *    `.deck:has(.deck__drawer:not([hidden]))` 가 이미 그 일을 한다(styles.css:3627).
   *    세 폭에서 hidden 만 토글해 재 보니 render() 를 거친 값과 소수점까지 같았다.
   *
   * ⚠️ 다만 aria-expanded 는 headMarkup 이 그리는 값이라 CSS 가 못 따라온다.
   *    hidden 과 한 쌍으로 여기서 함께 바꾼다. 빠뜨리면 낭독기에만 상태가 어긋난다.
   *
   * ⚠️ 레일 드로어와 같은 성격이다 — rail.ts 도 <html data-rail-open> 만 토글하고
   *    다시 그리지 않는다(styles.css:4730).
   */
  const applyDrawer = (): void => {
    const panel = root.querySelector<HTMLElement>(".deck__drawer");
    if (panel) panel.hidden = !drawerOpen;
    root.querySelector(".deck-head__drawer-open")?.setAttribute("aria-expanded", String(drawerOpen));
    // ⚠️⚠️ **여기가 진짜 토글 지점이다.** 서랍을 여닫을 때 `render()` 는 안 돈다 —
    //    본문 마크업이 같아서 일부러 그렇게 해 뒀다(위 render 주석). 그래서 표시도 여기서 붙인다.
    //    ⚠️ render 쪽에만 붙였다가 「닫아도 본문이 열린 모양 그대로」인 결함을 만들었다(101절).
    markDrawer(root, drawerOpen);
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

  const loadPhotos = async (page = 1): Promise<void> => {
    drawerPending?.abort();
    const controller = new AbortController();
    drawerPending = controller;
    // 보고 있던 사진을 넘겨 준다 — 지역을 바꾸는 동안 화면이 비지 않는다.
    drawer = { kind: "loading", photos: drawer.kind === "ready" ? drawer.photos : undefined };
    render();
    try {
      // 칩에 보이는 이름과 검색에 보낼 이름이 다른 곳이 있다 — 「충북」은 「충청북도」라야 잡힌다.
      const regionQuery = drawerRegionQuery(drawerRegion);
      const loaded = await fetchPhotos(Math.max(1, page), {
        ...(regionQuery ? { region: regionQuery } : {}),
        ...(drawerKeyword ? { keyword: drawerKeyword } : {}),
        limit: DRAWER_PAGE_SIZE,
      }, controller.signal);
      if (controller.signal.aborted) return;
      drawer = { kind: "ready", photos: loaded.photos, page: loaded.page, totalPages: loaded.totalPages };
    } catch (error) {
      if (controller.signal.aborted) return;
      drawer = { kind: "error", message: error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다." };
    }
    render();
  };

  /**
   * 관광공사 목록에 있지만 원본이 사라진 사진을 서랍에서 뺀다.
   *
   * 지역에 따라 아주 많다 — 전라를 고르면 첫 열두 장 중 아홉 장이 그렇다. 안 빼면 깨진 그림이
   * 그대로 늘어서고, 더 나쁜 것은 그것을 담아 홍보물까지 들고 갈 수 있다는 점이다.
   * 사진첩 본 화면(gallery.ts)이 같은 일을 하고 있었는데 이 서랍에만 없었다.
   */
  const checkedPhotoIds = new Set<string>();

  const dropMissingPhoto = (photoId: string): void => {
    if (drawer.kind !== "ready") return;
    const remaining = drawer.photos.filter((item) => item.id !== photoId);
    if (remaining.length === drawer.photos.length) return;
    drawer = { kind: "ready", photos: remaining, page: drawer.page, totalPages: drawer.totalPages };
    // 담아 둔 것이면 함께 뺀다. 안 빼면 화면에서 사라진 사진이 홍보물로 넘어간다.
    selected = selected.filter((item) => item.id !== photoId);
    render();
  };

  /**
   * 브라우저의 image error 에는 HTTP 상태가 없어 서버에 원본 상태만 물어본다.
   * 404 면 목록에서 빼고, 그 밖의 실패(일시적인 것일 수 있다)는 그대로 둔다.
   * ⚠️ error 는 버블링하지 않아 캡처 단계에서 받는다. render() 가 요소를 갈아 끼워도
   * root 에 걸어 두면 계속 듣는다.
   */
  root.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.classList.contains("deck-drawer__image")) return;
    const photoId = image.closest<HTMLElement>(".deck-drawer__thumb")?.dataset.photoId;
    const imageUrl = image.currentSrc || image.src;
    if (!photoId || !imageUrl || checkedPhotoIds.has(photoId)) return;
    checkedPhotoIds.add(photoId);

    void fetchTourismPhotoStatus(imageUrl)
      .then((result) => {
        if (result.status === "missing" && result.statusCode === 404) dropMissingPhoto(photoId);
      })
      .catch(() => undefined)
      .finally(() => checkedPhotoIds.delete(photoId));
  }, true);

  /** 다시 누르면 풀린다. 순번은 담은 차례라 중간을 빼면 뒤가 앞으로 당겨진다. */
  const toggleSelected = (photoId: string): void => {
    if (drawer.kind !== "ready") return;
    const photo = drawer.photos.find((item) => item.id === photoId);
    if (!photo) return;
    const at = selected.findIndex((item) => item.id === photoId);
    if (at >= 0) selected = selected.filter((item) => item.id !== photoId);
    else if (selected.length < MAX_SELECTED) selected = [...selected, photo];
    else {
      // 가득 찼다. 잠자코 안 담으면 누른 사람은 클릭이 안 먹은 줄 안다.
      // 사진첩(gallery.ts)이 같은 자리에서 같은 문구로 알린다. 두 경로가 다른 말을 하면 안 된다.
      window.dispatchEvent(new CustomEvent("promhub:notice", {
        detail: { message: `사진은 한 번에 ${MAX_SELECTED}장까지 담을 수 있습니다.` },
      }));
      return;
    }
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
    if (screen !== "deck") {
      // ⚠️ 서랍을 닫는다. 안 닫으면 열어 둔 채 딴 화면에 갔다 돌아왔을 때
      //    누르지도 않았는데 사진첩이 펼쳐진 채로 맞이한다 — 「왜 저절로 뜨지」가 된다.
      if (drawerOpen) {
        drawerOpen = false;
        applyDrawer();
      }
      return;
    }
    queueMicrotask(loadIfOnDeck);
  });

  // 로그인·로그아웃으로 계정 카드와 성과 데이터가 함께 달라진다.
  // ⚠️ deck 에 있을 때만이다. 로그아웃은 홈으로 물러나므로 조건 없이 부르면
  // deck 에 있지도 않은데 두 번째 401 이 난다.
  window.addEventListener("promhub:auth-changed", () => {
    // ⚠️ 서랍 필터를 지운다. 앞 사람이 고른 지자체·검색어가 남으면 뒷사람이
    //    자기 지역인 줄 알고 남의 지역 사진을 담는다 — 사진첩과 같은 이유다.
    drawerRegion = ALL_REGIONS;
    drawerKeyword = "";
    selected = [];
    queueMicrotask(loadIfOnDeck);
  });

  /**
   * 폭이 800 경계를 넘을 때만 다시 그린다 — 차트의 y축 여백이 SVG 좌표계 값이라
   * 미디어 쿼리가 못 건드리기 때문이다(chartSvg 의 NARROW).
   *
   * ⚠️ resize 가 아니라 matchMedia 의 change 를 쓴다. resize 는 드래그 중 초당 수십 번
   *    오지만 이것은 경계를 넘을 때 한 번만 온다 — 30절·41절의 「자주 오는 것에
   *    render() 를 물리지 않는다」와 같은 판단이다.
   */
  NARROW.addEventListener("change", () => {
    if (document.documentElement.dataset.screen === "deck") render();
  });

  /* ── 차트 커서 · 툴팁 ────────────────────────────────────────
   * ⚠️ 여기서는 render() 를 부르지 않는다. 마우스가 움직일 때마다 본문 innerHTML 을
   *    갈아 끼우면 초당 수십 번 DOM 이 새로 만들어진다 — 30절·41절과 같은 자리다.
   *    미리 그려 둔 요소의 좌표와 글자만 손댄다.
   */
  const cursorParts = (): { svg: SVGSVGElement; group: SVGGElement; tip: HTMLElement; plot: HTMLElement } | undefined => {
    const plot = root.querySelector<HTMLElement>("[data-plot]");
    const svg = plot?.querySelector<SVGSVGElement>(".deck-chart__svg");
    const group = svg?.querySelector<SVGGElement>("[data-cursor]");
    const tip = plot?.querySelector<HTMLElement>("[data-tip]");
    return plot && svg && group && tip ? { plot, svg, group, tip } : undefined;
  };

  const hideCursor = (): void => {
    const parts = cursorParts();
    if (!parts) return;
    parts.group.removeAttribute("data-open");
    parts.tip.hidden = true;
  };

  const moveCursor = (clientX: number): void => {
    const parts = cursorParts();
    if (!parts || state.kind !== "ready") return;
    const trends = connectedTrends(state.data);
    const lines = [...parts.svg.querySelectorAll<SVGPolylineElement>(".deck-chart__line")];
    const first = lines[0];
    const ctm = parts.svg.getScreenCTM();
    if (!first || !ctm || first.points.numberOfItems === 0) return;

    // ⚠️ 화면 좌표 → SVG 좌표는 getScreenCTM 으로 뒤집는다. 좁은 폭에서 viewBox 가
    //    letterbox 되어도 행렬이 그것까지 흡수한다 — 폭을 직접 나누면 어긋난다.
    const probe = parts.svg.createSVGPoint();
    probe.x = clientX;
    probe.y = 0;
    const userX = probe.matrixTransform(ctm.inverse()).x;

    let index = 0;
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < first.points.numberOfItems; i += 1) {
      const gap = Math.abs(first.points.getItem(i).x - userX);
      if (gap < best) { best = gap; index = i; }
    }
    const anchorX = first.points.getItem(index).x;

    parts.group.querySelector("line")?.setAttribute("x1", String(anchorX));
    parts.group.querySelector("line")?.setAttribute("x2", String(anchorX));
    lines.forEach((line, order) => {
      const dot = parts.group.querySelectorAll<SVGCircleElement>("circle")[order];
      const point = line.points.getItem(Math.min(index, line.points.numberOfItems - 1));
      if (!dot || !point) return;
      dot.setAttribute("cx", String(anchorX));
      dot.setAttribute("cy", String(point.y));
    });
    parts.group.setAttribute("data-open", "true");

    // 툴팁 글자. 채널 순서는 범례와 같게 고정이다 — 값 크기로 재정렬하지 않는다.
    const date = trends[0]?.points[index]?.date;
    const dateNode = parts.tip.querySelector<HTMLElement>("[data-date]");
    if (dateNode && date) dateNode.textContent = formatDate(date);
    trends.forEach((trend, order) => {
      const value = parts.tip.querySelectorAll<HTMLElement>("[data-value]")[order];
      const point = trend.points[Math.min(index, trend.points.length - 1)];
      if (value && point) value.textContent = numberFormatter.format(point[metric]);
    });

    // 자리 — 기준선 x 에 가운데를 맞추되 플롯 밖으로 나가지 않게 물린다.
    const plotRect = parts.plot.getBoundingClientRect();
    const anchor = parts.svg.createSVGPoint();
    anchor.x = anchorX;
    anchor.y = 0;
    const screenX = anchor.matrixTransform(ctm).x - plotRect.left;
    parts.tip.hidden = false;
    const half = parts.tip.getBoundingClientRect().width / 2;
    const clamped = Math.min(Math.max(screenX, half), Math.max(half, plotRect.width - half));
    parts.tip.style.left = `${clamped}px`;
  };

  const onPointer = (event: PointerEvent): void => {
    const plot = (event.target instanceof Element ? event.target : undefined)?.closest("[data-plot]");
    if (!plot) return;
    // 터치는 움직임이 아니라 탭으로 연다 — 손가락은 「올려 두기」가 없다.
    if (event.type === "pointermove" && event.pointerType === "touch") return;
    moveCursor(event.clientX);
  };
  root.addEventListener("pointermove", onPointer);
  root.addEventListener("pointerdown", onPointer);
  // 플롯을 벗어나면 사라진다.
  // ⚠️ 터치는 여기서 닫으면 안 된다. 손을 떼는 순간 브라우저가 pointerleave 를 쏘므로
  //    탭으로 연 툴팁이 그 자리에서 다시 닫힌다 — 실측으로 잡았다. 터치는 아래
  //    「플롯 밖 탭」으로만 닫는다.
  root.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    // ⚠️ 플롯 자신을 벗어날 때만이다. closest 로 훑으면 플롯 안 자손의 leave 까지 잡는데,
    //    커서 점(circle)이 커서를 따라다녀서 점 위를 지날 때마다 leave 가 나 툴팁이
    //    제 손으로 닫힌다 — 실측으로 잡았다(로그에 leave circle · leave g). 46절 ④.
    //    pointerleave 는 버블링하지 않으므로 캡처로 받되 대상을 좁힌다.
    if ((event.target instanceof Element ? event.target : undefined)?.matches("[data-plot]")) hideCursor();
  }, true);
  document.addEventListener("pointerdown", (event) => {
    const inside = (event.target instanceof Element ? event.target : undefined)?.closest("[data-plot]");
    if (!inside) hideCursor();
  });

  // 배포 글 상세 다이얼로그의 닫는 길 셋(ESC · 배경 · ✕). openPostDialog 에 넘기는 root 와
  // 반드시 같아야 한다 — 다이얼로그를 붙일 곳이자 배선을 걸 곳이라, 어긋나면 조용히 안 닫힌다.
  bindPostDialog(root);

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest('[data-action="reload"]')) {
      void load();
      return;
    }

    if (target.closest('[data-action="stale-dismiss"]')) {
      if (state.kind === "ready") staleDismissedKey = staleKey(state.data);
      render();
      return;
    }

    // 같은 버튼으로 열고 닫는다. ⚠️ 버튼이 자기 상태를 따로 세지 않고 drawerOpen 을
    // 뒤집는다 — ✕ · ESC · 스튜디오로 넘기기가 같은 변수를 내리므로, 따로 세면
    // 그때마다 어긋나 「✕ 로 닫았는데 버튼은 아직 열림으로 안다」가 된다.
    //
    // ⚠️ 토글이 실제로 쓸모 있는 폭은 1440 뿐이다. 800·520 에서는 서랍이 fixed 로
    //    덮어 이 버튼을 가린다(실측: 800 은 서랍 424~785 가 버튼 685~753 을,
    //    520 은 전폭이 통째로). 그 폭에서는 ✕ 와 ESC 가 닫는 길이다.
    if (target.closest('[data-action="drawer-open"]')) {
      drawerOpen = !drawerOpen;
      applyDrawer();
      // 처음 열 때만 불러온다. 다시 열면 앞서 본 목록과 선택이 그대로 남는다.
      // ⚠️ drawerOpen 을 함께 본다. 안 그러면 닫는 클릭에서도 사진을 불러온다.
      if (drawerOpen && drawer.kind === "loading") void loadPhotos();
      return;
    }
    if (target.closest('[data-action="drawer-close"]')) {
      drawerOpen = false;
      applyDrawer();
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

    const pageArrow = target.closest<HTMLElement>('[data-action="drawer-prev"], [data-action="drawer-next"]');
    if (pageArrow) {
      const step = pageArrow.dataset.action === "drawer-next" ? 1 : -1;
      if (drawer.kind === "ready") void loadPhotos(drawer.page + step);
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

    // 탭과 요약 카드가 같은 metric 하나를 바꾼다 — 두 벌의 컨트롤, 한 상태.
    const picker = target.closest<HTMLElement>(".deck-chart__tab[data-metric], .deck-summary__card[data-metric]");
    if (picker) {
      // 지표만 바꾸는 것이라 다시 불러오지 않는다 — 세 지표가 한 응답에 다 들어 있다.
      metric = (picker.dataset.metric ?? "views") as LeaderboardMetric;
      // ⚠️ render() 가 방금 누른 버튼을 DOM 에서 갈아 끼워 포커스가 <body> 로 날아간다.
      //    키보드로 지표를 고른 사람이 자리를 잃는다 — 30절 (2) 와 같은 자리다.
      //    누른 것이 무엇이었는지 적어 두고 다시 그린 뒤 같은 자리를 찾아 되돌린다.
      const restore = picker.classList.contains("deck-summary__card")
        ? `.deck-summary__card[data-metric="${metric}"]`
        : `.deck-chart__tab[data-metric="${metric}"]`;
      const hadFocus = document.activeElement === picker;
      hideCursor();
      render();
      if (hadFocus) root.querySelector<HTMLElement>(restore)?.focus();
      return;
    }

    // AI 카드는 스튜디오로 보낸다. ⚠️ 픽커는 800 에서 top 1681 · 520 에서 2021 이라
    // 첫 화면에 없다 — 어느 자리로 갈지 함께 실어 스튜디오가 스크롤하게 한다. 52절.
    // 51절에서 「눌러도 아무 일이 없는 자리」로 확인된 곳이다. 성과 화면과 같은
    // 다이얼로그를 이 자리에서 띄운다 — 화면을 옮기지 않는다. 성과로 보내는 일은
    // 「표 전체 보기」가 이미 맡고 있어, 여기서 또 보내면 두 단추가 같은 일을 한다.
    // ⚠️ 클래스로 좁힌다. closest("[data-post-id]") 로 쓰면 <html> 까지 올라간다 — 30절.
    const card = target.closest<HTMLButtonElement>("button.deck-top__card");
    const post = state.kind === "ready"
      ? state.data.posts.find((item) => item.id === card?.dataset.postId)
      : undefined;
    if (card && post) {
      // 목록 응답에는 본문·이미지가 없다. 상세를 따로 받는다.
      // ⚠️ 성과 화면은 받아 온 상세를 data 에 다시 넣지만(leaderboard.ts) 여기서는 안 한다 —
      //    TOP 카드는 제목과 숫자만 그려서, 본문을 캐시해도 화면이 달라지지 않는다.
      detailPending?.abort();
      const controller = new AbortController();
      detailPending = controller;
      card.disabled = true;
      void fetchLeaderboardPost(post.id, controller.signal)
        .then((detail) => { openPostDialog(root, detail); })
        .catch((error: unknown) => {
          // ⚠️ 연타로 앞 요청을 끊은 것은 실패가 아니다. 여기서 열면 방금 뜬
          //    다이얼로그를 덮어쓰며 「불러오지 못했습니다」로 바꾼다.
          if (error instanceof DOMException && error.name === "AbortError") return;
          openPostDialog(root, {
            ...post,
            content: post.content?.trim() || "본문을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
          });
        })
        .finally(() => {
          // render() 가 방금 누른 버튼을 DOM 에서 갈아 끼웠을 수 있다.
          if (card.isConnected) card.disabled = false;
        });
      return;
    }

    const manageSocialAccounts = target.closest<HTMLButtonElement>('button[data-action="manage-social-accounts"]');
    if (manageSocialAccounts) {
      window.dispatchEvent(new CustomEvent("promhub:manage-social-accounts", {
        detail: state.kind === "ready" ? { accounts: state.data.accounts } : {},
        cancelable: true,
      }));
      return;
    }

    // ⚠️ 요소 종류로 먼저 좁힌다. main.ts 가 <html> 에도 data-screen 을 박으므로
    // (showScreen), 속성만으로 훑으면 closest 가 거기까지 올라가 deck 안 아무 클릭이나
    // 자기 화면 이동을 부른다 — 포커스를 뺏기고 화면이 맨 위로 튄다.
    // 레일은 이제 rail.ts 몫이라, 여기 남은 이동 단추는 deck 본문 안의 것뿐이다 —
    // AI 카드 3종 · 첫 홍보물 만들기 · 표 전체 보기.
    const link = target.closest<HTMLElement>("button[data-screen]");
    const screen = link?.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });

  // 좁은 폭에서 서랍은 화면을 통째로 덮는다. 레일 열림/닫힘은 이제 rail.ts가 맡는다.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (document.documentElement.dataset.screen !== "deck") return;
    if (!drawerOpen) return;
    drawerOpen = false;
    applyDrawer();
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !target.matches("[data-period]")) return;
    periodDays = Number(target.value);
    void load();
  });

  // 검색은 엔터로만 건다. 글자마다 부르면 사진을 받아 오는 요청이 줄줄이 쌓인다.
  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.matches("[data-drawer-search]")) {
      if (event.key !== "Enter") return;
      event.preventDefault();
      drawerKeyword = target.value.trim();
      void loadPhotos();
      return;
    }

    // 쪽 번호도 엔터로만 간다. 치는 도중의 「4」로 4쪽을 부르면 40쪽을 치다 말고 끌려간다.
    if (target.matches("[data-drawer-page]")) {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (drawer.kind !== "ready") return;
      const asked = Number(target.value.replace(/[^0-9]/g, ""));
      // ⚠️ 범위 밖이면 끝 쪽으로 당긴다. 없는 쪽을 부르면 빈 화면이 돌아온다.
      const wanted = Math.min(Math.max(1, asked || 1), drawer.totalPages);
      if (wanted === drawer.page) {
        // 갈 곳이 같으면 다시 부르지 않는다. 대신 칸을 지금 쪽으로 되돌려 놓는다 —
        // 「999」를 치고 엔터를 눌렀는데 칸에 999 가 남으면 그 쪽에 있는 줄로 읽는다.
        target.value = String(drawer.page);
        return;
      }
      void loadPhotos(wanted);
    }
  });
}
