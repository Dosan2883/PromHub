import { getCurrentUser } from "../auth/auth-state";

/**
 * 로그인 후 첫 화면(홍보 계정) — 3분할 셸.
 *
 * 시안   design-reference/post-login-home.html
 * 기준값 design-reference/post-login-home-baseline.md
 *
 * 1단계는 껍데기와 라우팅까지다. 레일은 실제 내용을 그리고,
 * 본문과 서랍은 높이만 시안대로 잡은 빈 자리로 둔다.
 */

type RailItem = {
  label: string;
  /** 이 화면 자신이면 screen을 비운다 — 눌러도 갈 곳이 없다. */
  screen?: string;
};

/**
 * 다섯 항목이 언제나 다 보인다. 이 화면 자체가 홍보 계정 전용이라
 * .app-nav 처럼 "홍보물 만들기·성과를 숨기는" 처리가 필요 없다.
 */
const RAIL_ITEMS: RailItem[] = [
  { label: "홈" },
  { label: "홍보물 만들기", screen: "studio" },
  { label: "피드", screen: "feed" },
  { label: "성과", screen: "dashboard" },
  { label: "관광 데이터", screen: "gallery" },
];

/** 본문에 들어올 것들. 높이는 기준값 문서 3절 그대로다. */
const BODY_SLOTS: { modifier: string; label: string; note?: string }[] = [
  { modifier: "head", label: "HEAD · 오늘 날짜 · 기간 선택 · 사진첩 열기" },
  { modifier: "summary", label: "SUMMARY", note: "요약 카드 3장 — 총 조회수 · 총 좋아요 · 총 구독자" },
  { modifier: "chart", label: "DAILY TREND", note: "날짜별 채널 추이 · 조회수/좋아요/구독자 탭" },
  { modifier: "tools", label: "AI TOOLS", note: "문구 만들기 · 카드뉴스 만들기 · 숏폼 만들기" },
  { modifier: "top", label: "TOP 3", note: "배포한 글 성과 상위 3건" },
];

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function railMarkup(): string {
  const user = getCurrentUser();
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
      <span class="deck-rail__sns-count">0 / 4 채널</span>
      <span class="deck-rail__sns-note">연결하면 성과가 채워집니다</span>
      <button class="deck-rail__sns-manage" type="button" data-screen="dashboard">계정 관리 →</button>
    </div>
    <div class="deck-rail__foot">
      <p class="deck-rail__offline" role="status">
        <span class="deck-rail__offline-dot" aria-hidden="true"></span>
        <span class="deck-rail__offline-text">오프라인 · 저장된 화면만 사용할 수 있습니다</span>
      </p>
      <!-- 계정 메뉴(로그아웃·탈퇴)는 아직 안 붙였다. 눌러도 아무 일도 없다. -->
      <button class="deck-rail__account" type="button">
        <span class="deck-rail__avatar" aria-hidden="true">${escapeHtml(initial)}</span>
        <span class="deck-rail__identity">
          ${province ? `<span class="deck-rail__province">${escapeHtml(province)}</span>` : ""}
          <span class="deck-rail__district">${escapeHtml(district)}</span>
        </span>
      </button>
    </div>`;
}

function slotMarkup(modifier: string, label: string, note?: string): string {
  return `
    <div class="deck__slot deck__slot--${modifier}">
      <span class="deck__slot-label">${escapeHtml(label)}</span>
      ${note ? `<span class="deck__slot-note">${escapeHtml(note)}</span>` : ""}
    </div>`;
}

export function mountDeck(root: HTMLElement): void {
  const render = (): void => {
    root.innerHTML = `
      <div class="deck">
        <aside class="deck__rail">${railMarkup()}</aside>
        <div class="deck__body">${BODY_SLOTS.map((s) => slotMarkup(s.modifier, s.label, s.note)).join("")}</div>
        <aside class="deck__drawer" hidden>
          ${slotMarkup("drawer", "DRAWER · 사진첩", "소재 찾기 — 관광지 검색과 사진 고르기")}
        </aside>
      </div>`;
  };

  render();
  // 로그인·로그아웃으로 계정 카드와 홍보 계정 전용 메뉴가 달라진다.
  window.addEventListener("promhub:auth-changed", render);

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const link = target?.closest<HTMLElement>("[data-screen]");
    if (!link) return;
    const screen = link.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });
}
