import { getCurrentUser } from "../auth/auth-state";
import { fetchLeaderboard } from "../leaderboard/leaderboard-api";
import { PLATFORM_MARKS } from "../leaderboard/leaderboard-metrics";
import type { SocialAccount } from "../leaderboard/types";

/**
 * 홍보 계정 전용 좌측 레일. main.ts가 마운트하는 전역 셸이라 워크스페이스(deck)와
 * 홍보물 만들기(studio) 사이를 오가도 자리를 지킨다 — 작업요청 "레일 고정 셸" 1단계.
 *
 * 원래 deck.ts 하나가 레일까지 그렸지만, 레일이 studio 화면에도 걸쳐 있어야 해서
 * deck 전용 화면 밖으로 뺐다. deck.ts는 이제 본문(요약·차트·TOP3·사진첩 서랍)만 그린다.
 *
 * 2단계에서 피드·성과·관광 데이터도 같은 레일에 합류했다 — 다섯 화면 모두
 * RAIL_SCREENS에 있어야 레일이 걸린다. 다만 좁은 폭(≤800px) 대응은 아직 이
 * 다섯 화면 전부 미룬 상태다(styles.css의 6-2단계 주석 참고).
 */

type RailItem = { label: string; screen: string };

const RAIL_ITEMS: RailItem[] = [
  { label: "워크스페이스", screen: "deck" },
  { label: "홍보물 만들기", screen: "studio" },
  { label: "피드", screen: "feed" },
  { label: "성과", screen: "dashboard" },
  { label: "관광 데이터", screen: "gallery" },
];

/** 레일이 실제로 화면에 걸쳐 있는 곳. main.ts의 CSS(`html[data-screen="…"] #app-rail`)와 같은 목록이어야 한다. */
const RAIL_SCREENS = new Set(["deck", "studio", "feed", "dashboard", "gallery"]);

type AccountsState = { kind: "idle" } | { kind: "loading" } | { kind: "ready"; accounts: SocialAccount[] } | { kind: "error" };

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function railLinksMarkup(activeScreen: string | undefined): string {
  return RAIL_ITEMS.map((item) => {
    const active = item.screen === activeScreen;
    return `<button class="deck-rail__link${active ? " deck-rail__link--active" : ""}" type="button" data-screen="${escapeHtml(item.screen)}"${active ? ' aria-current="page"' : ""}>${escapeHtml(item.label)}</button>`;
  }).join("");
}

function railMarkup(accounts: AccountsState, activeScreen: string | undefined): string {
  const user = getCurrentUser();
  const list = accounts.kind === "ready" ? accounts.accounts : [];
  const connected = list.filter((account) => account.connected).length;
  const initial = user ? [...user.name][0] ?? "·" : "·";
  // 지역이 없는 계정(가입 때 고르지 않은 경우)은 이름을 대신 보여준다.
  const province = user?.province ?? "";
  const district = user?.district ?? user?.name ?? "";

  return `
    <button class="deck-rail__brand" type="button" data-screen="home" aria-label="홈으로">
      <span class="deck-rail__mark" aria-hidden="true"></span>
      <span class="deck-rail__name">PromHub</span>
    </button>
    <nav class="deck-rail__nav" aria-label="주요 기능">${railLinksMarkup(activeScreen)}</nav>
    <div class="deck-rail__sns">
      <span class="deck-rail__sns-label">SNS 연결</span>
      <span class="deck-rail__sns-count">${connected} / ${list.length || 4} 채널</span>
      ${connected > 0
        ? `<span class="deck-rail__sns-marks">${list.filter((account) => account.connected).map((account) => `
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
      <!-- 계정 메뉴(마이페이지·로그아웃)는 아직 안 붙였다. 눌러도 아무 일도 없다 — deck.ts에서 옮긴 그대로. -->
      <button class="deck-rail__account" type="button">
        <span class="deck-rail__avatar" aria-hidden="true">${escapeHtml(initial)}</span>
        <span class="deck-rail__identity">
          ${province ? `<span class="deck-rail__province">${escapeHtml(province)}</span>` : ""}
          <span class="deck-rail__district">${escapeHtml(district)}</span>
        </span>
      </button>
    </div>`;
}

/**
 * 800px 이하에서만 보이는 상단바. 레일이 드로어로 숨으므로 여는 단추가 필요하다.
 * deck.ts의 topbarMarkup()을 그대로 옮겼다 — 좁은 폭 동작은 지금 단계에서 그대로 유지한다.
 */
function topbarMarkup(): string {
  return `
    <div class="deck-topbar">
      <div class="deck-topbar__row">
        <button class="deck-topbar__menu" type="button" data-action="rail-open" aria-label="메뉴 열기">☰</button>
        <button class="deck-topbar__brand" type="button" data-screen="home" aria-label="홈으로">
          <span class="deck-topbar__mark" aria-hidden="true"></span>
          <span class="deck-topbar__name">PromHub</span>
        </button>
      </div>
      <p class="deck-topbar__offline" role="status">
        <span class="deck-rail__offline-dot" aria-hidden="true"></span>
        <span class="deck-rail__offline-text">오프라인 · 저장된 화면만 사용할 수 있습니다</span>
      </p>
    </div>`;
}

export function mountRail(root: HTMLElement): void {
  let accounts: AccountsState = { kind: "idle" };
  let railOpen = false;
  let pending: AbortController | undefined;

  const currentScreen = (): string | undefined => document.documentElement.dataset.screen;
  const onRailScreen = (): boolean => {
    const screen = currentScreen();
    return screen !== undefined && RAIL_SCREENS.has(screen);
  };

  const render = (): void => {
    root.innerHTML = `
      ${topbarMarkup()}
      <div class="deck__scrim" data-action="rail-close" aria-hidden="true"></div>
      <aside class="deck__rail">${railMarkup(accounts, currentScreen())}</aside>`;
    document.documentElement.dataset.railOpen = String(railOpen);
  };

  // ⚠️ 마운트 시점에는 부르지 않는다 — 부팅 때는 로그인 전이라 /api/leaderboard가
  // 401을 받는다. deck.ts가 이미 쓰던 방법 그대로, 실제로 레일이 걸린 화면에
  // 들어왔을 때만 부른다. queueMicrotask로 미룬 뒤 실제 착지 화면을 다시 본다 —
  // navigate는 "요청"이고, 홍보 계정이 아니면 main.ts가 홈으로 되돌린다.
  const loadIfNeeded = async (): Promise<void> => {
    if (!onRailScreen() || accounts.kind === "loading" || accounts.kind === "ready") return;
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    accounts = { kind: "loading" };
    try {
      const data = await fetchLeaderboard(7, controller.signal);
      if (controller.signal.aborted) return;
      accounts = { kind: "ready", accounts: data.accounts };
    } catch {
      if (controller.signal.aborted) return;
      accounts = { kind: "error" };
    }
    render();
  };

  render();

  window.addEventListener("promhub:navigate", () => {
    queueMicrotask(() => {
      render();
      void loadIfNeeded();
    });
  });

  // 로그인·로그아웃으로 계정 카드와 SNS 연결 수가 함께 달라진다. 다시 받아오게
  // idle로 되돌린 뒤, 지금 레일이 걸린 화면일 때만 새로 부른다.
  window.addEventListener("promhub:auth-changed", () => {
    accounts = { kind: "idle" };
    queueMicrotask(() => {
      render();
      void loadIfNeeded();
    });
  });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest('[data-action="rail-open"]')) {
      railOpen = true;
      document.documentElement.dataset.railOpen = "true";
      return;
    }
    if (target.closest('[data-action="rail-close"]')) {
      railOpen = false;
      document.documentElement.dataset.railOpen = "false";
      return;
    }

    const link = target.closest<HTMLElement>("button[data-screen]");
    const screen = link?.dataset.screen;
    if (screen) {
      // 좁은 폭에서 레일은 덮개다. 눌러서 화면을 옮겼으면 덮개는 걷혀야 한다.
      railOpen = false;
      document.documentElement.dataset.railOpen = "false";
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !railOpen) return;
    railOpen = false;
    document.documentElement.dataset.railOpen = "false";
  });

  void loadIfNeeded();
}
