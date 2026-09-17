import { PLATFORM_LABELS, formatDate, fullDateFormatter, numberFormatter } from "./leaderboard-metrics";
import { platformLogoMarkup } from "./platform-icons";
import type { DeployedPostMetric, SocialPlatform } from "./types";

/**
 * 배포한 글 상세 다이얼로그.
 *
 * 성과 화면(leaderboard.ts)과 작업 홈(deck.ts)이 함께 쓴다. leaderboard-metrics.ts 가
 * 계산을 공유하는 것과 같은 방식이다 — 기능끼리 직접 import 하지 않고 공유 모듈을 둔다.
 *
 * ⚠️ 열기와 닫기를 한 파일에 둔 이유: 원래 닫는 길 셋이 mountLeaderboard 의 root 위임에
 *    흩어져 있어 다이얼로그가 자기를 닫는 법을 몰랐다. 그래서 다른 화면에서 열면 열리기만
 *    하고 안 닫혔다. 여는 함수 옆에 배선을 두어 자기 완결형으로 만든다.
 *
 * ⚠️ 클래스 이름은 leaderboard-post-dialog 그대로다. 이름을 바꾸면 styles.css 의
 *    선택자 30개를 함께 옮겨야 하는데, 이 커밋의 목적은 동작 변화 0 이다.
 *    다행히 그 선택자들은 조상을 타지 않아(#leaderboard-root 참조 0건) 어느 화면에서 열든 먹는다.
 *
 * ⚠️ escapeHtml · safeMediaUrl 은 여기에 제 것을 둔다. 기능마다 제 것을 두는 것이
 *    이 저장소의 방식이다(escapeHtml 10벌 · safeMediaUrl 4벌). 반대로 fullDateFormatter 는
 *    leaderboard-metrics.ts 에서 가져온다 — 날짜 모양이 두 벌이 되면 표와 다이얼로그가 갈린다.
 */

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

/** 이미지·영상 주소로 형식을 가른다 — deck.ts 의 postKindLabel 과 같은 규칙(제 것을 둔다). */
function postKindLabel(post: DeployedPostMetric): string | undefined {
  if (post.videoUrl) return "숏폼";
  if (post.imageUrl) return "카드뉴스";
  return undefined;
}

/**
 * 배포 후 일별 조회수 미니 차트 — 시안 「홍보물 상세」하단.
 *
 * ⚠️ post.dailyViews 는 상세를 열 때만 서버가 붙인다(leaderboard-routes.ts). 실측
 *    스냅샷이 없으면(대부분의 예시 글) 아예 없는 필드다 — 없는 값을 지어내지 않고
 *    "아직 쌓인 기록이 없습니다"로 빈 상태를 보여 준다(deck.ts summaryCardMarkup 과
 *    같은 원칙).
 */
function dailyViewsMarkup(dailyViews: DeployedPostMetric["dailyViews"]): string {
  if (!dailyViews || dailyViews.length === 0) {
    return `
      <section class="leaderboard-post-dialog__spark" aria-label="배포 후 일별 조회수">
        <div class="leaderboard-post-dialog__spark-head"><h3>배포 후 조회수 추이</h3></div>
        <p class="leaderboard-post-dialog__spark-empty">아직 쌓인 일별 기록이 없습니다. SNS 계정이 연결되면 다음 날부터 하루씩 쌓입니다.</p>
      </section>`;
  }

  const width = 300;
  const height = 96;
  const plotTop = 8;
  const plotBottom = 88;
  const plotHeight = plotBottom - plotTop;
  const count = dailyViews.length;
  const xFor = (index: number): number => count <= 1 ? width / 2 : (index / (count - 1)) * width;
  const maxViews = Math.max(1, ...dailyViews.map((point) => point.views));
  const yFor = (value: number): number => plotBottom - (value / maxViews) * plotHeight;

  const linePoints = dailyViews.map((point, index) => `${xFor(index).toFixed(1)},${yFor(point.views).toFixed(1)}`).join(" ");
  const areaPoints = `${xFor(0).toFixed(1)},${plotBottom} ${linePoints} ${xFor(count - 1).toFixed(1)},${plotBottom}`;

  let peakIndex = 0;
  dailyViews.forEach((point, index) => { if (point.views > dailyViews[peakIndex]!.views) peakIndex = index; });
  const peak = dailyViews[peakIndex]!;

  return `
      <section class="leaderboard-post-dialog__spark" aria-label="배포 후 일별 조회수">
        <div class="leaderboard-post-dialog__spark-head">
          <h3>배포 후 조회수 추이</h3>
          <span>배포 후 ${count}일 · 일별</span>
        </div>
        <div class="leaderboard-post-dialog__spark-plot" data-spark-plot>
          <svg class="leaderboard-post-dialog__spark-svg" data-spark-svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img"
            aria-label="배포 후 ${count}일간 일별 조회수 추이 · 최고 D+${peakIndex} ${numberFormatter.format(peak.views)}회">
            <line class="leaderboard-post-dialog__spark-grid" x1="0" x2="${width}" y1="8" y2="8" />
            <line class="leaderboard-post-dialog__spark-grid" x1="0" x2="${width}" y1="48" y2="48" />
            <line class="leaderboard-post-dialog__spark-base" x1="0" x2="${width}" y1="${plotBottom}" y2="${plotBottom}" />
            <polygon class="leaderboard-post-dialog__spark-area" points="${areaPoints}" />
            <polyline class="leaderboard-post-dialog__spark-line" data-spark-line points="${linePoints}" />
            <circle class="leaderboard-post-dialog__spark-peak" cx="${xFor(peakIndex).toFixed(1)}" cy="${yFor(peak.views).toFixed(1)}" r="4" />
            <g class="leaderboard-post-dialog__spark-cursor" data-spark-cursor>
              <line x1="0" x2="0" y1="${plotTop}" y2="${plotBottom}" />
              <circle cx="0" cy="0" r="4" />
            </g>
          </svg>
          <div class="leaderboard-post-dialog__spark-tip" data-spark-tip hidden role="status">
            <p class="leaderboard-post-dialog__spark-tip-day" data-spark-tip-day></p>
            <p class="leaderboard-post-dialog__spark-tip-value" data-spark-tip-value></p>
          </div>
        </div>
        <div class="leaderboard-post-dialog__spark-axis" aria-hidden="true">
          <span>D+0</span>
          <span>최고 D+${peakIndex}(${numberFormatter.format(peak.views)})</span>
          <span>D+${count - 1}</span>
        </div>
      </section>`;
}

/**
 * 미니 차트 위 마우스 호버 — 세로 가이드선 + 점 + 툴팁(시안 「홍보물 상세」).
 * ⚠️ 이 다이얼로그는 openPostDialog 가 열 때마다 새로 만든다(root.append 한 벌뿐이다).
 *    deck.ts 의 옛 차트 커서와 달리 "다시 그릴 때 리스너가 사라진다" 걱정이 없어
 *    요소에 직접 건다 — 다이얼로그가 닫히면 요소째 버려지므로 따로 뗄 필요도 없다.
 */
function bindDailyViewsHover(dialog: HTMLElement, dailyViews: DeployedPostMetric["dailyViews"]): void {
  const plot = dialog.querySelector<HTMLElement>("[data-spark-plot]");
  const svg = plot?.querySelector<SVGSVGElement>("[data-spark-svg]");
  const line = svg?.querySelector<SVGPolylineElement>("[data-spark-line]");
  const cursor = svg?.querySelector<SVGGElement>("[data-spark-cursor]");
  const tip = plot?.querySelector<HTMLElement>("[data-spark-tip]");
  if (!plot || !svg || !line || !cursor || !tip || !dailyViews || line.points.numberOfItems === 0) return;

  const hide = (): void => {
    cursor.removeAttribute("data-open");
    tip.hidden = true;
  };

  const move = (clientX: number): void => {
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const probe = svg.createSVGPoint();
    probe.x = clientX;
    probe.y = 0;
    const userX = probe.matrixTransform(ctm.inverse()).x;

    let index = 0;
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < line.points.numberOfItems; i += 1) {
      const gap = Math.abs(line.points.getItem(i).x - userX);
      if (gap < best) { best = gap; index = i; }
    }
    const point = line.points.getItem(index);
    cursor.querySelector("line")?.setAttribute("x1", String(point.x));
    cursor.querySelector("line")?.setAttribute("x2", String(point.x));
    cursor.querySelector("circle")?.setAttribute("cx", String(point.x));
    cursor.querySelector("circle")?.setAttribute("cy", String(point.y));
    cursor.setAttribute("data-open", "true");

    const daily = dailyViews[index];
    const dayLabel = tip.querySelector<HTMLElement>("[data-spark-tip-day]");
    const valueLabel = tip.querySelector<HTMLElement>("[data-spark-tip-value]");
    if (dayLabel) dayLabel.textContent = `D+${index}`;
    if (valueLabel && daily) valueLabel.textContent = `${numberFormatter.format(daily.views)}회`;

    // 자리 — 기준선 x 에 맞추되, 62% 를 넘으면 왼쪽으로 뒤집는다(시안).
    const plotRect = plot.getBoundingClientRect();
    const anchor = svg.createSVGPoint();
    anchor.x = point.x;
    anchor.y = 0;
    const screenX = anchor.matrixTransform(ctm).x - plotRect.left;
    const flip = plotRect.width > 0 && screenX / plotRect.width > 0.62;
    tip.hidden = false;
    tip.style.left = flip ? "" : `${screenX}px`;
    tip.style.right = flip ? `${Math.max(0, plotRect.width - screenX)}px` : "";
    tip.classList.toggle("leaderboard-post-dialog__spark-tip--flip", flip);
  };

  plot.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    move(event.clientX);
  });
  plot.addEventListener("pointerdown", (event) => move(event.clientX));
  plot.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    hide();
  });
}

/** 글 하나를 모달로 띄운다. 앞서 뜬 것이 있으면 지우고 새로 만든다. */
export function openPostDialog(root: HTMLElement, post: DeployedPostMetric): void {
  root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog")?.remove();
  const imageUrl = safeMediaUrl(post.imageUrl);
  const videoUrl = safeMediaUrl(post.videoUrl);
  /**
   * 실제로 올라간 게시물로 가는 고리.
   *
   * ⚠️ 주소는 **서버가 배포할 때 받아 둔 것**이다(인스타는 permalink 조회, X·유튜브는 조립).
   *    화면이 id 로 주소를 만들지 않는다 — 인스타 미디어 id 로는 공개 주소를 만들 수 없다.
   * ⚠️ safeMediaUrl 로 한 번 거른다. 저장된 값이라도 화면이 그대로 믿고 href 에 넣지 않는다
   *    (javascript: 같은 것이 들어오면 누르는 순간 실행된다).
   * ⚠️ target="_blank" 에는 rel="noopener" 를 함께 단다 — 없으면 열린 쪽이 이 창을 조종할 수 있다.
   */
  const remoteLinks = (post.links ?? [])
    .map((link) => ({ platform: link.platform, url: safeMediaUrl(link.url) }))
    .filter((link): link is { platform: SocialPlatform; url: string } => Boolean(link.url));
  const platformBadges = post.platforms.map((platform) => {
    const link = remoteLinks.find((item) => item.platform === platform);
    // ⚠️ 실제 브랜드 로고(platform-icons.ts)로 바꿨다 — IG·YT·FB·X 약자 대신
    //    다른 화면(모아보기 타일·배포한 글 표)과 같은 로고를 쓴다.
    const label = `${platformLogoMarkup(platform, 16)} ${escapeHtml(PLATFORM_LABELS[platform])}`;
    // 주소가 있으면 배지 자체를 고리로 만든다 — 누를 곳을 따로 늘리지 않는다.
    return link
      ? `
        <a class="leaderboard-post-dialog__platform" data-platform="${platform}"
          href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"
          aria-label="${escapeHtml(PLATFORM_LABELS[platform])}에 올린 게시물 새 창에서 열기">${label} <span aria-hidden="true">↗</span></a>`
      : `
        <span class="leaderboard-post-dialog__platform" data-platform="${platform}">${label}</span>`;
  }).join("");
  const dialog = document.createElement("dialog");
  dialog.className = "leaderboard-post-dialog";
  dialog.innerHTML = `
    <article class="leaderboard-post-dialog__card" aria-labelledby="leaderboard-post-dialog-title">
      <header class="leaderboard-post-dialog__head">
        <div>
          <h2 id="leaderboard-post-dialog-title">${escapeHtml(post.title)}</h2>
          <p class="leaderboard-post-dialog__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt, fullDateFormatter))}${postKindLabel(post) ? ` · ${escapeHtml(postKindLabel(post)!)}` : ""} · ${post.metricsSource === "measured" ? "SNS 실측 성과" : "예시 성과"}</p>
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
      ${dailyViewsMarkup(post.dailyViews)}
      <p class="leaderboard-post-dialog__hint">ESC를 누르거나 바깥 영역을 눌러 닫을 수 있습니다.</p>
    </article>`;
  root.append(dialog);
  bindDailyViewsHover(dialog, post.dailyViews);
  dialog.showModal();
}

/**
 * 열린 것이 있으면 닫는다. **다시 그리기 전에** 부른다.
 *
 * ⚠️ render() 가 root.innerHTML 을 갈아 끼우면 열린 다이얼로그가 말없이 사라진다.
 *    두 화면 다 그렇다 — deck 은 폭 800 경계·auth-changed·model-changed 셋에서,
 *    성과는 post-published 에서(renderLoading 이 400ms 안에 지운다).
 *
 * ⚠️ 되살리지 않고 닫는 쪽을 골랐다. 되살리려면 어느 글이었는지 기억했다가 상세를
 *    다시 받아야 하고 연타 대응(detailPending)까지 얽힌다. 창을 크게 바꾸면 창이
 *    닫히는 것은 사용자에게도 납득이 된다.
 *
 * ⚠️ 열린 것이 없을 때도 이 함수가 돈다(작업 홈은 뜰 때마다 render() 가 돈다).
 *    그때 아무 일도 없어야 한다 — [open] 으로 좁히고 ?. 로 받는다.
 */
export function closePostDialog(root: HTMLElement): void {
  root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog[open]")?.close();
}

/**
 * 닫는 길 셋을 root 에 건다. openPostDialog 을 쓰는 화면은 마운트할 때 한 번 부른다.
 *
 * 다이얼로그가 render() 마다 새로 만들어지므로 요소가 아니라 root 에 위임한다.
 */
export function bindPostDialog(root: HTMLElement): void {
  // 일부 앱 WebView는 <dialog>의 기본 ESC 닫기를 제공하지 않아 명시적으로 보완한다.
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const dialog = root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog[open]");
    if (dialog) dialog.close();
  });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    // ⚠️ matches 다. closest 로 바꾸면 본문이나 이미지를 눌러도 닫힌다 —
    //    "바깥을 눌렀나"는 그 요소 자신이 배경인지를 묻는 것이다. 11절 함정 (7).
    if (target.matches(".leaderboard-post-dialog")) {
      target.closest<HTMLDialogElement>("dialog")?.close();
      return;
    }

    // ⚠️ 반대로 여기는 closest 다. ✕ 안에 아이콘 같은 자식이 생기면
    //    matches 로는 안 걸린다. 옮겨 오기 전 방식을 그대로 지킨다.
    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "close-post") root.querySelector<HTMLDialogElement>(".leaderboard-post-dialog")?.close();
  });
}
