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

const PERIOD_OPTIONS = [7, 14, 30] as const;
const METRICS: { id: LeaderboardMetric; label: string }[] = [
  { id: "views", label: "조회수" },
  { id: "likes", label: "좋아요" },
  { id: "followers", label: "구독자" },
];

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
};

const PLATFORM_MARKS: Record<SocialPlatform, string> = {
  instagram: "IG",
  youtube: "YT",
  facebook: "FB",
  x: "X",
};

const numberFormatter = new Intl.NumberFormat("ko-KR");
const compactFormatter = new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 });
const dateFormatter = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric" });
const fullDateFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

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

function formatDate(value: string, formatter = dateFormatter): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : formatter.format(date);
}

function platformMark(platform: SocialPlatform): string {
  return `<span class="leaderboard-platform__mark" data-platform="${platform}" aria-hidden="true">${PLATFORM_MARKS[platform]}</span>`;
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

function changeText(value: number): string {
  if (value === 0) return "변화 없음";
  return `${value > 0 ? "+" : ""}${value.toLocaleString("ko-KR")}%`;
}

function sumTrend(trends: SocialTrend[], metric: LeaderboardMetric): number {
  if (metric === "followers") {
    return trends.reduce((sum, trend) => sum + (trend.points.at(-1)?.followers ?? 0), 0);
  }
  return trends.reduce((sum, trend) => sum + trend.points.reduce((subtotal, point) => subtotal + point[metric], 0), 0);
}

function trendChange(trends: SocialTrend[], metric: LeaderboardMetric): number {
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

function summaryCards(trends: SocialTrend[], source: LeaderboardData["source"]): string {
  const cards: { metric: LeaderboardMetric; label: string; note: string }[] = [
    { metric: "views", label: "총 조회수", note: "선택 기간 합계" },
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
          <strong class="leaderboard-summary__value">${numberFormatter.format(sumTrend(trends, card.metric))}${source === "demo" ? '<span class="leaderboard-summary__demo">예시</span>' : ""}</strong>
          <span class="leaderboard-summary__note">${card.note} · 이전 기간 대비</span>
        </article>`;
  }).join("");
}

function metricTabs(activeMetric: LeaderboardMetric): string {
  return METRICS.map((metric) => `
          <button class="leaderboard-chart__tab" type="button" data-metric="${metric.id}" aria-pressed="${metric.id === activeMetric}">${metric.label}</button>`).join("");
}

function chart(trends: SocialTrend[], metric: LeaderboardMetric, source: LeaderboardData["source"]): string {
  const width = 920;
  const height = 300;
  const padding = { top: 24, right: 22, bottom: 38, left: 62 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const values = trends.flatMap((trend) => trend.points.map((point) => point[metric]));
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
    const points = trend.points.map((point, index) => `${xFor(index, trend.points.length).toFixed(1)},${yFor(point[metric]).toFixed(1)}`).join(" ");
    const last = trend.points.at(-1);
    const lastIndex = trend.points.length - 1;
    return `
            <polyline class="leaderboard-chart__line" data-platform="${trend.platform}" points="${points}" />
            ${last ? `<circle class="leaderboard-chart__dot" data-platform="${trend.platform}" cx="${xFor(lastIndex, trend.points.length)}" cy="${yFor(last[metric])}" r="4.5" />` : ""}`;
  }).join("");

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
        <svg class="leaderboard-chart__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="SNS별 일자별 ${escapeHtml(metricLabel)} 추이${source === "demo" ? " (예시 데이터)" : ""}">
          ${gridRows}${watermark}${dateLabels}${lines}
        </svg>`;
}

function legend(trends: SocialTrend[]): string {
  return trends.map((trend) => `
          <span class="leaderboard-legend__item">
            <span class="leaderboard-legend__line" data-platform="${trend.platform}" aria-hidden="true"></span>
            ${escapeHtml(PLATFORM_LABELS[trend.platform])}
          </span>`).join("");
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
                </span>
              </button>
            </td>
            <td><span class="leaderboard-post__platforms" aria-label="배포 채널">${badges}</span></td>
            <td class="leaderboard-post__number">${numberFormatter.format(post.views)}</td>
            <td class="leaderboard-post__number">${numberFormatter.format(post.likes)}</td>
          </tr>`;
}

function openPostDialog(root: HTMLElement, post: DeployedPostMetric): void {
  root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog")?.remove();
  const imageUrl = safeMediaUrl(post.imageUrl);
  const videoUrl = safeMediaUrl(post.videoUrl);
  const platformBadges = post.platforms.map((platform) => `
        <span class="leaderboard-post-dialog__platform" data-platform="${platform}">
          ${PLATFORM_MARKS[platform]} · ${escapeHtml(PLATFORM_LABELS[platform])}
        </span>`).join("");
  const dialog = document.createElement("dialog");
  dialog.className = "leaderboard-post-dialog";
  dialog.innerHTML = `
    <article class="leaderboard-post-dialog__card" aria-labelledby="leaderboard-post-dialog-title">
      <header class="leaderboard-post-dialog__head">
        <div>
          <p class="leaderboard-eyebrow">PUBLISHED CONTENT</p>
          <h2 id="leaderboard-post-dialog-title">${escapeHtml(post.title)}</h2>
          <p class="leaderboard-post-dialog__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt, fullDateFormatter))}</p>
        </div>
        <button class="leaderboard-post-dialog__close" type="button" data-action="close-post" aria-label="배포 글 상세 닫기">✕</button>
      </header>
      <div class="leaderboard-post-dialog__platforms" aria-label="배포 채널">${platformBadges}</div>
      <div class="leaderboard-post-dialog__metrics" aria-label="게시물 성과">
        <span><small>조회수</small><strong>${numberFormatter.format(post.views)}</strong></span>
        <span><small>좋아요</small><strong>${numberFormatter.format(post.likes)}</strong></span>
      </div>
      <div class="leaderboard-post-dialog__body" data-has-media="${Boolean(imageUrl || videoUrl)}">
        ${imageUrl ? `<img class="leaderboard-post-dialog__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" />` : ""}
        ${videoUrl ? `<video class="leaderboard-post-dialog__video" src="${escapeHtml(videoUrl)}" controls preload="metadata" playsinline></video>` : ""}
        <section class="leaderboard-post-dialog__copy" aria-labelledby="leaderboard-post-dialog-copy-title">
          <p class="leaderboard-post-dialog__copy-label" id="leaderboard-post-dialog-copy-title">본문</p>
          <p class="leaderboard-post-dialog__content">${escapeHtml(post.content?.trim() || "본문이 비어 있습니다.")}</p>
        </section>
      </div>
      <p class="leaderboard-post-dialog__hint">ESC를 누르거나 바깥 영역을 눌러 닫을 수 있습니다.</p>
    </article>`;
  root.append(dialog);
  dialog.showModal();
}

function postsSection(posts: DeployedPostMetric[]): string {
  if (posts.length === 0) {
    return `
      <section class="leaderboard-posts" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><p class="leaderboard-eyebrow">PUBLISHED CONTENT</p><h2 id="leaderboard-posts-title">배포한 글</h2></div>
        </div>
        <div class="leaderboard-posts__empty" role="status">
          <strong>아직 배포한 홍보물이 없습니다</strong>
          <span>홍보물을 만들고 채널을 선택해 배포하면 게시물별 성과가 여기에 쌓입니다.</span>
          <button type="button" data-screen="studio">첫 홍보물 만들기</button>
        </div>
      </section>`;
  }

  return `
      <section class="leaderboard-posts" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><p class="leaderboard-eyebrow">PUBLISHED CONTENT</p><h2 id="leaderboard-posts-title">배포한 글</h2></div>
          <span class="leaderboard-section__count">${numberFormatter.format(posts.length)}건</span>
        </div>
        <div class="leaderboard-posts__table-wrap">
          <table class="leaderboard-posts__table">
            <caption class="leaderboard-posts__caption">배포한 채널과 시각은 실제 기록입니다. 조회수·좋아요는 예시 값입니다.</caption>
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
          <div><p class="leaderboard-eyebrow">SOCIAL ACCOUNTS</p><h2>SNS 계정 관리</h2></div>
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
            <button type="button" data-account-platform="${account.platform}" data-account-action="${account.connected ? "disconnect" : "connect"}"${account.configured ? "" : " disabled"}>${account.connected ? "연결 해제" : account.configured ? "연결" : "설정 필요"}</button>
          </article>`).join("")}
        </div>
      </div>
    </dialog>`;
}

function renderSuccess(root: HTMLElement, data: LeaderboardData, metric: LeaderboardMetric): void {
  const connected = new Set(data.accounts.filter((account) => account.connected).map((account) => account.platform));
  const visibleTrends = data.trends.filter((trend) => connected.has(trend.platform));
  root.innerHTML = `
    <main class="leaderboard" aria-labelledby="leaderboard-title">
      <header class="leaderboard-head">
        <div>
          <p class="leaderboard-eyebrow">PERFORMANCE LEADERBOARD</p>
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

      <section class="leaderboard-summary" aria-label="성과 요약">${summaryCards(visibleTrends, data.source)}
      </section>

      <section class="leaderboard-chart" aria-labelledby="leaderboard-chart-title">
        <div class="leaderboard-chart__head">
          <div>
            <p class="leaderboard-eyebrow">DAILY TREND</p>
            <h2 id="leaderboard-chart-title">날짜별 채널 추이</h2>
          </div>
          <div class="leaderboard-chart__tabs" role="group" aria-label="그래프 지표">${metricTabs(metric)}</div>
        </div>
        <div class="leaderboard-legend">${legend(visibleTrends)}</div>
        <div class="leaderboard-chart__canvas">${chart(visibleTrends, metric, data.source)}</div>
      </section>

      ${postsSection(data.posts)}
      ${accountDialog(data.accounts)}
    </main>`;
}

function renderLoading(root: HTMLElement): void {
  root.innerHTML = `
    <main class="leaderboard leaderboard--loading" aria-busy="true" aria-labelledby="leaderboard-loading-title">
      <p class="leaderboard-eyebrow">PERFORMANCE LEADERBOARD</p>
      <h1 id="leaderboard-loading-title">성과 데이터를 모으고 있습니다</h1>
      <div class="leaderboard-skeleton" role="status" aria-live="polite">
        <span></span><span></span><span></span><span class="leaderboard-skeleton__chart"></span>
      </div>
    </main>`;
}

function renderError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  root.innerHTML = `
    <main class="leaderboard">
      <section class="leaderboard-error" role="alert">
        <p class="leaderboard-eyebrow">CONNECTION ERROR</p>
        <h1>성과 데이터를 불러오지 못했습니다</h1>
        <p>${escapeHtml(message)}</p>
        <button type="button" data-action="refresh">다시 시도</button>
      </section>
    </main>`;
}

export function mountLeaderboard(root: HTMLElement): void {
  let periodDays = 14;
  let metric: LeaderboardMetric = "views";
  let data: LeaderboardData | undefined;
  let controller: AbortController | undefined;
  let detailController: AbortController | undefined;

  const load = async (): Promise<void> => {
    controller?.abort();
    controller = new AbortController();
    renderLoading(root);
    try {
      const fetched = await fetchLeaderboard(periodDays, controller.signal);
      data = fetched;
      renderSuccess(root, data, metric);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      renderError(root, error);
    }
  };

  root.addEventListener("change", (event) => {
    const target = event.target instanceof HTMLSelectElement ? event.target : undefined;
    if (!target?.matches("[data-period]")) return;
    const nextPeriod = Number(target.value);
    if (!PERIOD_OPTIONS.includes(nextPeriod as typeof PERIOD_OPTIONS[number])) return;
    periodDays = nextPeriod;
    void load();
  });

  // 일부 앱 WebView는 <dialog>의 기본 ESC 닫기를 제공하지 않아 명시적으로 보완한다.
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const dialog = root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog[open]");
    if (dialog) dialog.close();
  });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.matches(".leaderboard-post-dialog")) {
      target.closest<HTMLDialogElement>("dialog")?.close();
      return;
    }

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
      if (data) renderSuccess(root, data, metric);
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

    const accountButton = target.closest<HTMLButtonElement>("[data-account-platform]");
    const platform = accountButton?.dataset.accountPlatform;
    if (data && (platform === "instagram" || platform === "youtube" || platform === "facebook" || platform === "x")) {
      const action = accountButton?.dataset.accountAction;
      if (!accountButton || (action !== "connect" && action !== "disconnect")) return;
      accountButton.disabled = true;
      void (async () => {
        try {
          if (action === "disconnect") {
            await disconnectSocialAccount(platform);
            await load();
            root.querySelector<HTMLDialogElement>(".leaderboard-connect")?.showModal();
            return;
          }
          const authorizationUrl = new URL(await beginSocialConnection(platform));
          if (authorizationUrl.protocol !== "https:") throw new Error("SNS 인증 주소가 안전하지 않습니다.");
          window.location.assign(authorizationUrl.href);
        } catch (error) {
          window.dispatchEvent(new CustomEvent("promhub:notice", {
            detail: { message: error instanceof Error ? error.message : "SNS 연결을 처리하지 못했습니다." },
          }));
          if (accountButton.isConnected) accountButton.disabled = false;
        }
      })();
      return;
    }

    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "refresh") void load();
    if (action === "manage-accounts") root.querySelector<HTMLDialogElement>(".leaderboard-connect")?.showModal();
    if (action === "close-accounts") root.querySelector<HTMLDialogElement>(".leaderboard-connect")?.close();
    if (action === "close-post") root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog")?.close();
  });

  window.addEventListener("promhub:post-published", () => void load());
  window.addEventListener("promhub:navigate", (event) => {
    const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
    if (screen === "dashboard") {
      queueMicrotask(() => {
        if (document.documentElement.dataset.screen === "dashboard") void load();
      });
    }
  });
}
