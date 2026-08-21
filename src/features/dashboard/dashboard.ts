import { fetchDashboardStats } from "./dashboard-api";
import type { DashboardStats } from "./types";

const numberFormatter = new Intl.NumberFormat("ko-KR");

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

function trendChart(stats: DashboardStats): string {
  const max = Math.max(...stats.trend.map((point) => point.views), 1);
  return `
      <div class="dashboard-trend" role="img" aria-label="최근 ${stats.trend.length}일 노출 추이">${stats.trend.map((point) => `
        <div class="dashboard-trend__col">
          <span class="dashboard-trend__bar" style="height: ${Math.round((point.views / max) * 100)}%"></span>
          <span class="dashboard-trend__label">${escapeHtml(point.label)}</span>
        </div>`).join("")}
      </div>`;
}

function channelList(stats: DashboardStats): string {
  const max = Math.max(...stats.channels.map((channel) => channel.views), 1);
  return `
      <div class="dashboard-channels">${stats.channels.map((channel) => `
        <article class="dashboard-channel" data-tone="${channel.tone}">
          <span class="dashboard-channel__name">${escapeHtml(channel.name)}</span>
          <span class="dashboard-channel__track"><span class="dashboard-channel__fill" style="width: ${Math.round((channel.views / max) * 100)}%"></span></span>
          <span class="dashboard-channel__meta">게시 ${channel.posts}건 · 노출 ${formatNumber(channel.views)} · 참여율 ${channel.engagementRate}%</span>
        </article>`).join("")}
      </div>`;
}

function renderStats(root: HTMLElement, stats: DashboardStats): void {
  if (stats.totalPosts === 0) {
    root.innerHTML = `
      <section class="dashboard-empty">
        <p class="dashboard-empty__title">아직 쌓인 성과 데이터가 없습니다</p>
        <p class="dashboard-empty__hint">홍보물을 만들어 배포하면 채널별 노출과 반응이 여기에 모입니다.</p>
        <button class="dashboard-empty__cta" type="button" data-screen="studio">홍보물 만들기</button>
      </section>`;
    return;
  }

  root.innerHTML = `
    <section class="dashboard" aria-labelledby="dashboard-title">
      <header class="dashboard-head">
        <div class="dashboard-head__id">
          <h1 class="dashboard-head__title" id="dashboard-title">성과 대시보드</h1>
          <p class="dashboard-head__note">최근 7일 기준 · 모의 데이터입니다. 실제 채널 연동 전까지 예시 수치를 보여줍니다.</p>
        </div>
        <button class="refresh-button" type="button">새로고침</button>
      </header>

      <div class="dashboard-stats">
        <article class="dashboard-stat">
          <span class="dashboard-stat__label">저장된 홍보물</span>
          <strong class="dashboard-stat__value">${formatNumber(stats.totalPosts)}개</strong>
        </article>
        <article class="dashboard-stat">
          <span class="dashboard-stat__label">누적 노출</span>
          <strong class="dashboard-stat__value">${formatNumber(stats.totalViews)}</strong>
        </article>
        <article class="dashboard-stat">
          <span class="dashboard-stat__label">평균 참여율</span>
          <strong class="dashboard-stat__value">${stats.averageEngagementRate}%</strong>
        </article>
      </div>

      <section class="dashboard-panel">
        <h2 class="dashboard-panel__title">일별 노출 추이</h2>
        ${trendChart(stats)}
      </section>

      <section class="dashboard-panel">
        <h2 class="dashboard-panel__title">채널별 성과</h2>
        ${channelList(stats)}
      </section>

      <section class="dashboard-panel dashboard-top">
        <h2 class="dashboard-panel__title">최고 성과 홍보물</h2>
        <p class="dashboard-top__title">${escapeHtml(stats.topPost.title)}</p>
        <p class="dashboard-top__meta">${escapeHtml(stats.topPost.channel)} · 노출 ${formatNumber(stats.topPost.views)}</p>
      </section>
    </section>`;
}

function renderError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  root.innerHTML = `
    <section class="notice" role="alert">
      <p class="notice__label">CONNECTION ERROR</p>
      <h1 class="notice__title">성과 데이터를 불러올 수 없습니다</h1>
      <p>${escapeHtml(message)}</p>
      <button class="refresh-button" type="button">다시 시도</button>
    </section>`;
}

export function mountDashboard(root: HTMLElement): void {
  const load = async (): Promise<void> => {
    root.innerHTML = '<p class="loading" role="status">성과 데이터를 불러오는 중…</p>';
    try {
      const stats = await fetchDashboardStats();
      renderStats(root, stats);
      // 홈 화면의 미니 리더보드가 같은 수치를 다시 요청하지 않도록, 성공 시점에 한 번 브로드캐스트한다.
      window.dispatchEvent(new CustomEvent("promhub:dashboard-stats", { detail: stats }));
    } catch (error) {
      renderError(root, error);
    }
  };

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest(".refresh-button")) {
      void load();
      return;
    }

    const screen = target.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });

  void load();
}
