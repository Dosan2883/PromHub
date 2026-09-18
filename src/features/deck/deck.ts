import { getCurrentUser } from "../auth/auth-state";
import { fetchPhotos, fetchTourismPhotoStatus } from "../gallery/gallery-api";
import { GALLERY_REGIONS } from "../gallery/region-data";
import type { Photo } from "../gallery/types";
import { fetchLeaderboard, fetchLeaderboardPost } from "../leaderboard/leaderboard-api";
import { bindPostDialog, closePostDialog, openPostDialog } from "../leaderboard/post-dialog";
import { platformLogoMarkup } from "../leaderboard/platform-icons";
// 저장·무효화는 공용 모듈이 맡는다 — 스튜디오와 같은 규칙을 써야 두 벌이 안 된다.
import {
  PERIOD_OPTIONS,
  PLATFORM_LABELS,
  POST_SORT_OPTIONS,
  changeText,
  formatDate,
  numberFormatter,
  sortPosts,
  sumPlatform,
  summaryMetricValue,
  syncedAtText,
  syncedRelative,
  topPosts,
  trendChange,
} from "../leaderboard/leaderboard-metrics";
import type { PostSortKey } from "../leaderboard/leaderboard-metrics";
import type { DeployedPostMetric, LeaderboardData, SocialAccount, SocialPlatform, SocialTrend } from "../leaderboard/types";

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

/**
 * ⚠️ **AI 도구 카드 3종을 걷었다.** 「문구·카드뉴스·숏폼 만들기」는 상단바의
 * 「홍보물 만들기」와 **같은 곳으로 가는 같은 길**이었다. 작업 홈은 성과를 보는 자리이지
 * 도구를 고르는 자리가 아니다 — AI_TOOLS·toolsMarkup 과 .deck-tool* 을 함께 지웠다.
 */

/** 로딩 카드 안 막대 폭. 카드마다 달라야 같은 그림 세 장으로 안 보인다. */
const TOP_SKELETON_WIDTHS = [200, 160, 180];

/** 로딩 카드 안 막대 폭 — 성과 요약 카드용. */
const SKELETON_VALUE_WIDTHS = [160, 120];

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

/**
 * ⚠️ 채널 로고는 leaderboard/platform-icons.ts 한 곳에서 가져온다 — 성과 화면의
 *    배포한 글 표도 같은 로고를 쓴다. 상표는 화면마다 달라 보이면 결함으로 읽혀서
 *    "표현은 분리"(결정문 25절) 규칙의 예외로 여기 두지 않고 공유한다.
 */
function channelMarkMarkup(platform: SocialPlatform): string {
  return platformLogoMarkup(platform, 20, "deck-summary-channel__logo");
}

/**
 * 채널별 조회수 막대. 최댓값 기준 비율이다 — 시안 「막대(최대값 기준 비율)」 그대로다.
 * 채널이 하나뿐이면 그 채널이 곧 최댓값이라 막대가 항상 꽉 찬다. 이상하지 않다 —
 * "다른 채널과 비교"가 아니라 "이 화면에 보이는 채널 중 상대적 크기"를 보이는 자리다.
 *
 * ⚠️ 연결 여부와 무관하게 계정 4개를 전부 보여준다(accounts 는 PLATFORMS 만큼
 *    항상 4개다 — leaderboard-routes.ts). 연결 안 된 채널을 줄에서 통째로 빼면
 *    "이 채널이 있다는 것"조차 안 보이고, 지어낸 조회수를 넣으면 실측처럼 읽힌다 —
 *    그래서 연결 안 된 채널은 자리는 지키되 값 대신 "연동이 필요합니다"를 보인다.
 */
function channelBarsMarkup(accounts: SocialAccount[], trends: SocialTrend[]): string {
  if (accounts.length === 0) return "";
  const trendByPlatform = new Map(trends.map((trend) => [trend.platform, trend]));
  const totals = accounts.map((account) => {
    const trend = trendByPlatform.get(account.platform);
    return account.connected && trend ? sumPlatform(trend, "views") : 0;
  });
  const max = Math.max(1, ...totals);
  const items = accounts.map((account, index) => {
    const trend = trendByPlatform.get(account.platform);
    const connected = account.connected && Boolean(trend);
    const total = totals[index]!;
    const width = connected ? Math.round((total / max) * 100) : 0;
    const change = connected ? trendChange([trend!], "views") : 0;
    const valueMarkup = connected
      ? `
          <span class="deck-summary-channel__value">${escapeHtml(numberFormatter.format(total))}</span>
          <span class="deck-summary-channel__change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${escapeHtml(changeText(change))}</span>`
      : `<span class="deck-summary-channel__note">연동이 필요합니다</span>`;
    return `
        <div class="deck-summary-channel" data-connected="${connected}">
          ${channelMarkMarkup(account.platform)}
          <span class="deck-summary-channel__name">${escapeHtml(PLATFORM_LABELS[account.platform] ?? account.platform)}</span>
          <span class="deck-summary-channel__track"><span class="deck-summary-channel__fill" data-platform="${account.platform}" style="width: ${width}%"></span></span>
          ${valueMarkup}
        </div>`;
  }).join("");
  return `
        <div class="deck-summary-card__block">
          <h3 class="deck-summary-card__subtitle">채널별 조회수</h3>
          ${items}
        </div>`;
}

/** 인기 콘텐츠 — 캐러셀과 같은 「조회수 상위」 정의를 쓴다(topPosts, 결정문 25절). */
function topContentMarkup(posts: DeployedPostMetric[]): string {
  const top = topPosts(posts, 3);
  if (top.length === 0) return "";
  const rows = top.map((post, index) => `
          <li class="deck-summary-top__row">
            <span class="deck-summary-top__rank">${index + 1}</span>
            <span class="deck-summary-top__title">${escapeHtml(post.title)}</span>
            <span class="deck-summary-top__value">${escapeHtml(numberFormatter.format(post.views))}</span>
          </li>`).join("");
  return `
        <div class="deck-summary-card__block">
          <h3 class="deck-summary-card__subtitle">인기 콘텐츠</h3>
          <ul class="deck-summary-top">${rows}
          </ul>
        </div>`;
}

/**
 * 성과 요약 카드 — 시안 design-reference/sian/design_handoff_promhub 「성과 요약(우측 카드)」.
 *
 * ⚠️ 예전 3카드(총 조회수·총 좋아요·총 구독자, 눌러서 차트 지표를 바꾸던 자리) + 큰 추이
 *    차트를 여기서 걷어냈다 — 시안은 대시보드에 큰 차트를 두지 않는다. 같은 차트는
 *    성과 화면(leaderboard.ts)에 이미 따로 있어 기능이 없어지지 않는다(결정문 25절
 *    "계산은 공유, 표현은 분리" — 두 화면이 같은 계산을 각자의 모양으로 그린다).
 * ⚠️ 시안의 "저장·공유" 지표 행은 뺐다 — 서버 응답(LeaderboardSummary)에 조회수·좋아요·
 *    구독자만 있고 저장·공유는 없다. 없는 값을 지어내 보이면 안 된다(성과 지표는
 *    항상 실측이거나 실측이라 밝힌 추정이어야 한다).
 */
function summaryCardMarkup(state: DeckState): string {
  if (state.kind === "error") {
    return blockErrorMarkup("ERROR · 성과 데이터", "성과를 불러오지 못했습니다", state.message);
  }
  if (state.kind === "loading") {
    // ⚠️ 막대 높이 28 / 38 / 20 은 실제 자리(라벨 · 구독자 값 · 목록 값)와 같다 —
    //    자리표시자가 낮으면 값이 도착할 때 카드가 튄다. 옛 3카드 시절과 같은 규칙(46절 ⑤).
    const rows = SKELETON_VALUE_WIDTHS.map((width) => `
        <div class="deck-summary-list__row" aria-hidden="true">
          <span class="deck-summary__bar deck-summary__bar--head" style="width: 64px"></span>
          <span class="deck-summary__bar deck-summary__bar--note" style="width: ${width}px; height: 20px"></span>
        </div>`).join("");
    return `
      <section class="deck-summary-card" role="status" aria-label="성과 요약을 불러오는 중" aria-hidden="true">
        <span class="deck-summary__bar deck-summary__bar--head" style="width: 96px"></span>
        <div class="deck-summary-card__hero">
          <span class="deck-summary__bar deck-summary__bar--head" style="width: 120px"></span>
          <span class="deck-summary__bar deck-summary__bar--value" style="width: 160px; height: 38px"></span>
        </div>
        <div class="deck-summary-list">${rows}
        </div>
      </section>`;
  }

  const trends = connectedTrends(state.data);
  const stale = staleAccounts(state.data);
  const staleNames = stale.map((account: SocialAccount) => PLATFORM_LABELS[account.platform] ?? account.platform).join(" · ");

  // 배지 하나를 구독자·조회수·좋아요가 같은 규칙으로 쓴다 — 지연이 증감보다 먼저,
  // NO DATA 는 잴 것 자체가 없을 때다(옛 3카드 시절과 같은 규칙, 46절).
  const changeBadge = (change: number): string => stale.length > 0
    ? '<span class="deck-summary__change" data-direction="stale">지연</span>'
    : trends.length === 0
      ? '<span class="deck-summary__change" data-direction="none">NO DATA</span>'
      : `<span class="deck-summary__change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${escapeHtml(changeText(change))}</span>`;

  const heroNote = stale.length > 0
    ? `${staleNames} 저장된 최신값 포함 · ${formatDate(state.data.generatedAt)}까지`
    : trends.length === 0
      ? "계정을 연결하면 채워집니다"
      : "선택 기간 대비";

  const listRow = (label: string, value: number, change: number): string => `
        <div class="deck-summary-list__row">
          <span class="deck-summary-list__label">${escapeHtml(label)}</span>
          <span class="deck-summary-list__value">${escapeHtml(numberFormatter.format(value))}</span>
          ${changeBadge(change)}
        </div>`;

  return `
      <section class="deck-summary-card" aria-labelledby="deck-summary-title">
        <h2 class="deck-summary-card__title" id="deck-summary-title">성과 요약</h2>
        <div class="deck-summary-card__hero">
          <span class="deck-summary-card__hero-label">현재 구독자 수</span>
          <div class="deck-summary-card__hero-figure">
            <strong class="deck-summary-card__hero-value">${escapeHtml(numberFormatter.format(summaryMetricValue(state.data.summary, "followers")))}</strong>
            ${changeBadge(trendChange(trends, "followers"))}
          </div>
          <span class="deck-summary-card__hero-note">${escapeHtml(heroNote)}</span>
        </div>
        <div class="deck-summary-list" role="group" aria-label="지난 ${state.data.periodDays}일 요약">
          ${listRow("조회수", summaryMetricValue(state.data.summary, "views"), trendChange(trends, "views"))}
          ${listRow("좋아요", summaryMetricValue(state.data.summary, "likes"), trendChange(trends, "likes"))}
        </div>
        ${channelBarsMarkup(state.data.accounts, trends)}
        ${topContentMarkup(state.data.posts)}
        <button class="deck-summary-card__more" type="button" data-screen="dashboard">성과 → 자세히 보기</button>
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
 * ⚠️ 예전에는 여기 날짜별 채널 추이 큰 차트(chartSvg/chartMarkup, 탭·범례·커서 툴팁)가
 *    있었다. 시안(design_handoff_promhub)이 대시보드에는 그 차트를 두지 않아 걷어냈다 —
 *    summaryCardMarkup 의 주석 참조. 같은 차트는 성과 화면에 그대로 있다.
 */

/* ── 만든 홍보물 캐러셀 ────────────────────────────────────────── */
/**
 * 시안 design-reference/sian/design_handoff_promhub — 정렬 가능한 3칸 캐러셀로 바꿨다.
 * TOP 3(조회순 고정 3장)를 걷어내고, 정렬을 고를 수 있는 전체 목록으로 늘렸다 —
 * "위(rank)"는 정렬 기준마다 뜻이 달라져(최신순의 1위가 "가장 잘된 글"은 아니다)
 * 시안대로 형식 배지 + 날짜로 바꾸고, 양옆 카드에는 자리(N/전체)만 남긴다.
 */

/** 포스터가 없을 때(주로 썸네일 없는 숏폼)의 자리표시자. */
const POSTER_PLACEHOLDER = '<span class="deck-top__poster-fallback" aria-hidden="true">P</span>';

/** 이미지·영상 주소로 형식을 가른다 — 서버가 kind 를 따로 주지 않아서다. */
function postKindLabel(post: DeployedPostMetric): string | undefined {
  if (post.videoUrl) return "숏폼";
  if (post.imageUrl) return "카드뉴스";
  return undefined;
}

/**
 * 캐러셀 카드 한 장.
 * ⚠️ 중앙(center)만 제목·형식·지표를 보여준다 — 시안 그대로다. 양옆(side)은
 *    포스터와 위치(N/전체)만 보여 "눌러서 중앙으로 옮긴다"는 동작에 집중한다.
 * ⚠️ data-carousel-index 는 side 카드 전용이다 — 눌렀을 때 이 절대 위치로 옮긴다.
 *    center 카드는 이미 중앙이라 옮길 곳이 없다.
 */
function carouselCardMarkup(post: DeployedPostMetric, role: "center" | "side", absoluteIndex: number, total: number): string {
  const poster = post.imageUrl
    ? `<img class="deck-top__poster-image" src="${escapeHtml(post.imageUrl)}" alt="" loading="lazy" />`
    : POSTER_PLACEHOLDER;
  const posterSpan = `<span class="deck-top__poster" data-kind="${post.videoUrl ? "video" : "image"}">${poster}</span>`;
  // ⚠️ 포스터 여백은 카드가 아니라 이 래퍼가 진다(중앙 12px · 옆 8px) — 카드
  // 자체는 padding:0 이라 활성 카드의 흰 배경·테두리가 포스터 바로 바깥까지 간다.
  const posterFrame = `<span class="deck-top__poster-frame">${posterSpan}</span>`;

  if (role === "side") {
    return `
          <button class="deck-top__card" type="button" data-post-id="${escapeHtml(post.id)}" data-role="side" data-carousel-index="${absoluteIndex}">
            ${posterFrame}
            <span class="deck-top__veil" aria-hidden="true"></span>
            <span class="deck-top__position">${absoluteIndex + 1}/${total}</span>
          </button>`;
  }

  const kind = postKindLabel(post);
  // 실측이라고 확인되지 않으면 칩을 붙인다. 서버가 "measured" 를 보내기 시작하면 저절로 빠진다.
  // ⚠️ `=== "estimated"` 가 아니라 `!== "measured"` 다 — topCardMarkup 시절과 같은 이유다
  //    (types.ts: "estimated" | "measured", 런타임이 그 타입을 보장하지 않는다).
  const chip = post.metricsSource !== "measured"
    ? '<span class="deck-top__estimated">예시</span>'
    : "";
  return `
          <button class="deck-top__card" type="button" data-post-id="${escapeHtml(post.id)}" data-role="center">
            ${posterFrame}
            <span class="deck-top__body">
              <span class="deck-top__card-head">
                ${kind ? `<span class="deck-top__kind">${escapeHtml(kind)}</span>` : ""}
                ${chip}
                <span class="deck-top__date">${escapeHtml(formatDate(post.createdAt))}</span>
              </span>
              <span class="deck-top__card-title">${escapeHtml(post.title)}</span>
              <span class="deck-top__metrics">
                <span class="deck-top__metric"><strong>${escapeHtml(numberFormatter.format(post.views))}</strong><small>조회수</small></span>
                <span class="deck-top__metric"><strong>${escapeHtml(numberFormatter.format(post.likes))}</strong><small>좋아요</small></span>
              </span>
            </span>
          </button>`;
}

/**
 * 마지막 홍보물이 중앙에 왔을 때, 오른쪽 옆자리(spacer 자리)에 대신 나타나는 안내
 * 카드 — README "캐러셀 인디케이터 · 전체 보기 연동" 절. 다른 side 카드와 달리
 * data-role 이 "side" 가 아니다: 눌러도 중앙으로 옮기지 않고 곧장 성과 화면
 * 「배포한 글」로 보낸다 — 지름길일 뿐, 이 카드 자체를 볼 이유가 없어서다.
 */
function carouselViewAllCardMarkup(): string {
  return `
          <button class="deck-top__card" type="button" data-role="view-all">
            <span class="deck-top__view-all-icon" aria-hidden="true">→</span>
            <span class="deck-top__view-all-label">홍보물 전체 보기</span>
          </button>`;
}

/**
 * 캐러셀은 이 개수까지만 싣는다 — "대시보드에서 다 보여주지 말고 최대 5개만,
 * 그 이상은 전체 보기로만" 요청. 넘는 나머지는 여기서 아예 안 보여주고
 * "홍보물 전체 보기" 카드(→ 성과 화면 「배포한 글」표)로만 닿게 한다.
 */
const CAROUSEL_MAX_ITEMS = 5;

/**
 * 3칸 트랙 — 왼쪽·중앙·오른쪽. 앞쪽 경계(맨 앞)에서는 같은 폭의 빈 자리(spacer)를
 * 넣어 중앙 정렬을 지킨다 — 시안 그대로다. 뒤쪽 경계(캐러셀에 실은 마지막 홍보물이
 * 중앙일 때)는 spacer 대신 "홍보물 전체 보기" 카드를 넣는다. posts 는 이미
 * CAROUSEL_MAX_ITEMS 로 자른 뒤 넘어온다 — fullTotal 은 잘리기 전 진짜 개수로,
 * 옆 카드의 "N/전체" 배지에만 쓴다(실제로 몇 개가 더 있는지 알려 준다).
 */
function carouselTrackMarkup(posts: DeployedPostMetric[], index: number, fullTotal: number): string {
  const total = posts.length;
  const cells = [index - 1, index, index + 1].map((slot) => {
    if (slot === total) return carouselViewAllCardMarkup();
    if (slot < 0 || slot >= total) return '<div class="deck-top__spacer" aria-hidden="true"></div>';
    return carouselCardMarkup(posts[slot], slot === index ? "center" : "side", slot, fullTotal);
  }).join("");
  return `<div class="deck-top__track" data-track>${cells}</div>`;
}

/**
 * 알약 컨테이너 안 도트. 하나뿐이면 옮길 곳이 없어 아예 안 그린다.
 * ⚠️ 홍보물이 많아지면 도트도 같이 늘어 알약이 한없이 길어진다 — README
 *    "캐러셀 인디케이터" 절대로 최대 5개만 보이는 창(window)으로 자른다. 지금
 *    고른 것이 항상 창 한가운데 오도록 하되, 양 끝에서는 창이 더 못 밀리고
 *    고정된다(clamp) — 그래서 창의 첫/끝 칸이 곧 "더 있다"는 뜻은 아니고,
 *    그 칸에서 더 밀 자리가 실제로 남아 있을 때만(from > 0 · from+창 < 전체)
 *    작은 "경계" 점으로 표시한다.
 */
const CAROUSEL_DOT_WINDOW = 5;

function carouselDotsMarkup(total: number, index: number): string {
  if (total < 2) return "";
  const windowSize = Math.min(CAROUSEL_DOT_WINDOW, total);
  let from = 0;
  if (total > windowSize) {
    from = Math.min(Math.max(index - Math.floor(windowSize / 2), 0), total - windowSize);
  }
  const dots = Array.from({ length: windowSize }, (_, k) => {
    const dotIndex = from + k;
    const active = dotIndex === index;
    const edge = !active && ((k === 0 && from > 0) || (k === windowSize - 1 && from + windowSize < total));
    const kind = active ? "active" : edge ? "edge" : "normal";
    return `
          <button class="deck-top__dot" type="button" data-dot-index="${dotIndex}" data-kind="${kind}" aria-current="${active}" aria-label="${dotIndex + 1}번째 홍보물로 이동"></button>`;
  }).join("");
  return `
        <div class="deck-top__dots" role="tablist" aria-label="만든 홍보물 위치">${dots}
        </div>`;
}

function carouselSortMarkup(sort: PostSortKey): string {
  const tabs = POST_SORT_OPTIONS.map((option) => `
          <button class="deck-top__sort-tab" type="button" data-post-sort="${option.id}" aria-pressed="${option.id === sort}">${escapeHtml(option.label)}</button>`).join("");
  return `
        <div class="deck-top__sort" role="group" aria-label="만든 홍보물 정렬">${tabs}
        </div>`;
}

function carouselMarkup(state: DeckState, sort: PostSortKey, index: number): string {
  const posts = state.kind === "ready" ? sortPosts(state.data.posts, sort) : [];
  const count = state.kind === "ready"
    ? `<span class="deck-top__count">${escapeHtml(numberFormatter.format(posts.length))}건</span>`
    : '<span class="deck-top__count" aria-hidden="true">&nbsp;</span>';

  let body: string;
  if (state.kind === "loading") {
    // ⚠️ 실제 카드의 칸(포스터 · head · title · metrics)을 그대로 쓴다 — TOP 3 시절과
    //    같은 이유(46절 ⑤)로, 값이 도착할 때 블록 높이가 튀지 않게 한다.
    body = `
        <div class="deck-top__track" aria-hidden="true">
          <div class="deck-top__spacer"></div>
          <div class="deck-top__card deck-top__card--loading" data-role="center">
            <span class="deck-top__poster-frame"><span class="deck-top__poster"><span class="deck-top__bar" style="width: 100%; height: 100%"></span></span></span>
            <span class="deck-top__body">
              <span class="deck-top__card-head"><span class="deck-top__bar deck-top__bar--head" style="width: 72px"></span></span>
              <span class="deck-top__card-title"><span class="deck-top__bar deck-top__bar--title" style="width: ${TOP_SKELETON_WIDTHS[0]}px"></span></span>
              <span class="deck-top__metrics"><span class="deck-top__bar deck-top__bar--metrics" style="width: 120px"></span></span>
            </span>
          </div>
          <div class="deck-top__spacer"></div>
        </div>`;
  } else if (state.kind === "error") {
    body = `
        <div class="deck-top__notice" role="alert" data-kind="error">
          <p class="deck-top__notice-text">만든 홍보물을 불러오지 못했습니다</p>
          <button class="deck-top__notice-action" type="button" data-action="reload">다시 시도</button>
        </div>`;
  } else if (posts.length === 0) {
    body = `
        <div class="deck-top__notice" role="status">
          <p class="deck-top__notice-text">아직 배포한 홍보물이 없습니다. 만들고 채널을 골라 배포하면 여기에 쌓입니다.</p>
          <button class="deck-top__notice-action" type="button" data-screen="studio">첫 홍보물 만들기</button>
        </div>`;
  } else {
    const visiblePosts = posts.slice(0, CAROUSEL_MAX_ITEMS);
    const safeIndex = Math.min(Math.max(index, 0), visiblePosts.length - 1);
    body = `${carouselTrackMarkup(visiblePosts, safeIndex, posts.length)}${carouselDotsMarkup(visiblePosts.length, safeIndex)}`;
  }

  // ⚠️ 정렬 탭은 시안대로 머리(제목 옆) 오른쪽에 둔다 — 본문 첫 줄이 아니다.
  //    정렬할 것이 있을 때(ready 이고 목록이 있을 때)만 보인다.
  const sortTabs = state.kind === "ready" && posts.length > 0 ? carouselSortMarkup(sort) : "";

  return `
      <section class="deck-top" aria-labelledby="deck-top-title">
        <div class="deck-top__head">
          <div class="deck-top__copy">
            <h2 class="deck-top__title" id="deck-top-title">만든 홍보물</h2>
            ${count}
          </div>
          ${sortTabs}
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

  /**
   * 「만든 홍보물」 캐러셀의 정렬과 가운데 위치.
   * ⚠️ render() 의 dirty-check(shown) 대상이 아니다 — 이 둘만 바뀔 때는 renderCarousel()이
   *    .deck-top 만 다시 그린다. 본문 전체를 다시 그리면 드래그 중에도 요약·차트가
   *    함께 깜빡인다(30절·41절과 같은 이유).
   */
  let carouselSort: PostSortKey = "views";
  let carouselIndex = 0;

  // 서랍 — 열림 여부·데이터·필터·선택을 deck 안에 들고 있는다.
  // 서랍을 닫아도 선택은 남는다. 실수로 닫았을 때 다시 고르는 수고를 없앤다.
  let drawerOpen = false;
  let drawer: DrawerState = { kind: "loading" };
  let drawerRegion = ALL_REGIONS;
  let drawerKeyword = "";
  let selected: Photo[] = [];
  let drawerPending: AbortController | undefined;

  let shown: {
    state: DeckState; periodDays: number;
    staleDismissedKey: string | null; drawerOpen: boolean;
    drawer: DrawerState; selected: Photo[]; drawerRegion: string; drawerKeyword: string;
  } = {
    state: { kind: "loading" }, periodDays: -1,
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
    if (shown.state !== state || shown.periodDays !== periodDays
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
      state.kind === "ready" && staleKey(state.data) !== staleDismissedKey ? staleMarkup(state.data) : ""}<div class="deck-columns">${carouselMarkup(state, carouselSort, carouselIndex)}${summaryCardMarkup(state)}</div>`;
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

    shown = { state, periodDays, staleDismissedKey, drawerOpen, drawer, selected, drawerRegion, drawerKeyword };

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
      // 새로 받은 목록의 정렬 1위가 중앙에 오게 한다 — 지난 목록의 위치는 뜻이 없다.
      carouselIndex = 0;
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

  // 배포 글 상세 다이얼로그의 닫는 길 셋(ESC · 배경 · ✕). openPostDialog 에 넘기는 root 와
  // 반드시 같아야 한다 — 다이얼로그를 붙일 곳이자 배선을 걸 곳이라, 어긋나면 조용히 안 닫힌다.
  bindPostDialog(root);

  /**
   * 캐러셀만 다시 그린다 — render() 전체를 부르면 요약·차트까지 새 요소가 되어
   * 정렬 탭을 누르거나 드래그를 끝낼 때마다 그쪽이 깜빡인다.
   */
  const renderCarousel = (): void => {
    const section = root.querySelector(".deck-top");
    if (section) section.outerHTML = carouselMarkup(state, carouselSort, carouselIndex);
  };

  /**
   * 양옆 사진을 눌렀을 때, 그 사진이 커지며 중앙 자리로 미끄러져 들어오는 것처럼
   * 보이게 한다("정렬 탭을 누르면 그 탭이 또렷해지는" 것과 같은 「누른 것이 바로
   * 반응한다」는 느낌을, 사진 쪽은 위치·크기가 바뀌므로 이동으로 표현한다).
   *
   * ⚠️ renderCarousel() 은 outerHTML 을 통째로 갈아 끼워 CSS transition 이 못 붙는다 —
   *    새 요소는 처음부터 최종 모습으로 나타난다(30절·41절). 그래서 FLIP 수법을 쓴다:
   *    누르기 전 사진의 화면 위치·크기를 재 두었다가, 다시 그린 뒤 새 중앙 카드에
   *    "거꾸로"(옛 자리·옛 크기) 변형을 걸어 두고 한 프레임 뒤 원래 모습(transform 없음)
   *    으로 트랜지션한다 — 브라우저 눈에는 옛 자리에서 새 자리로 움직인 것처럼 보인다.
   * ⚠️ 트랙 전체가 아니라 **중앙 카드 하나만** 옮긴다. 다른 칸(새로 양옆이 된 카드들)은
   *    그대로 갈아 끼운다 — 사진마다 안 보이는 내용(제목·지표)까지 자리를 맞춰 옮기려면
   *    카드마다 FLIP 을 걸어야 하는데, 정작 사용자가 누른 것은 사진 하나뿐이다.
   */
  const animatePhotoToCenter = (clickedCard: HTMLElement, nextIndex: number): void => {
    // ⚠️ CSS 의 @media (prefers-reduced-motion: reduce) 는 클래스 기반 transition만
    //    잡는다 — 이 애니메이션은 인라인 style 이라 따로 여기서 확인해야 한다.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      carouselIndex = nextIndex;
      renderCarousel();
      return;
    }
    const before = clickedCard.getBoundingClientRect();
    carouselIndex = nextIndex;
    renderCarousel();
    const nextCenter = root.querySelector<HTMLElement>('.deck-top__card[data-role="center"]');
    if (!nextCenter) return;
    const after = nextCenter.getBoundingClientRect();
    if (after.width === 0 || after.height === 0) return;
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    const scaleX = before.width / after.width;
    const scaleY = before.height / after.height;
    nextCenter.style.position = "relative";
    nextCenter.style.zIndex = "2";
    nextCenter.style.transformOrigin = "top left";
    nextCenter.style.transition = "none";
    nextCenter.style.transform = `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`;
    nextCenter.style.opacity = "0.7";
    // ⚠️ 강제 리플로우 — 이것이 없으면 위 "거꾸로" 값과 아래 최종값이 브라우저 눈에
    //    한 프레임으로 뭉쳐 transition 이 못 붙는다(같은 자리에서 같은 자리로 가는 꼴).
    void nextCenter.offsetWidth;
    nextCenter.style.transition = "transform 0.32s cubic-bezier(0.22, 0.61, 0.36, 1), opacity 0.32s ease";
    nextCenter.style.transform = "";
    nextCenter.style.opacity = "";
    nextCenter.addEventListener("transitionend", () => {
      nextCenter.style.position = "";
      nextCenter.style.zIndex = "";
      nextCenter.style.transformOrigin = "";
      nextCenter.style.transition = "";
    }, { once: true });
  };

  /**
   * 캐러셀 드래그. 시안의 "드래그로 좌우 스와이프"를 손가락 이동량 기준으로 옮긴다 —
   * 시안의 확대·관성 물리(성과 화면 차트 몫)까지는 아니고, 놓았을 때 한 칸만 옮긴다.
   * ⚠️ pointerId 로 가른다 — 두 손가락이 겹쳐 눌러도 처음 잡은 손가락만 따라간다.
   *
   * ⚠️⚠️ setPointerCapture 는 pointerdown 에서 곧바로 걸지 않는다 — 실측으로 잡은
   *    함정이다. 곧바로 걸면 그냥 "누르기"(이동 0)에서도 트랙이 포인터를 붙잡아,
   *    뒤이어 오는 click 이벤트의 target 이 실제로 누른 양옆 카드 버튼이 아니라
   *    트랙 자기 자신이 되어 버린다("사진을 클릭해도 중앙으로 안 온다" 버그의 원인 —
   *    Playwright 로 클릭을 재연해 event.target 이 .deck-top__track 임을 확인했다).
   *    그래서 실제로 DRAG_CAPTURE_THRESHOLD 만큼 움직인 뒤에야 붙잡는다 — 그 전까지는
   *    보통의 클릭과 다를 게 없어 사진 클릭(양옆→중앙 · 상세 열기)이 그대로 산다.
   */
  const DRAG_CAPTURE_THRESHOLD = 6;
  let carouselDrag: { pointerId: number; startX: number; captured: boolean } | undefined;

  root.addEventListener("pointerdown", (event) => {
    const track = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>("[data-track]");
    if (!track || state.kind !== "ready" || state.data.posts.length < 2) return;
    carouselDrag = { pointerId: event.pointerId, startX: event.clientX, captured: false };
  });

  root.addEventListener("pointermove", (event) => {
    if (!carouselDrag || event.pointerId !== carouselDrag.pointerId) return;
    const track = root.querySelector<HTMLElement>("[data-track]");
    if (!track) return;
    const delta = event.clientX - carouselDrag.startX;
    if (!carouselDrag.captured) {
      if (Math.abs(delta) < DRAG_CAPTURE_THRESHOLD) return;
      track.setPointerCapture(event.pointerId);
      carouselDrag.captured = true;
    }
    track.style.transform = `translateX(${delta}px)`;
  });

  const endCarouselDrag = (event: PointerEvent): void => {
    if (!carouselDrag || event.pointerId !== carouselDrag.pointerId) return;
    const delta = event.clientX - carouselDrag.startX;
    const wasCaptured = carouselDrag.captured;
    carouselDrag = undefined;
    const track = root.querySelector<HTMLElement>("[data-track]");
    if (track) track.style.transform = "";
    // ⚠️ 실제로 붙잡은 적이 없으면(=이동이 문턱을 못 넘은 클릭) 여기서 끝난다 —
    //    click 이벤트가 이어서 오고, 그쪽(sideCard·card 분기)이 처리한다.
    if (!wasCaptured) return;
    if (state.kind !== "ready") return;
    // ⚠️ 캐러셀 자체에 실은 개수(최대 CAROUSEL_MAX_ITEMS)로 가둔다 — 전체 개수로
    //    가두면 캐러셀엔 없는 인덱스로 넘어가 화면과 carouselIndex 가 어긋난다.
    const total = Math.min(CAROUSEL_MAX_ITEMS, state.data.posts.length);
    const SWIPE_THRESHOLD = 50;
    if (delta > SWIPE_THRESHOLD) carouselIndex = Math.max(0, carouselIndex - 1);
    else if (delta < -SWIPE_THRESHOLD) carouselIndex = Math.min(total - 1, carouselIndex + 1);
    else return;
    renderCarousel();
  };
  root.addEventListener("pointerup", endCarouselDrag);
  root.addEventListener("pointercancel", endCarouselDrag);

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

    // 정렬을 바꾸면 목록만 다시 정렬한다 — 다시 불러오지 않는다(응답에 이미 다 있다).
    // 새 정렬의 1위가 중앙에 오도록 위치를 0으로 되돌린다 — 시안 그대로다.
    const sortTab = target.closest<HTMLElement>("button[data-post-sort]");
    if (sortTab) {
      const next = sortTab.dataset.postSort as PostSortKey;
      if (next !== carouselSort) {
        carouselSort = next;
        carouselIndex = 0;
        renderCarousel();
      }
      return;
    }

    const dot = target.closest<HTMLElement>("button[data-dot-index]");
    if (dot) {
      const next = Number(dot.dataset.dotIndex);
      if (Number.isFinite(next) && next !== carouselIndex) {
        carouselIndex = next;
        renderCarousel();
      }
      return;
    }

    // "홍보물 전체 보기" 카드 — 마지막 홍보물 옆자리에서만 나온다. 다른 side 카드처럼
    // 중앙으로 옮기지 않고 곧장 성과 화면 「배포한 글」로 보낸다. ⚠️ 아래 sideCard·
    // 「AI 카드」 분기보다 먼저 와야 한다 — 셋 다 같은 button.deck-top__card 다.
    const viewAllCard = target.closest<HTMLButtonElement>('button.deck-top__card[data-role="view-all"]');
    if (viewAllCard) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "dashboard" } }));
      // ⚠️ setTimeout 한 번으로는 못 미덥다 — leaderboard.ts 의 load() 는 화면을
      //    옮기자마자 로딩 뼈대부터 그리고, 실제 표(#posts-section)는 fetch 가
      //    끝나야 나온다(비동기, 걸리는 시간이 일정치 않다). 그래서 그 자리가 나올
      //    때까지 짧게 다시 확인한다 — scrollIntoView 대신 getBoundingClientRect +
      //    scrollTo 를 쓰는 이유도 같다(엘리먼트가 아직 없을 수 있어 미리 값을 못 잰다).
      const deadline = Date.now() + 4000;
      const scrollToPosts = (): void => {
        const section = document.getElementById("posts-section");
        if (section) {
          const y = section.getBoundingClientRect().top + window.pageYOffset - 16;
          window.scrollTo({ top: y, behavior: "smooth" });
          return;
        }
        if (Date.now() < deadline) setTimeout(scrollToPosts, 60);
      };
      setTimeout(scrollToPosts, 90);
      return;
    }

    // 양옆 카드는 상세를 열지 않는다 — 눌러서 중앙으로 옮긴다. data-role 로 가른다.
    // ⚠️ 이 분기가 아래 「AI 카드」(중앙 카드 상세 열기) 분기보다 먼저 와야 한다 —
    //    둘 다 같은 button.deck-top__card 라 순서가 바뀌면 양옆 카드도 상세가 열린다.
    const sideCard = target.closest<HTMLButtonElement>('button.deck-top__card[data-role="side"]');
    if (sideCard) {
      const next = Number(sideCard.dataset.carouselIndex);
      if (Number.isFinite(next)) animatePhotoToCenter(sideCard, next);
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
