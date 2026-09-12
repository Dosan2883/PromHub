import {
  beginSocialConnection,
  disconnectSocialAccount,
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
import { bindPostDialog, closePostDialog, openPostDialog } from "./post-dialog";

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

function accountStrip(accounts: SocialAccount[]): string {
  return accounts.map((account) => `
          <span class="leaderboard-account" data-connected="${account.connected}">
            ${platformMark(account.platform)}
            <span class="leaderboard-account__copy">
              <span class="leaderboard-account__name">${escapeHtml(account.name)}</span>
              <span class="leaderboard-account__state">${account.connected
                ? escapeHtml(account.handle)
                : account.configured ? "연결 안 됨" : "설정 필요"}</span>
            </span>
          </span>`).join("");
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

function chart(trends: SocialTrend[], metric: LeaderboardMetric, source: LeaderboardData["source"], cumulative: boolean): string {
  const width = 920;
  const height = 300;
  const padding = { top: 24, right: 22, bottom: 38, left: 62 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const showCumulative = cumulative && metric !== "followers";
  const seriesFor = (points: SocialTrend["points"]): number[] => {
    const raw = points.map((point) => point[metric]);
    return showCumulative ? cumulativeSum(raw) : raw;
  };
  // 채널이 둘 이상 연결됐을 때만 종합선을 그린다 — 하나뿐이면 그 채널 선과 그대로 겹친다.
  // 누적 종합은 "일별 종합을 누적한 값" = "채널별 누적을 더한 값"이라 순서를 바꿔도 같다.
  const rawTotals = trends.length > 1 ? dailyTotals(trends, metric) : undefined;
  const totals = rawTotals ? (showCumulative ? cumulativeSum(rawTotals) : rawTotals) : undefined;
  const values = trends.flatMap((trend) => seriesFor(trend.points)).concat(totals ?? []);
  if (values.length === 0) {
    return '<div class="leaderboard-chart__empty" role="status">연결된 SNS 계정이 없습니다. 계정을 연결하면 추이가 표시됩니다.</div>';
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const minimum = metric === "followers" ? Math.floor(rawMin * 0.98) : 0;
  const maximum = Math.max(minimum + 1, Math.ceil(rawMax * 1.08));
  const range = maximum - minimum;
  const yFor = (value: number): number => padding.top + plotHeight - ((value - minimum) / range) * plotHeight;
  const xFor = (index: number, count: number): number => padding.left + (count <= 1 ? 0 : (index / (count - 1)) * plotWidth);
  const gridRows = Array.from({ length: 5 }, (_, index) => {
    const ratio = index / 4;
    const y = padding.top + ratio * plotHeight;
    const value = maximum - range * ratio;
    return `<g class="leaderboard-chart__grid"><line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" /><text x="${padding.left - 12}" y="${y + 4}" text-anchor="end">${escapeHtml(compactFormatter.format(value))}</text></g>`;
  }).join("");

  const datePoints = trends[0]?.points ?? [];
  const dateLabels = datePoints.map((point, index) => {
    const show = index === 0 || index === datePoints.length - 1 || index === Math.floor((datePoints.length - 1) / 2);
    return show ? `<text class="leaderboard-chart__date" x="${xFor(index, datePoints.length)}" y="${height - 10}" text-anchor="${index === 0 ? "start" : index === datePoints.length - 1 ? "end" : "middle"}">${escapeHtml(formatDate(point.date))}</text>` : "";
  }).join("");

  const lines = trends.map((trend) => {
    const series = seriesFor(trend.points);
    const points = series.map((value, index) => `${xFor(index, series.length).toFixed(1)},${yFor(value).toFixed(1)}`).join(" ");
    const last = series.at(-1);
    const lastIndex = series.length - 1;
    return `
            <polyline class="leaderboard-chart__line" data-platform="${trend.platform}" points="${points}" />
            ${last !== undefined ? `<circle class="leaderboard-chart__dot" data-platform="${trend.platform}" cx="${xFor(lastIndex, series.length)}" cy="${yFor(last)}" r="4.5" />` : ""}`;
  }).join("");

  // 종합선 — 채널별 선 위에 점선으로 겹쳐 그린다. 색이 없어(data-platform 미지정)
  // 기본값인 --ink 를 그대로 쓰고, 점선만 줘서 "이건 합계"라는 게 선 자체로 구분된다.
  const totalLine = totals ? `
            <polyline class="leaderboard-chart__line leaderboard-chart__line--total" points="${totals.map((value, index) => `${xFor(index, totals.length).toFixed(1)},${yFor(value).toFixed(1)}`).join(" ")}" />
            <circle class="leaderboard-chart__dot leaderboard-chart__line--total" cx="${xFor(totals.length - 1, totals.length)}" cy="${yFor(totals.at(-1) ?? 0)}" r="4.5" />` : "";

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
          ${gridRows}${watermark}${dateLabels}${lines}${totalLine}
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
  const badges = post.platforms.map((platform) => `
                <span class="leaderboard-post__platform" data-platform="${platform}" title="${escapeHtml(PLATFORM_LABELS[platform])}">${PLATFORM_MARKS[platform]}</span>`).join("");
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

function postsSection(posts: DeployedPostMetric[]): string {
  if (posts.length === 0) {
    return `
      <section class="leaderboard-posts" aria-labelledby="leaderboard-posts-title">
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

  return `
      <section class="leaderboard-posts" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><h2 id="leaderboard-posts-title">배포한 글</h2></div>
          <span class="leaderboard-section__count">${numberFormatter.format(posts.length)}건</span>
        </div>
        <div class="leaderboard-posts__table-wrap">
          <table class="leaderboard-posts__table">
            <caption class="leaderboard-posts__caption">${escapeHtml(caption)}</caption>
            <thead><tr><th scope="col">홍보물</th><th scope="col">채널</th><th scope="col">조회수</th><th scope="col">좋아요</th></tr></thead>
            <tbody>${posts.map(postRow).join("")}
            </tbody>
          </table>
        </div>
      </section>`;
}

function accountDialog(accounts: SocialAccount[]): string {
  const configuredCount = accounts.filter((account) => account.configured).length;
  return `
    <dialog class="leaderboard-connect">
      <div class="leaderboard-connect__body">
        <header class="leaderboard-connect__head">
          <div><h2>SNS 계정 관리</h2></div>
          <button class="leaderboard-connect__close" type="button" data-action="close-accounts" aria-label="닫기">✕</button>
        </header>
        <p class="leaderboard-connect__notice">${configuredCount > 0
          ? "연결을 누르면 각 SNS의 공식 로그인·동의 화면으로 이동합니다. 액세스 토큰은 암호화되어 서버에만 저장됩니다."
          : "서버에 SNS OAuth 환경변수를 설정하면 실제 계정을 연결할 수 있습니다. 필요한 값은 프로젝트 README를 확인해 주세요."}</p>
        <div class="leaderboard-connect__list">${accounts.map((account) => `
          <article class="leaderboard-connect__account" data-connected="${account.connected}" data-configured="${account.configured}">
            ${platformMark(account.platform)}
            <span class="leaderboard-connect__identity">
              <strong>${escapeHtml(account.name)}</strong>
              <span>${account.connected
                ? escapeHtml(account.handle)
                : escapeHtml(account.statusMessage ?? (account.configured ? "연결된 계정 없음" : "서버 설정 필요"))}</span>
            </span>
            <button type="button" data-account-platform="${escapeHtml(account.platform)}" data-account-action="${account.connected ? "disconnect" : "connect"}"${account.configured ? "" : " disabled"}>${account.connected ? "연결 해제" : account.configured ? "연결" : "설정 필요"}</button>
          </article>`).join("")}
        </div>
      </div>
    </dialog>`;
}

function renderSuccess(root: HTMLElement, data: LeaderboardData, metric: LeaderboardMetric, cumulative: boolean): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  const connected = new Set(data.accounts.filter((account) => account.connected).map((account) => account.platform));
  const visibleTrends = data.trends.filter((trend) => connected.has(trend.platform));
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
            : "<strong>연결된 SNS 계정이 없습니다.</strong> 계정 관리에서 실제 계정을 연결하면 성과가 표시됩니다."
          : "<strong>예시 데이터로 보는 화면입니다.</strong> 실제 계정 연동 전에도 그래프와 게시물 성과 흐름을 확인할 수 있습니다."}</span>
      </aside>

      <section class="leaderboard-accounts" aria-label="SNS 연결 계정">
        <div class="leaderboard-accounts__list">${accountStrip(data.accounts)}</div>
        <button class="leaderboard-accounts__manage" type="button" data-action="manage-accounts">계정 관리</button>
      </section>

      <section class="leaderboard-summary" aria-label="성과 요약">${summaryCards(data, visibleTrends)}
      </section>

      <section class="leaderboard-chart" aria-labelledby="leaderboard-chart-title">
        <div class="leaderboard-chart__head">
          <div>
            <h2 id="leaderboard-chart-title">날짜별 채널 추이</h2>
          </div>
          <div class="leaderboard-chart__controls">
            <div class="leaderboard-chart__tabs" role="group" aria-label="그래프 지표">${metricTabs(metric)}</div>
            <div class="leaderboard-chart__tabs leaderboard-chart__tabs--view" role="group" aria-label="그래프 보기 방식">${viewTabs(metric, cumulative)}</div>
          </div>
        </div>
        <div class="leaderboard-legend">${legend(visibleTrends)}</div>
        <div class="leaderboard-chart__canvas">${chart(visibleTrends, metric, data.source, cumulative)}</div>
      </section>

      ${postsSection(data.posts)}
    </main>`;
}

function renderLoading(root: HTMLElement): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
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
  let data: LeaderboardData | undefined;
  let controller: AbortController | undefined;
  let detailController: AbortController | undefined;
  let accountDialogElement: HTMLDialogElement | undefined;
  let accountDialogPending = false;

  const closeAccountDialog = (): void => {
    accountDialogPending = false;
    const dialog = accountDialogElement;
    accountDialogElement = undefined;
    if (!dialog) return;
    if (dialog.open) dialog.close();
    dialog.remove();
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
      renderSuccess(root, data, metric, cumulative);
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

      const accountButton = target.closest<HTMLButtonElement>("[data-account-platform]");
      const platform = accountButton?.dataset.accountPlatform;
      if (!accountButton || (platform !== "instagram" && platform !== "youtube" && platform !== "facebook" && platform !== "x")) return;
      const action = accountButton.dataset.accountAction;
      if (action !== "connect" && action !== "disconnect") return;
      accountButton.disabled = true;
      void (async () => {
        try {
          if (action === "disconnect") {
            await disconnectSocialAccount(platform);
            closeAccountDialog();
            accountDialogPending = true;
            data = undefined;
            window.dispatchEvent(new CustomEvent("promhub:social-accounts-changed"));
            return;
          }
          const authorizationUrl = new URL(await beginSocialConnection(platform));
          if (authorizationUrl.protocol !== "https:") throw new Error("SNS 인증 주소가 안전하지 않습니다.");
          window.dispatchEvent(new CustomEvent("promhub:social-oauth-starting", {
            detail: { returnScreen: document.documentElement.dataset.screen },
          }));
          window.location.assign(authorizationUrl.href);
        } catch (error) {
          window.dispatchEvent(new CustomEvent("promhub:notice", {
            detail: { message: error instanceof Error ? error.message : "SNS 연결을 처리하지 못했습니다." },
          }));
          if (accountButton.isConnected) accountButton.disabled = false;
        }
      })();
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

  root.addEventListener("change", (event) => {
    const target = event.target instanceof HTMLSelectElement ? event.target : undefined;
    if (!target?.matches("[data-period]")) return;
    const nextPeriod = Number(target.value);
    if (!PERIOD_OPTIONS.includes(nextPeriod as typeof PERIOD_OPTIONS[number])) return;
    periodDays = nextPeriod;
    void load();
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

    const metricButton = target.closest<HTMLButtonElement>("[data-metric]");
    const selectedMetric = metricButton?.dataset.metric;
    if (selectedMetric === "views" || selectedMetric === "likes" || selectedMetric === "followers") {
      metric = selectedMetric;
      if (data) renderSuccess(root, data, metric, cumulative);
      return;
    }

    const viewButton = target.closest<HTMLButtonElement>("[data-view]:not(:disabled)");
    const selectedView = viewButton?.dataset.view;
    if (selectedView === "daily" || selectedView === "cumulative") {
      cumulative = selectedView === "cumulative";
      if (data) renderSuccess(root, data, metric, cumulative);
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

    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "refresh") void load();
    if (action === "manage-accounts") openAccountDialog(data?.accounts);
  });

  window.addEventListener("promhub:post-published", () => void load());
  window.addEventListener("promhub:manage-social-accounts", (event) => {
    if (event.defaultPrevented) return;
    const candidate = (event as CustomEvent<{ accounts?: unknown }>).detail?.accounts;
    const accounts = socialAccounts(candidate);
    openAccountDialog(accounts);
    // 성과 화면의 직전 요청이 실패한 뒤 다시 누른 경우에는 이 화면이 재시도를 맡는다.
    // 이미 요청 중이면 그 결과 이벤트를 기다려 중복 호출하지 않는다.
    if (!accounts && !data && !controller && document.documentElement.dataset.screen === "dashboard") {
      void load();
    }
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
