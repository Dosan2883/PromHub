// ⚠️ beginSocialConnection · disconnectSocialAccount 는 social-accounts-panel.ts 로 옮겼다.
import {
  fetchLeaderboard,
  fetchLeaderboardPost,
} from "./leaderboard-api";
import type {
  DeployedPostMetric,
  LeaderboardData,
  LeaderboardMetric,
  SocialAccount,
  SocialPlatform,
  SocialTrend,
} from "./types";
import {
  METRICS,
  PERIOD_OPTIONS,
  PLATFORM_LABELS,
  PLATFORM_MARKS,
  changeText,
  compactFormatter,
  dailyTotals,
  dateFormatter,
  formatDate,
  fullDateFormatter,
  numberFormatter,
  summaryMetricValue,
  trendChange,
} from "./leaderboard-metrics";
// 쪽 넘김은 사진첩(관광 데이터)과 함께 쓰는 한 벌에서 온다(40절).
import { PAGE_WINDOW, clampPageInput, pageWindowStart, pagerMarkup } from "../pager/pager";
import { platformLogoMarkup } from "./platform-icons";
import { bindPostDialog, closePostDialog, openPostDialog } from "./post-dialog";
// 계정 목록과 그 누름 처리는 마이페이지와 **한 벌을 나눠 쓴다**(social-accounts-panel.ts).
import { bindSocialAccountActions, socialAccountsMarkup, socialAccountsNotice } from "./social-accounts-panel";

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function safeMediaUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.origin === window.location.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function socialAccounts(value: unknown): SocialAccount[] | undefined {
  return Array.isArray(value)
    && value.every((account) => account && typeof account === "object"
      && ["instagram", "youtube", "facebook", "x"].includes(String((account as { platform?: unknown }).platform)))
    ? value as SocialAccount[]
    : undefined;
}

function platformMark(platform: SocialPlatform): string {
  return `<span class="leaderboard-platform__mark" data-platform="${escapeHtml(platform)}" aria-hidden="true">${escapeHtml(PLATFORM_MARKS[platform])}</span>`;
}

/*
 * ⚠️ source === "demo" 에 걸린 표시 3종은 현재 화면에 뜨지 않는다.
 *    서버가 source 를 항상 "live" 로 보내기 때문이다
 *    (server/features/leaderboard/leaderboard-routes.ts — "demo" 를 보내는 코드가 없다).
 *    실측: 「예시」 칩 0개, 워터마크 0개.
 *
 *    지어낸 지표를 알리는 **실제 표시**는 다른 곳에 있다.
 *      성과 화면 — 표 위 <caption>
 *      deck     — TOP 3 카드의 .deck-top__estimated 칩 (metricsSource 로 판별)
 *
 *    지우지 않고 두는 이유와 되살리는 법은 결정문 26절에 있다.
 */
function summaryCards(data: LeaderboardData, trends: SocialTrend[]): string {
  const cards: { metric: LeaderboardMetric; label: string; note: string }[] = [
    {
      metric: "views",
      label: "총 조회수",
      note: data.summary.viewTotalBasis === "deployed-posts" ? "동기화된 배포 글 누적 합계" : "선택 기간 합계",
    },
    { metric: "likes", label: "총 좋아요", note: "선택 기간 합계" },
    { metric: "followers", label: "총 구독자", note: "연결 계정 현재값" },
  ];
  return cards.map((card) => {
    const change = trendChange(trends, card.metric);
    return `
        <article class="leaderboard-summary__card" data-metric="${card.metric}">
          <div class="leaderboard-summary__head">
            <span class="leaderboard-summary__label">${card.label}</span>
            <span class="leaderboard-summary__change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${changeText(change)}</span>
          </div>
          <strong class="leaderboard-summary__value">${numberFormatter.format(summaryMetricValue(data.summary, card.metric))}${data.source === "demo" ? '<span class="leaderboard-summary__demo">예시</span>' : ""}</strong>
          <span class="leaderboard-summary__note">${card.note} · 이전 기간 대비</span>
        </article>`;
  }).join("");
}

function metricTabs(activeMetric: LeaderboardMetric): string {
  return METRICS.map((metric) => `
          <button class="leaderboard-chart__tab" type="button" data-metric="${metric.id}" aria-pressed="${metric.id === activeMetric}">${metric.label}</button>`).join("");
}

/**
 * 구독자는 "흐르는 값"이 아니라 매일의 현재값이라(leaderboard-metrics.ts sumTrend 주석)
 * 날마다 더하면 의미 없는 값이 된다. 그래서 누적 보기는 조회수·좋아요에만 두고,
 * 구독자 탭에서는 버튼을 눌러도 소용없다는 것을 disabled로 미리 알린다.
 */
function viewTabs(activeMetric: LeaderboardMetric, cumulative: boolean): string {
  const disabled = activeMetric === "followers";
  const options: { id: "daily" | "cumulative"; label: string }[] = [
    { id: "daily", label: "일별" },
    { id: "cumulative", label: "누적" },
  ];
  return options.map((option) => `
          <button class="leaderboard-chart__tab" type="button" data-view="${option.id}" aria-pressed="${(option.id === "cumulative") === cumulative}"${disabled && option.id === "cumulative" ? ' disabled title="구독자는 현재값이라 누적 개념이 없습니다."' : ""}>${option.label}</button>`).join("");
}

function cumulativeSum(values: number[]): number[] {
  let running = 0;
  return values.map((value) => (running += value));
}

/**
 * 확대(zoom) 범위 — trends[0].points 의 **포함 양끝 인덱스**다(끝 포함이라
 * `end - start + 1` 이 곧 보이는 날짜 수다). 전체 기간을 볼 때는 {0, 마지막 인덱스}.
 *
 * ⚠️ 누적(cumulative) 값은 이 범위와 무관하게 **항상 전체 기간 기준**으로 먼저
 *    계산한 뒤 이 범위로 잘라 낸다(seriesFor). 확대한 채로 마지막 며칠만 다시
 *    누적하면 그 구간만의 합이 되어 「기간 전체 누적」이라는 뜻이 깨진다.
 */
export type ChartZoom = { start: number; end: number };

/** 확대 범위를 항상 유효한 인덱스로 되돌린다 — 기간을 바꿔 점 수가 줄어도 안전하다. */
export function clampZoom(zoom: ChartZoom, pointCount: number): ChartZoom {
  const last = Math.max(0, pointCount - 1);
  const start = Math.min(Math.max(0, zoom.start), last);
  const end = Math.min(Math.max(start, zoom.end), last);
  return { start, end };
}

/** 확대 없이 전체 기간을 보는 상태. load() 마다, 그리고 새 기간을 고를 때 여기로 되돌린다. */
export function fullZoom(pointCount: number): ChartZoom {
  return { start: 0, end: Math.max(0, pointCount - 1) };
}

/** 스크롤 한 번에 좁히거나 넓히는 배율. 1.2 — 두 번이면 눈에 띄고, 다섯 번에 절반이 된다. */
const ZOOM_FACTOR = 1.2;
/** 더 좁히면 막대·선이 겹쳐 읽을 수 없다 — 최소 사흘. */
const MIN_ZOOM_SPAN = 3;

function chart(
  trends: SocialTrend[], metric: LeaderboardMetric, source: LeaderboardData["source"], cumulative: boolean, zoom: ChartZoom,
): string {
  const width = 920;
  const height = 300;
  const padding = { top: 24, right: 22, bottom: 38, left: 62 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const showCumulative = cumulative && metric !== "followers";
  const pointCount = trends[0]?.points.length ?? 0;
  const { start, end } = clampZoom(zoom, pointCount);
  const windowPoints = (trends[0]?.points ?? []).slice(start, end + 1);
  const count = windowPoints.length;

  // ⚠️ 전체 기간으로 먼저 누적한 뒤 확대 범위로 자른다 — 위 ChartZoom 주석 참조.
  const seriesFor = (points: SocialTrend["points"]): number[] => {
    const raw = points.map((point) => point[metric]);
    const full = showCumulative ? cumulativeSum(raw) : raw;
    return full.slice(start, end + 1);
  };
  const seriesByTrend = trends.map((trend) => seriesFor(trend.points));
  // 채널이 둘 이상 연결됐을 때만 종합선을 그린다 — 하나뿐이면 그 채널 선과 그대로 겹친다.
  // 누적 종합은 "일별 종합을 누적한 값" = "채널별 누적을 더한 값"이라 순서를 바꿔도 같다.
  const fullRawTotals = trends.length > 1 ? dailyTotals(trends, metric) : undefined;
  const fullTotals = fullRawTotals ? (showCumulative ? cumulativeSum(fullRawTotals) : fullRawTotals) : undefined;
  const totals = fullTotals?.slice(start, end + 1);
  const values = seriesByTrend.flat().concat(totals ?? []);
  if (values.length === 0) {
    return '<div class="leaderboard-chart__empty" role="status">연결된 SNS 계정이 없습니다. 계정을 연결하면 추이가 표시됩니다.</div>';
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const minimum = metric === "followers" ? Math.floor(rawMin * 0.98) : 0;
  const maximum = Math.max(minimum + 1, Math.ceil(rawMax * 1.08));
  const range = maximum - minimum;
  const yFor = (value: number): number => padding.top + plotHeight - ((value - minimum) / range) * plotHeight;

  /**
   * 7일 이하 + 일별(누적이 아닐 때) → 막대, 그 밖에는 선(시안 「날짜별 채널 추이」).
   * ⚠️ 기준은 **fetch 한 기간**이 아니라 **지금 보이는(확대된) 날짜 수**다 — 30일을
   *    받아 놓고 스크롤로 6일까지 좁히면 그 순간 막대로 바뀐다. 반대로 늘리면 선으로.
   */
  const isBarMode = !showCumulative && count > 0 && count <= 7;
  // 막대는 날짜 "칸"(band) 기준, 선은 점 "위치" 기준이다 — 둘 다 이 함수 하나로 가른다.
  // 그래야 눈금선·날짜 라벨·종합선이 막대·선 어느 쪽과도 같은 x 에 선다.
  const bandWidth = count > 0 ? plotWidth / count : plotWidth;
  const xForDate = (index: number): number => isBarMode
    ? padding.left + (index + 0.5) * bandWidth
    : padding.left + (count <= 1 ? 0 : (index / (count - 1)) * plotWidth);

  const gridRows = Array.from({ length: 5 }, (_, index) => {
    const ratio = index / 4;
    const y = padding.top + ratio * plotHeight;
    const value = maximum - range * ratio;
    return `<g class="leaderboard-chart__grid"><line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" /><text x="${padding.left - 12}" y="${y + 4}" text-anchor="end">${escapeHtml(compactFormatter.format(value))}</text></g>`;
  }).join("");

  const dateLabels = windowPoints.map((point, index) => {
    const show = index === 0 || index === count - 1 || index === Math.floor((count - 1) / 2);
    return show ? `<text class="leaderboard-chart__date" x="${xForDate(index)}" y="${height - 10}" text-anchor="${index === 0 ? "start" : index === count - 1 ? "end" : "middle"}">${escapeHtml(formatDate(point.date))}</text>` : "";
  }).join("");

  let seriesMarkup = "";
  if (isBarMode) {
    // 날짜 칸 안에 채널 수만큼 나란히 — 칸 64% 만 쓰고 나머지는 옆 칸과의 숨구멍이다.
    const groupWidth = bandWidth * 0.64;
    const barGap = 2;
    const barWidth = trends.length > 0 ? Math.max(2, (groupWidth - barGap * (trends.length - 1)) / trends.length) : 0;
    seriesMarkup = windowPoints.map((_point, dateIndex) => {
      const bandLeft = padding.left + dateIndex * bandWidth + (bandWidth - groupWidth) / 2;
      return trends.map((trend, seriesIndex) => {
        const value = seriesByTrend[seriesIndex]?.[dateIndex] ?? 0;
        const barX = bandLeft + seriesIndex * (barWidth + barGap);
        const barY = yFor(value);
        const barHeight = Math.max(0, padding.top + plotHeight - barY);
        return `<rect class="leaderboard-chart__bar" data-platform="${trend.platform}" x="${barX.toFixed(1)}" y="${barY.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="2" />`;
      }).join("");
    }).join("");
  } else {
    seriesMarkup = trends.map((trend, seriesIndex) => {
      const trendSeries = seriesByTrend[seriesIndex] ?? [];
      const points = trendSeries.map((value, index) => `${xForDate(index).toFixed(1)},${yFor(value).toFixed(1)}`).join(" ");
      const last = trendSeries.at(-1);
      return `
            <polyline class="leaderboard-chart__line" data-platform="${trend.platform}" points="${points}" />
            ${last !== undefined ? `<circle class="leaderboard-chart__dot" data-platform="${trend.platform}" cx="${xForDate(trendSeries.length - 1)}" cy="${yFor(last)}" r="4.5" />` : ""}`;
    }).join("");
  }

  // 종합선 — 막대·선 어느 모드에서도 위에 점선으로 겹쳐 그린다. 색이 없어(data-platform
  // 미지정) 기본값인 --ink 를 그대로 쓰고, 점선만 줘서 "이건 합계"라는 게 선 자체로 구분된다.
  const totalLine = totals ? `
            <polyline class="leaderboard-chart__line leaderboard-chart__line--total" points="${totals.map((value, index) => `${xForDate(index).toFixed(1)},${yFor(value).toFixed(1)}`).join(" ")}" />
            <circle class="leaderboard-chart__dot leaderboard-chart__line--total" cx="${xForDate(totals.length - 1)}" cy="${yFor(totals.at(-1) ?? 0)}" r="4.5" />` : "";

  const metricLabel = METRICS.find((item) => item.id === metric)?.label ?? metric;
  // 워터마크는 SVG 안에 둔다. 화면 위쪽 안내 띠는 그래프만 잘라 캡처하면 따라오지 않는데,
  // 이 글자는 그림의 일부라 어디에 옮겨 붙여도 예시라는 사실이 같이 간다.
  // 읽어 주는 내용은 aria-label이 이미 담고 있어 여기서는 감춘다.
  //
  // 정중앙(0.5, 0.5)에 두지 않는 이유가 둘이다.
  // 가로: 좁은 폭에서 SVG가 720px 고정 + 가로 스크롤이 되는데, 정중앙이면 첫 화면 밖으로
  //   밀려 375px에서 노출률이 0%였다. 그래프만 잘라 캡처하라는 목적이 거기서 무너진다.
  //   왼쪽 1/4로 옮기면 375px 첫 화면에 글자가 통째로 들어온다.
  // 세로: 정중앙은 꺾은선이 가장 많이 지나는 띠다(실측: 선분 6개가 글자를 가로질렀다).
  //   아래쪽 0.76 지점은 지표 세 탭 모두에서 겹침 0이다.
  //   선이 워터마크보다 나중에 그려져 데이터가 가려지지는 않지만, 글자가 선에 끊기면
  //   "예시"가 읽히지 않아 마찬가지로 목적을 잃는다.
  const watermark = source === "demo"
    ? `<text class="leaderboard-chart__demo" x="${padding.left + plotWidth * 0.25}" y="${padding.top + plotHeight * 0.76}" text-anchor="middle" aria-hidden="true">예시 데이터</text>`
    : "";
  return `
        <svg class="leaderboard-chart__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="SNS별 일자별 ${escapeHtml(metricLabel)}${showCumulative ? " 누적" : ""} 추이${totals ? " · 전체 채널 종합 포함" : ""}${source === "demo" ? " (예시 데이터)" : ""}">
          ${gridRows}${watermark}${dateLabels}${seriesMarkup}${totalLine}
        </svg>`;
}

function legend(trends: SocialTrend[]): string {
  const items = trends.map((trend) => `
          <span class="leaderboard-legend__item">
            <span class="leaderboard-legend__line" data-platform="${trend.platform}" aria-hidden="true"></span>
            ${escapeHtml(PLATFORM_LABELS[trend.platform])}
          </span>`).join("");
  // 채널이 둘 이상일 때만 종합 항목을 더한다 — chart()의 종합선 표시 조건과 맞춘다.
  const total = trends.length > 1 ? `
          <span class="leaderboard-legend__item">
            <span class="leaderboard-legend__line leaderboard-legend__line--total" aria-hidden="true"></span>
            종합
          </span>` : "";
  return `${items}${total}`;
}

function postRow(post: DeployedPostMetric): string {
  const imageUrl = safeMediaUrl(post.imageUrl);
  // ⚠️ 실제 로고(platform-icons.ts)로 바꿨다 — IG·YT·FB·X 약자 대신 브랜드 아이콘.
  const badges = post.platforms.map((platform) => `
                <span class="leaderboard-post__platform" data-platform="${platform}" title="${escapeHtml(PLATFORM_LABELS[platform])}">${platformLogoMarkup(platform, 18)}</span>`).join("");
  return `
          <tr>
            <td>
              <button class="leaderboard-post__open" type="button" data-post-id="${escapeHtml(post.id)}" aria-label="${escapeHtml(post.title)} 상세 보기">
                ${imageUrl
                  ? `<img class="leaderboard-post__thumb" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
                  : '<span class="leaderboard-post__thumb leaderboard-post__thumb--empty" aria-hidden="true">TXT</span>'}
                <span class="leaderboard-post__copy">
                  <strong class="leaderboard-post__title">${escapeHtml(post.title)}</strong>
                  <span class="leaderboard-post__date">${escapeHtml(formatDate(post.createdAt, fullDateFormatter))}</span>
                  <span class="leaderboard-post__source" data-source="${post.metricsSource}">${post.metricsSource === "measured" ? "실측" : "예시"}</span>
                </span>
              </button>
            </td>
            <td><span class="leaderboard-post__platforms" aria-label="배포 채널">${badges}</span></td>
            <td class="leaderboard-post__number">${numberFormatter.format(post.views)}</td>
            <td class="leaderboard-post__number">${numberFormatter.format(post.likes)}</td>
          </tr>`;
}

/** 한 쪽에 몇 건을 볼지. 사진첩·피드와 같은 성격이라 같은 눈금을 쓴다. */
const POST_PAGE_SIZES = [10, 15, 20, 25, 30];

/**
 * 무엇으로 줄 세울지.
 *
 * ⚠️ 기본은 날짜다. 성과 화면은 「요즘 뭘 올렸나」를 먼저 보는 자리이고,
 *    조회수로 세우면 1년 전 글이 맨 위에 굳어 새로 올린 것이 안 보인다.
 */
export type PostSort = "date" | "likes" | "views";
const POST_SORTS: { id: PostSort; label: string }[] = [
  { id: "date", label: "최신순" },
  { id: "likes", label: "좋아요 높은 순" },
  { id: "views", label: "조회수 높은 순" },
];

export type PostsView = { page: number; size: number; sort: PostSort };

/** 날짜가 비거나 깨져 있어도 목록이 흐트러지지 않게 0 으로 본다. */
function postTime(post: DeployedPostMetric): number {
  const parsed = Date.parse(post.createdAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * ⚠️ 원본 배열을 갈지 않는다(`[...posts]`). data.posts 는 다시 그릴 때마다 쓰이는 값이라,
 *    제자리 정렬하면 정렬을 한 번 바꾼 뒤로는 원래 순서로 못 돌아간다.
 *
 * ⚠️ **수가 같으면 나중에 만든 글이 위로 간다** — 세 정렬이 모두 같은 방향이다.
 *    ⚠️ 한 번 「먼저 올린 것이 위」로 뒤집었다가 되돌린 자리다. 최신순과 방향이 반대면
 *       같은 목록 안에서 날짜가 어떤 줄은 내려가고 어떤 줄은 올라가, 읽는 사람이
 *       무엇으로 줄 세운 것인지 알 수 없다. **한 목록 안에서는 한 방향이다.**
 * ⚠️ 동점 기준이 아예 없으면 같은 수끼리 순서가 그때그때 달라져, 쪽을 넘겼다 돌아오면
 *    줄이 바뀌어 있다. 기준이 있어야 목록이 가만히 있는다.
 */
export function sortedPosts(posts: DeployedPostMetric[], sort: PostSort): DeployedPostMetric[] {
  const copy = [...posts];
  const newerFirst = (left: DeployedPostMetric, right: DeployedPostMetric): number => postTime(right) - postTime(left);
  if (sort === "likes") return copy.sort((left, right) => right.likes - left.likes || newerFirst(left, right));
  if (sort === "views") return copy.sort((left, right) => right.views - left.views || newerFirst(left, right));
  return copy.sort(newerFirst);
}

function postsSection(posts: DeployedPostMetric[], view: PostsView): string {
  if (posts.length === 0) {
    return `
      <section class="leaderboard-posts" id="posts-section" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><h2 id="leaderboard-posts-title">배포한 글</h2></div>
        </div>
        <div class="leaderboard-posts__empty" role="status">
          <strong>아직 배포한 홍보물이 없습니다</strong>
          <span>홍보물을 만들고 채널을 선택해 배포하면 게시물별 성과가 여기에 쌓입니다.</span>
          <button type="button" data-screen="studio">첫 홍보물 만들기</button>
        </div>
      </section>`;
  }

  const measuredCount = posts.filter((post) => post.metricsSource === "measured").length;
  const caption = measuredCount === posts.length
    ? "배포한 채널·시각과 조회수·좋아요 모두 실제 SNS 기록입니다."
    : measuredCount > 0
      ? `실측 ${measuredCount}건 · 아직 동기화되지 않은 글은 예시 값으로 표시합니다.`
      : "배포한 채널과 시각은 실제 기록입니다. 조회수·좋아요는 동기화 전 예시 값입니다.";

  const totalPages = Math.max(1, Math.ceil(posts.length / view.size));
  // ⚠️ 쪽 수가 줄어드는 일이 잦다 — 한 쪽에 볼 수를 늘리면 마지막 쪽이 사라진다. 매번 당겨 둔다.
  const page = Math.min(Math.max(1, view.page), totalPages);
  const from = (page - 1) * view.size;
  const shown = sortedPosts(posts, view.sort).slice(from, from + view.size);

  return `
      <section class="leaderboard-posts" id="posts-section" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><h2 id="leaderboard-posts-title">배포한 글</h2></div>
          <div class="leaderboard-posts__controls">
            <label class="leaderboard-posts__control">정렬
              <select data-posts-sort aria-label="배포한 글 정렬 기준">${POST_SORTS
                .map((option) => `<option value="${option.id}"${option.id === view.sort ? " selected" : ""}>${escapeHtml(option.label)}</option>`)
                .join("")}</select>
            </label>
            <label class="leaderboard-posts__control">쪽당
              <select data-posts-size aria-label="한 쪽에 볼 글 수">${POST_PAGE_SIZES
                .map((size) => `<option value="${size}"${size === view.size ? " selected" : ""}>${size}건</option>`)
                .join("")}</select>
            </label>
            <span class="leaderboard-section__count">${numberFormatter.format(posts.length)}건</span>
            <button class="leaderboard-section__gallery-link" type="button" data-action="open-post-gallery">전체 보기 →</button>
          </div>
        </div>
        <div class="leaderboard-posts__table-wrap">
          <table class="leaderboard-posts__table">
            <caption class="leaderboard-posts__caption">${escapeHtml(caption)}</caption>
            <thead><tr><th scope="col">홍보물</th><th scope="col">채널</th><th scope="col">조회수</th><th scope="col">좋아요</th></tr></thead>
            <tbody>${shown.map(postRow).join("")}
            </tbody>
          </table>
        </div>
        <div class="leaderboard-posts__foot">
          <p class="leaderboard-posts__range" role="status">${numberFormatter.format(from + 1)}~${numberFormatter.format(from + shown.length)} / ${numberFormatter.format(posts.length)}</p>
          <nav class="pager" aria-label="배포한 글 쪽 넘기기">${pagerMarkup(page, totalPages)}</nav>
        </div>
      </section>`;
}

/* ── 배포한 홍보물 모아보기 모달 ──────────────────────────────
 * 시안 design-reference/sian/design_handoff_promhub 「모달 1: 배포한 글 전체」.
 * ⚠️ 이름은 "사진첩"이 아니다 — gallery.ts(관광 사진첩 화면)·deck.ts(사진첩 서랍)와
 *    이미 두 곳이 그 이름을 쓴다. 이 모달은 사진이 아니라 **배포한 글**을 모아 보는
 *    자리라 "배포한 홍보물 모아보기"로 부른다 — "숏폼 모아보기"와 같은 이름 규칙이다.
 * ⚠️ 필터·정렬·검색은 시안처럼 새 드롭다운 메뉴를 만들지 않고, 이 표 위 컨트롤과
 *    같은 <select> 한 벌(.leaderboard-posts__control)을 그대로 쓴다 — 채널별 건수를
 *    보여 주는 메뉴 항목만 못 만들 뿐, 같은 화면 안에 "고르는 방식"이 둘이 되는 쪽이
 *    더 큰 손해다.
 * ⚠️ 타일은 표 행과 같은 data-post-id 버튼이다 — mountLeaderboard 의 기존
 *    `button[data-post-id]` 클릭 처리(글 상세 열기)를 그대로 탄다. 새 처리를 만들지 않는다.
 */

type PostGalleryFilter = "all" | SocialPlatform;

const GALLERY_FILTERS: { id: PostGalleryFilter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "instagram", label: "인스타그램" },
  { id: "youtube", label: "유튜브" },
  { id: "facebook", label: "페이스북" },
  { id: "x", label: "X" },
];

/** 형식 라벨 — deck.ts 의 postKindLabel 과 같은 규칙(이미지면 카드뉴스, 영상이면 숏폼)이다. */
function postKindLabel(post: DeployedPostMetric): string | undefined {
  if (post.videoUrl) return "숏폼";
  if (post.imageUrl) return "카드뉴스";
  return undefined;
}

/**
 * 채널 필터 → 검색어 순으로 좁힌다. 검색 대상은 시안대로 제목·본문·형식·채널—
 * 넷을 한 문자열로 이어 붙여 한 번에 훑는다(대소문자 무시, 부분 일치).
 */
function filterPosts(posts: DeployedPostMetric[], filter: PostGalleryFilter, query: string): DeployedPostMetric[] {
  const byChannel = filter === "all" ? posts : posts.filter((post) => post.platforms.includes(filter));
  const needle = query.trim().toLowerCase();
  if (!needle) return byChannel;
  return byChannel.filter((post) => {
    const channels = post.platforms.map((platform) => PLATFORM_LABELS[platform]).join(" ");
    const haystack = `${post.title} ${post.content ?? ""} ${postKindLabel(post) ?? ""} ${channels}`.toLowerCase();
    return haystack.includes(needle);
  });
}

function postGalleryTile(post: DeployedPostMetric): string {
  const imageUrl = safeMediaUrl(post.imageUrl);
  const kind = postKindLabel(post);
  const primaryPlatform = post.platforms[0];
  return `
          <button class="post-gallery__tile" type="button" data-post-id="${escapeHtml(post.id)}" aria-label="${escapeHtml(post.title)} 상세 보기">
            ${imageUrl
              ? `<img class="post-gallery__image" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
              : '<span class="post-gallery__fallback" aria-hidden="true">TXT</span>'}
            <span class="post-gallery__badges">
              ${primaryPlatform ? `<span class="post-gallery__platform" data-platform="${primaryPlatform}" aria-hidden="true">${PLATFORM_MARKS[primaryPlatform]}</span>` : ""}
              ${kind ? `<span class="post-gallery__kind">${escapeHtml(kind)}</span>` : ""}
            </span>
            <span class="post-gallery__overlay">
              <strong class="post-gallery__title">${escapeHtml(post.title)}</strong>
              <span class="post-gallery__meta">${escapeHtml(numberFormatter.format(post.views))}회 · ${escapeHtml(numberFormatter.format(post.likes))}♥ · ${escapeHtml(formatDate(post.createdAt))}</span>
            </span>
          </button>`;
}

function postGalleryMarkup(posts: DeployedPostMetric[], filter: PostGalleryFilter, sort: PostSort, query: string): string {
  const countFor = (id: PostGalleryFilter): number => id === "all" ? posts.length : posts.filter((post) => post.platforms.includes(id)).length;
  const filterOptions = GALLERY_FILTERS.map((option) => `<option value="${option.id}"${option.id === filter ? " selected" : ""}>${escapeHtml(option.label)} (${countFor(option.id)})</option>`).join("");
  const sortOptions = POST_SORTS.map((option) => `<option value="${option.id}"${option.id === sort ? " selected" : ""}>${escapeHtml(option.label)}</option>`).join("");

  const filtered = filterPosts(posts, filter, query);
  const shown = sortedPosts(filtered, sort);
  const filterLabel = GALLERY_FILTERS.find((option) => option.id === filter)?.label ?? "전체";
  const sortLabel = POST_SORTS.find((option) => option.id === sort)?.label ?? "";
  const summary = `${numberFormatter.format(shown.length)}건 · ${filterLabel} · ${sortLabel}${query.trim() ? ` · "${query.trim()}" 검색` : ""}`;

  const body = shown.length === 0
    ? `
        <div class="post-gallery__empty" role="status">
          <strong>검색 결과가 없습니다</strong>
          <span>다른 채널이나 검색어로 다시 찾아보세요.</span>
        </div>`
    : `<div class="post-gallery__grid">${shown.map(postGalleryTile).join("")}</div>`;

  return `
    <dialog class="post-gallery" aria-labelledby="post-gallery-title">
      <div class="post-gallery__body">
        <header class="post-gallery__head">
          <div class="post-gallery__head-copy">
            <h2 id="post-gallery-title">배포한 홍보물 모아보기</h2>
            <p class="post-gallery__summary">${escapeHtml(summary)}</p>
          </div>
          <div class="post-gallery__controls">
            <label class="leaderboard-posts__control">채널
              <select data-gallery-filter aria-label="채널 필터">${filterOptions}</select>
            </label>
            <label class="leaderboard-posts__control">정렬
              <select data-gallery-sort aria-label="정렬 기준">${sortOptions}</select>
            </label>
            <label class="post-gallery__search">
              <span class="post-gallery__search-icon" aria-hidden="true">⌕</span>
              <input type="search" data-gallery-query value="${escapeHtml(query)}" placeholder="제목 · 내용 검색" aria-label="배포한 홍보물 검색" />
            </label>
          </div>
          <button class="post-gallery__close" type="button" data-action="close-gallery" aria-label="닫기">✕</button>
        </header>
        ${body}
        <p class="post-gallery__hint">ESC를 누르거나 바깥 영역을 눌러 닫을 수 있습니다.</p>
      </div>
    </dialog>`;
}

/** 열린 것이 있으면 닫는다. closePostDialog 와 같은 자리, 같은 이유(다시 그리기 전에 부른다). */
function closePostGallery(root: HTMLElement): void {
  root.querySelector<HTMLDialogElement>(".post-gallery[open]")?.close();
}

function accountDialog(accounts: SocialAccount[]): string {
  return `
    <dialog class="leaderboard-connect">
      <div class="leaderboard-connect__body">
        <header class="leaderboard-connect__head">
          <div><h2>SNS 계정 관리</h2></div>
          <button class="leaderboard-connect__close" type="button" data-action="close-accounts" aria-label="닫기">✕</button>
        </header>
        <p class="leaderboard-connect__notice">${escapeHtml(socialAccountsNotice(accounts))}</p>
        ${socialAccountsMarkup(accounts)}
      </div>
    </dialog>`;
}

/** 연결된 계정의 추이만 센다 — deck 화면과 같은 규칙이다(결정문 25절). */
function connectedTrends(data: LeaderboardData): SocialTrend[] {
  const connected = new Set(data.accounts.filter((account) => account.connected).map((account) => account.platform));
  return data.trends.filter((trend) => connected.has(trend.platform));
}

function renderSuccess(
  root: HTMLElement, data: LeaderboardData, metric: LeaderboardMetric, cumulative: boolean, view: PostsView, zoom: ChartZoom,
): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  // ⚠️ 모아보기 모달도 같은 이유로 같은 자리에서 닫는다 — 열려 있는 동안 배경은
  //    inert 라 탭·새로고침을 눌러 여기 올 수는 없지만, post-published 같은 전역
  //    이벤트로 load() 가 도는 것은 막지 못한다.
  closePostGallery(root);
  const connected = new Set(data.accounts.filter((account) => account.connected).map((account) => account.platform));
  const visibleTrends = connectedTrends(data);
  const pointCount = visibleTrends[0]?.points.length ?? 0;
  const zoomed = clampZoom(zoom, pointCount).end - clampZoom(zoom, pointCount).start + 1 < pointCount;
  root.innerHTML = `
    <main class="leaderboard" aria-labelledby="leaderboard-title">
      <header class="leaderboard-head">
        <div>
          <h1 id="leaderboard-title">채널 성과를 한눈에</h1>
          <p class="leaderboard-head__lead">SNS 전체 반응과 배포한 글의 성과를 날짜별로 비교합니다.</p>
        </div>
        <div class="leaderboard-head__actions">
          <label class="leaderboard-period">기간
            <select data-period aria-label="조회 기간">${PERIOD_OPTIONS.map((days) => `<option value="${days}"${days === data.periodDays ? " selected" : ""}>최근 ${days}일</option>`).join("")}</select>
          </label>
          <button class="leaderboard-refresh" type="button" data-action="refresh">새로고침</button>
        </div>
      </header>

      <aside class="leaderboard-demo" role="status" data-source="${data.source}">
        <span class="leaderboard-demo__mark" aria-hidden="true">${data.source === "live" ? "L" : "D"}</span>
        <span>${data.source === "live"
          ? connected.size > 0
            ? "<strong>실제 SNS 계정 데이터를 표시하고 있습니다.</strong> 새로고침하면 각 플랫폼에서 최신 성과를 다시 가져옵니다."
            : "<strong>연결된 SNS 계정이 없습니다.</strong> 마이페이지의 「SNS 연결」에서 계정을 이으면 성과가 표시됩니다."
          : "<strong>예시 데이터로 보는 화면입니다.</strong> 실제 계정 연동 전에도 그래프와 게시물 성과 흐름을 확인할 수 있습니다."}</span>
      </aside>

      <section class="leaderboard-summary" aria-label="성과 요약">${summaryCards(data, visibleTrends)}
      </section>

      <section class="leaderboard-chart" aria-labelledby="leaderboard-chart-title">
        <div class="leaderboard-chart__head">
          <div>
            <h2 id="leaderboard-chart-title">날짜별 채널 추이</h2>
            <p class="leaderboard-chart__hint">스크롤로 확대·축소, 드래그로 이동</p>
          </div>
          <div class="leaderboard-chart__controls">
            <div class="leaderboard-chart__tabs" role="group" aria-label="그래프 지표">${metricTabs(metric)}</div>
            <div class="leaderboard-chart__tabs leaderboard-chart__tabs--view" role="group" aria-label="그래프 보기 방식">${viewTabs(metric, cumulative)}</div>
            <button class="leaderboard-chart__zoom-reset" type="button" data-action="reset-zoom"${zoomed ? "" : " hidden"}>전체 기간 보기</button>
          </div>
        </div>
        <div class="leaderboard-legend">${legend(visibleTrends)}</div>
        <div class="leaderboard-chart__canvas">${chart(visibleTrends, metric, data.source, cumulative, zoom)}</div>
      </section>

      ${postsSection(data.posts, view)}
    </main>`;
}

function renderLoading(root: HTMLElement): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  closePostGallery(root);
  root.innerHTML = `
    <main class="leaderboard leaderboard--loading" aria-busy="true" aria-labelledby="leaderboard-loading-title">
      <h1 id="leaderboard-loading-title">성과 데이터를 모으고 있습니다</h1>
      <div class="leaderboard-skeleton" role="status" aria-live="polite">
        <span></span><span></span><span></span><span class="leaderboard-skeleton__chart"></span>
      </div>
    </main>`;
}

function renderError(root: HTMLElement, error: unknown): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  closePostGallery(root);
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  root.innerHTML = `
    <main class="leaderboard">
      <section class="leaderboard-error" role="alert">
        <h1>성과 데이터를 불러오지 못했습니다</h1>
        <p>${escapeHtml(message)}</p>
        <button type="button" data-action="refresh">다시 시도</button>
      </section>
    </main>`;
}

export function mountLeaderboard(root: HTMLElement): void {
  let periodDays = 14;
  let metric: LeaderboardMetric = "views";
  let cumulative = false;
  /**
   * 차트 확대(스크롤)·이동(드래그) 범위. deck 화면의 carouselIndex 와 같은 이유로
   * render()(여기서는 renderSuccess) 의 대상이 아니다 — 휠 한 번마다 본문을 통째로
   * 다시 그리면 지표 탭·표까지 다시 만들어져 깜빡이고, 스크롤도 자연스럽지 않다.
   * renderChart() 가 `.leaderboard-chart__canvas` 만 갈아 끼운다.
   */
  let zoom: ChartZoom = { start: 0, end: 0 };
  /**
   * 배포한 글 목록의 보기 상태 — 쪽·쪽당 건수·정렬.
   * ⚠️ 목록은 한 번에 다 받아 두므로 이 셋은 **화면에서만** 쓴다. 바꿔도 서버에 다시 안 묻는다.
   */
  let postsView: PostsView = { page: 1, size: POST_PAGE_SIZES[0]!, sort: "date" };
  let data: LeaderboardData | undefined;
  let controller: AbortController | undefined;
  let detailController: AbortController | undefined;
  let accountDialogElement: HTMLDialogElement | undefined;
  let accountDialogPending = false;

  /**
   * 배포한 홍보물 모아보기 모달 — 열릴 때마다 처음(전체·최신순·검색어 없음)부터 본다.
   *
   * ⚠️ 상세 다이얼로그(post-dialog.ts)와 같은 방식을 쓴다 — **요소를 변수에 붙들지
   *    않는다.** 그 대신 늘 `root.querySelector(".post-gallery")` 로 그때그때 찾는다.
   *    붙들면 renderLoading/renderSuccess/renderError 의 `root.innerHTML =` 이 모달을
   *    지운 뒤에도 변수는 죽은 노드를 가리켜, 다음 입력에서 죽은 노드를 손보려다 조용히
   *    아무 일도 안 하는 채로 상태만 어긋난다(ChildNode.replaceWith 는 부모 없는 노드에서
   *    아무 일도 하지 않는다).
   */
  let galleryFilter: PostGalleryFilter = "all";
  let gallerySort: PostSort = "date";
  let galleryQuery = "";

  const closeAccountDialog = (): void => {
    accountDialogPending = false;
    const dialog = accountDialogElement;
    accountDialogElement = undefined;
    if (!dialog) return;
    if (dialog.open) dialog.close();
    dialog.remove();
  };

  /**
   * 필터·정렬·검색만 바꿔 다시 그린다 — openPostGallery() 를 다시 부르면 안 된다.
   * 그쪽은 기존 것을 지우고 새로 여는 함수라, 검색칸에 한 글자 칠 때마다 모달이
   * 깜빡이며 다시 열린다. renderPosts() 와 같은 이유의 같은 수법(구역만 갈아 끼우기)이다.
   *
   * ⚠️ 검색칸은 입력할 때마다 이 함수가 돈다(즉시 필터링). 다시 그리며 <input> 이
   *    새 요소가 되면 커서 위치와 포커스를 잃는다 — deck 서랍 검색칸과 같은 문제라
   *    같은 해법(포커스·caret 을 기억했다가 되돌린다)을 쓴다.
   */
  const renderPostGallery = (): void => {
    const current = root.querySelector<HTMLDialogElement>(".post-gallery");
    if (!current || !data) return;
    const live = document.activeElement;
    const hadFocus = live instanceof HTMLInputElement && live.matches("[data-gallery-query]");
    const caret = hadFocus ? live.selectionStart : null;

    const holder = document.createElement("div");
    holder.innerHTML = postGalleryMarkup(data.posts, galleryFilter, gallerySort, galleryQuery);
    const next = holder.firstElementChild;
    if (!(next instanceof HTMLDialogElement)) return;
    // ⚠️ 열린 상태(open 속성)는 통째로 갈아 끼우면 사라진다 — <dialog> 를 새로 만들면
    //    항상 닫힌 채로 시작하기 때문이다. showModal() 을 다시 불러 되살린다.
    current.replaceWith(next);
    next.showModal();

    if (hadFocus) {
      const input = next.querySelector<HTMLInputElement>("[data-gallery-query]");
      input?.focus();
      if (caret !== null) input?.setSelectionRange(caret, caret);
    }
  };

  const openPostGallery = (): void => {
    if (!data) return;
    root.querySelector(".post-gallery")?.remove();
    galleryFilter = "all";
    gallerySort = "date";
    galleryQuery = "";
    const holder = document.createElement("div");
    holder.innerHTML = postGalleryMarkup(data.posts, galleryFilter, gallerySort, galleryQuery);
    const dialog = holder.querySelector<HTMLDialogElement>(".post-gallery");
    if (!dialog) return;
    root.append(dialog);
    dialog.showModal();
  };

  const load = async (): Promise<LeaderboardData | undefined> => {
    controller?.abort();
    const currentController = new AbortController();
    controller = currentController;
    data = undefined;
    renderLoading(root);
    try {
      const fetched = await fetchLeaderboard(periodDays, currentController.signal);
      if (controller !== currentController || currentController.signal.aborted) return undefined;
      data = fetched;
      // 새로 받은 기간이라 처음부터 다시 본다 — deck 캐러셀이 load() 마다
      // carouselIndex 를 0 으로 되돌리는 것과 같은 이유다.
      zoom = fullZoom(fetched.trends[0]?.points.length ?? 0);
      renderSuccess(root, data, metric, cumulative, postsView, zoom);
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-loaded", {
        detail: { accounts: fetched.accounts, source: "leaderboard" },
      }));
      return fetched;
    } catch (error) {
      if (controller !== currentController || currentController.signal.aborted
        || (error instanceof DOMException && error.name === "AbortError")) return undefined;
      renderError(root, error);
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-failed", {
        detail: {
          message: error instanceof Error && error.message
            ? error.message
            : "SNS 연결 상태를 불러오지 못했습니다.",
          source: "leaderboard",
        },
      }));
      return undefined;
    } finally {
      if (controller === currentController) controller = undefined;
    }
  };

  const showAccountDialog = (accounts: SocialAccount[]): void => {
    closeAccountDialog();
    accountDialogPending = false;
    const holder = document.createElement("div");
    holder.innerHTML = accountDialog(accounts);
    const dialog = holder.querySelector<HTMLDialogElement>(".leaderboard-connect");
    if (!dialog) return;
    accountDialogElement = dialog;
    document.body.append(dialog);

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
        return;
      }
      const target = event.target instanceof HTMLElement ? event.target : undefined;
      if (!target) return;
      if (target.closest('[data-action="close-accounts"]')) {
        dialog.close();
        return;
      }

    });
    /**
     * 연결·해제는 **마이페이지와 한 벌을 나눠 쓴다**(social-accounts-panel.ts).
     * ⚠️ 해제한 뒤에는 이 창을 닫고 새 목록을 기다린다 — 끊긴 계정이 그대로 보이면 안 된다.
     */
    bindSocialAccountActions(dialog, () => {
      closeAccountDialog();
      accountDialogPending = true;
      data = undefined;
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (accountDialogElement === dialog) accountDialogElement = undefined;
    });
    dialog.showModal();
  };

  const openAccountDialog = (accounts?: SocialAccount[]): void => {
    if (accounts) {
      showAccountDialog(accounts);
      return;
    }
    if (data) {
      showAccountDialog(data.accounts);
      return;
    }
    // 레일 또는 성과 화면이 이미 가져오는 계정 응답을 기다린다. 여기서 다시 fetch하면
    // 같은 /api/leaderboard 요청이 중복되고 먼저 시작한 요청이 취소된다.
    accountDialogPending = true;
  };

  /**
   * 배포한 글 구역만 다시 그린다.
   *
   * ⚠️⚠️ renderSuccess() 를 부르면 안 된다. 그쪽은 `root.innerHTML` 을 통째로 갈아 끼워
   *    **열려 있던 글 상세 창이 닫히고 화면이 맨 위로 튄다.** 쪽을 넘길 때마다 그러면 못 쓴다.
   *    바뀌는 것은 이 구역뿐이라 이 구역만 바꾼다 — deck 서랍이 같은 이유로 같은 수법을 쓴다.
   * ⚠️ 목록이 없으면(빈 상태) 바꿀 구역도 없다.
   */
  const renderPosts = (): void => {
    const section = root.querySelector<HTMLElement>(".leaderboard-posts");
    if (!section || !data) return;
    const holder = document.createElement("div");
    holder.innerHTML = postsSection(data.posts, postsView);
    const next = holder.firstElementChild;
    if (next) section.replaceWith(next);
  };

  /** 지금 보기 기준으로 몇 쪽까지 있는지. 쪽 단추·입력칸이 모두 이 값을 본다. */
  const postsTotalPages = (): number => Math.max(1, Math.ceil((data?.posts.length ?? 0) / postsView.size));

  const goToPostsPage = (wanted: number): void => {
    const page = Math.min(Math.max(1, wanted), postsTotalPages());
    if (page === postsView.page) return;
    postsView = { ...postsView, page };
    renderPosts();
  };

  /**
   * 차트 캔버스만 다시 그리고, 확대 해제 단추의 표시 여부도 맞춘다.
   * ⚠️ renderSuccess() 를 부르면 안 된다 — 휠 한 번마다 본문 전체(요약 카드·표까지)가
   *    다시 그려져 깜빡인다. renderPosts() 와 같은 이유의 같은 수법이다.
   */
  const renderChart = (): void => {
    const canvas = root.querySelector<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data) return;
    const visibleTrends = connectedTrends(data);
    canvas.innerHTML = chart(visibleTrends, metric, data.source, cumulative, zoom);
    const pointCount = visibleTrends[0]?.points.length ?? 0;
    const { start, end } = clampZoom(zoom, pointCount);
    const resetButton = root.querySelector<HTMLElement>('[data-action="reset-zoom"]');
    if (resetButton) resetButton.hidden = end - start + 1 >= pointCount;
  };

  let chartDrag: { pointerId: number; startX: number; startZoom: ChartZoom; plotWidth: number } | undefined;

  /**
   * 스크롤로 확대·축소(커서 지점 기준), 드래그로 이동 — 시안 「날짜별 채널 추이」.
   * ⚠️ passive: false + preventDefault — 아니면 차트 위에서 휠을 굴릴 때 페이지
   *    전체가 스크롤된다. 차트에 커서를 올린 동안만 걸리므로 본문 스크롤은 그대로다.
   */
  root.addEventListener("wheel", (event) => {
    const canvas = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data) return;
    const total = connectedTrends(data)[0]?.points.length ?? 0;
    if (total <= MIN_ZOOM_SPAN) return;
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    // 커서 x 위치(0~1)를 확대 기준점으로 삼는다 — 지도 확대와 같은 감각이다.
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const span = zoom.end - zoom.start + 1;
    const factor = event.deltaY > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR;
    const nextSpan = Math.min(total, Math.max(MIN_ZOOM_SPAN, Math.round(span * factor)));
    if (nextSpan === span) return;
    const anchorIndex = zoom.start + fraction * (span - 1);
    const nextStart = Math.min(Math.max(0, Math.round(anchorIndex - fraction * (nextSpan - 1))), total - nextSpan);
    zoom = { start: nextStart, end: nextStart + nextSpan - 1 };
    renderChart();
  }, { passive: false });

  root.addEventListener("pointerdown", (event) => {
    const canvas = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data) return;
    const total = connectedTrends(data)[0]?.points.length ?? 0;
    const span = zoom.end - zoom.start + 1;
    if (span >= total) return; // 전체를 보고 있으면 옮길 곳이 없다
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    chartDrag = { pointerId: event.pointerId, startX: event.clientX, startZoom: zoom, plotWidth: rect.width };
    canvas.setPointerCapture(event.pointerId);
  });

  root.addEventListener("pointermove", (event) => {
    if (!chartDrag || event.pointerId !== chartDrag.pointerId || !data) return;
    const total = connectedTrends(data)[0]?.points.length ?? 0;
    const span = chartDrag.startZoom.end - chartDrag.startZoom.start + 1;
    const deltaX = event.clientX - chartDrag.startX;
    // 오른쪽으로 끌면(deltaX > 0) 더 이른 날짜가 보여야 한다 — 지도를 끄는 것과 같은 방향.
    const deltaPoints = Math.round((-deltaX / chartDrag.plotWidth) * span);
    const nextStart = Math.min(Math.max(0, chartDrag.startZoom.start + deltaPoints), Math.max(0, total - span));
    if (nextStart === zoom.start) return;
    zoom = { start: nextStart, end: nextStart + span - 1 };
    renderChart();
  });

  const endChartDrag = (event: PointerEvent): void => {
    if (!chartDrag || event.pointerId !== chartDrag.pointerId) return;
    chartDrag = undefined;
  };
  root.addEventListener("pointerup", endChartDrag);
  root.addEventListener("pointercancel", endChartDrag);

  /** 더블클릭으로도 전체 기간으로 돌아간다 — 리셋 단추를 못 봤어도 빠져나갈 길이 있다. */
  root.addEventListener("dblclick", (event) => {
    const canvas = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data) return;
    const full = fullZoom(connectedTrends(data)[0]?.points.length ?? 0);
    if (zoom.start === full.start && zoom.end === full.end) return;
    zoom = full;
    renderChart();
  });

  root.addEventListener("change", (event) => {
    const target = event.target instanceof HTMLSelectElement ? event.target : undefined;
    if (!target) return;

    if (target.matches("[data-posts-sort]")) {
      const sort = target.value;
      if (sort !== "date" && sort !== "likes" && sort !== "views") return;
      // ⚠️ 줄 세우는 기준이 바뀌면 첫 쪽으로 돌아간다. 3쪽에 머물면 방금 고른 1위가 안 보인다.
      postsView = { ...postsView, sort, page: 1 };
      renderPosts();
      return;
    }

    if (target.matches("[data-posts-size]")) {
      const size = Number(target.value);
      if (!POST_PAGE_SIZES.includes(size)) return;
      postsView = { ...postsView, size, page: 1 };
      renderPosts();
      return;
    }

    if (target.matches("[data-gallery-filter]")) {
      const value = target.value;
      const known = GALLERY_FILTERS.some((option) => option.id === value);
      if (!known) return;
      galleryFilter = value as PostGalleryFilter;
      renderPostGallery();
      return;
    }

    if (target.matches("[data-gallery-sort]")) {
      const value = target.value;
      if (value !== "date" && value !== "likes" && value !== "views") return;
      gallerySort = value;
      renderPostGallery();
      return;
    }

    if (!target.matches("[data-period]")) return;
    const nextPeriod = Number(target.value);
    if (!PERIOD_OPTIONS.includes(nextPeriod as typeof PERIOD_OPTIONS[number])) return;
    periodDays = nextPeriod;
    void load();
  });

  /** 모아보기 검색칸 — 시안대로 즉시 필터링한다(엔터 없이 입력할 때마다). */
  root.addEventListener("input", (event) => {
    const target = event.target instanceof HTMLInputElement ? event.target : undefined;
    if (!target?.matches("[data-gallery-query]")) return;
    galleryQuery = target.value;
    renderPostGallery();
  });

  /**
   * 쪽 번호 입력칸. ⚠️ `root` 가 아니라 **구역 안에서** 받는다고 착각하기 쉬운데,
   * 구역은 renderPosts() 가 통째로 갈아 끼우므로 거기 단 리스너는 한 번 쓰고 사라진다.
   * root 에 위임해 두면 몇 번을 다시 그려도 계속 산다.
   */
  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.matches("[data-page-input]")) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    const wanted = clampPageInput(target.value, postsTotalPages());
    // 갈 곳이 같으면 칸만 지금 쪽으로 되돌린다 — 「999」가 남으면 그 쪽에 있는 줄로 읽힌다.
    if (wanted === postsView.page) target.value = String(postsView.page);
    else goToPostsPage(wanted);
  });

  /**
   * 모아보기 모달의 ESC. <dialog> 의 기본 ESC 닫기가 없는 웹뷰를 위한 보완이다
   * (post-dialog.ts 의 bindPostDialog 와 같은 이유).
   * ⚠️ 상세가 모아보기 위에 열려 있으면 여기서는 아무 일도 하지 않는다 — 그 경우는
   *    bindPostDialog 의 ESC 처리 몫이다(상세 → 모아보기 순서로 한 단계씩 닫는다, 시안).
   */
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (root.querySelector(".leaderboard-post-dialog[open]")) return;
    closePostGallery(root);
  });

  // 배포 글 상세 다이얼로그의 닫는 길 셋(ESC · 배경 · ✕)은 post-dialog.ts 가 들고 있다.
  // 작업 홈도 같은 다이얼로그를 열기 때문에 여는 함수 옆에 배선을 두었다.
  bindPostDialog(root);

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    // <html data-screen="dashboard">까지 올라가 일반 버튼 클릭을 화면 이동으로 오인하지 않도록
    // 실제 이동 버튼으로 탐색 범위를 제한한다.
    const navigation = target.closest<HTMLElement>("button[data-screen]");
    if (navigation?.dataset.screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: navigation.dataset.screen } }));
      return;
    }

    // 쪽 단추. ⚠️ data-screen 분기보다 **뒤**에 둔다 — 그쪽이 button 을 먼저 훑는다.
    const pageButton = target.closest<HTMLElement>("button[data-page]");
    if (pageButton?.dataset.page) {
      goToPostsPage(Number(pageButton.dataset.page));
      return;
    }
    const jump = target.closest<HTMLElement>("button[data-page-jump]")?.dataset.pageJump;
    if (jump) {
      // « » 는 한 칸이 아니라 **묶음째** 건너뛴다. 1~10 을 보고 있으면 » 가 11쪽으로 간다.
      const start = pageWindowStart(postsView.page);
      goToPostsPage(jump === "forward" ? start + PAGE_WINDOW : start - PAGE_WINDOW);
      return;
    }

    const metricButton = target.closest<HTMLButtonElement>("[data-metric]");
    const selectedMetric = metricButton?.dataset.metric;
    if (selectedMetric === "views" || selectedMetric === "likes" || selectedMetric === "followers") {
      metric = selectedMetric;
      // ⚠️ 확대 범위는 유지한다 — 지표를 바꾸는 것은 "무엇을 보는가"이지 "어느 기간을
      //    보는가"가 아니다. 조회수를 6일로 좁혀 보던 중 좋아요로 바꿔도 그 6일 그대로다.
      if (data) renderSuccess(root, data, metric, cumulative, postsView, zoom);
      return;
    }

    const viewButton = target.closest<HTMLButtonElement>("[data-view]:not(:disabled)");
    const selectedView = viewButton?.dataset.view;
    if (selectedView === "daily" || selectedView === "cumulative") {
      cumulative = selectedView === "cumulative";
      if (data) renderSuccess(root, data, metric, cumulative, postsView, zoom);
      return;
    }

    const zoomResetButton = target.closest<HTMLButtonElement>('button[data-action="reset-zoom"]');
    if (zoomResetButton) {
      zoom = fullZoom(data?.trends[0]?.points.length ?? 0);
      renderChart();
      return;
    }

    const postButton = target.closest<HTMLButtonElement>("button[data-post-id]");
    const post = data?.posts.find((item) => item.id === postButton?.dataset.postId);
    if (post && postButton) {
      detailController?.abort();
      detailController = new AbortController();
      postButton.disabled = true;
      void fetchLeaderboardPost(post.id, detailController.signal)
        .then((detail) => {
          if (data) {
            data = { ...data, posts: data.posts.map((item) => item.id === detail.id ? detail : item) };
          }
          openPostDialog(root, detail);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          openPostDialog(root, {
            ...post,
            content: post.content?.trim() || "본문을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
          });
        })
        .finally(() => {
          if (postButton.isConnected) postButton.disabled = false;
        });
      return;
    }

    // 모아보기 모달의 바깥(스크림) 클릭 — post-dialog.ts 와 같은 이유로 matches 다.
    // closest 면 타일이나 검색칸을 눌러도 닫힌다(11절 함정 (7)).
    if (target.matches(".post-gallery")) {
      target.closest<HTMLDialogElement>("dialog")?.close();
      return;
    }

    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "refresh") void load();
    else if (action === "open-post-gallery") openPostGallery();
    else if (action === "close-gallery") closePostGallery(root);
  });

  window.addEventListener("promhub:post-published", () => void load());
  window.addEventListener("promhub:manage-social-accounts", (event) => {
    if (event.defaultPrevented) return;
    const candidate = (event as CustomEvent<{ accounts?: unknown }>).detail?.accounts;
    const accounts = socialAccounts(candidate);
    openAccountDialog(accounts);
    /**
     * 계정 목록을 못 받은 채로 열렸으면 이 화면이 받아 온다.
     * 이미 요청 중이면 그 결과 이벤트를 기다려 중복 호출하지 않는다.
     *
     * ⚠️ 예전에는 **성과 화면일 때만** 받아 왔다. 마이페이지의 「SNS 연결」 탭이
     *    같은 창을 열게 되면서(my-page.ts), 거기서 열면 목록이 영영 안 채워졌다 —
     *    그쪽은 계정을 받아 오는 길이 없어 이 창에 맡긴다.
     */
    const screen = document.documentElement.dataset.screen;
    if (!accounts && !data && !controller && (screen === "dashboard" || screen === "my-page")) {
      void load();
    }
  });
  /**
   * 마이페이지의 「SNS 연결」 탭이 목록을 부탁한다.
   *
   * ⚠️ 계정만 주는 서버 자리가 없어 이 화면이 받는 묶음 안에 들어 있다. 그래서 저쪽이
   *    직접 못 받고 여기에 맡긴다 — 받으면 `promhub:social-accounts-loaded` 로 함께 알린다.
   * ⚠️ 이미 받아 둔 것이 있으면 다시 부르지 않고 그것을 그대로 알린다.
   */
  window.addEventListener("promhub:social-accounts-request", () => {
    if (data) {
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-loaded", {
        detail: { accounts: data.accounts, source: "leaderboard" },
      }));
      return;
    }
    if (!controller) void load();
  });
  window.addEventListener("promhub:social-accounts-loaded", (event) => {
    if (!accountDialogPending) return;
    const candidate = (event as CustomEvent<{ accounts?: unknown }>).detail?.accounts;
    const accounts = socialAccounts(candidate);
    if (accounts) showAccountDialog(accounts);
  });
  window.addEventListener("promhub:social-accounts-failed", (event) => {
    if (!accountDialogPending) return;
    accountDialogPending = false;
    const message = (event as CustomEvent<{ message?: unknown }>).detail?.message;
    window.dispatchEvent(new CustomEvent("promhub:notice", {
      detail: {
        message: typeof message === "string" && message
          ? message
          : "SNS 계정 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      },
    }));
  });
  window.addEventListener("promhub:social-accounts-changed", () => {
    data = undefined;
    if (document.documentElement.dataset.screen === "dashboard") void load();
  });
  window.addEventListener("promhub:auth-changed", () => {
    controller?.abort();
    controller = undefined;
    detailController?.abort();
    detailController = undefined;
    data = undefined;
    closeAccountDialog();
    closePostGallery(root);
  });
  window.addEventListener("promhub:navigate", (event) => {
    const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
    closeAccountDialog();
    if (screen === "dashboard") {
      queueMicrotask(() => {
        if (document.documentElement.dataset.screen === "dashboard") void load();
      });
    }
  });
}
