import { getCurrentUser } from "../auth/auth-state";
// 로고와 항목 아이콘 둘 다 공용 한 벌에서 가져온다 — 상단바가 같은 것을 쓴다(40절).
import { brandMark } from "../brand/brand-mark";
import { navIcon, navSvg, pickDashboardIcon, type DashboardIconName, type NavIconName } from "../nav/nav-icons";
// ⚠️ 같은 feature 안(src/features/deck/)이라 직접 가져온다. 800 을 여기 다시 적지 않으려는 것이다 —
//    숫자가 CSS 와 JS 두 곳에 있고, JS 쪽은 deck.ts 하나가 원본이다(deck.ts 의 NARROW 주석 참조).
import { NARROW } from "./deck";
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

type RailItem = { label: string; screen: string; icon: string };

/**
 * 메뉴 아이콘은 `nav/nav-icons.ts` 한 곳에서 온다 — 상단바가 같은 다섯 개를 쓴다.
 * 여기 그려 두면 두 벌이 되어 한쪽만 고쳐도 아무도 모른다(40절).
 */
const railIcon = (name: NavIconName): string => navIcon(name, "deck-rail__icon");

/**
 * ⚠️ 「홈」이 맨 위에 **다시** 들어왔다. 예전에는 로고 하나가 그 자리를 대신했는데,
 *    로고는 그림이라 「누르면 홈으로 간다」가 보이지 않았다 — 51절의 반대쪽 함정이다.
 *    로고도 그대로 홈으로 간다. 길이 둘인 것은 상단바가 이미 그렇다(로고 + 「홈」 라벨).
 * ⚠️ RAIL_SCREENS 에는 넣지 않는다. 홈은 레일이 안 걸리는 화면이고, 이 항목은
 *    **거기서 나가는** 문이다 — 넣으면 홈에도 레일이 걸린다.
 */
const RAIL_ITEMS: RailItem[] = [
  { label: "홈", screen: "home", icon: railIcon("home") },
  { label: "워크스페이스", screen: "deck", icon: railIcon("deck") },
  { label: "홍보물 만들기", screen: "studio", icon: railIcon("studio") },
  { label: "피드", screen: "feed", icon: railIcon("feed") },
  { label: "관광 데이터", screen: "gallery", icon: railIcon("gallery") },
];

/** 레일이 실제로 화면에 걸쳐 있는 곳. main.ts의 CSS(`html[data-screen="…"] #app-rail`)와 같은 목록이어야 한다. */
const RAIL_SCREENS = new Set(["deck", "studio", "feed", "dashboard", "gallery"]);

type AccountsState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready"; accounts: SocialAccount[] }
  | { kind: "error"; message: string };

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function socialAccounts(value: unknown): SocialAccount[] | undefined {
  return Array.isArray(value)
    && value.every((account) => account && typeof account === "object"
      && ["instagram", "youtube", "facebook", "x"].includes(String((account as { platform?: unknown }).platform)))
    ? value as SocialAccount[]
    : undefined;
}

/** 펼침 화살표. 열림은 CSS가 `[data-open="true"]`로 180도 돌린다. */
const CARET_ICON = navSvg('<path d="M5.5 8l4.5 4.5L14.5 8"/>', "deck-rail__icon");

type FeedScope = "mine" | "all";

/**
 * 「피드」만 하위에 내 피드·전체 피드를 접었다 펼치는 그룹으로 그린다.
 * 나머지 넷은 그대로 단일 버튼이다 — 이번 요청은 피드 하나만 다룬다.
 */
function feedGroupMarkup(item: RailItem, activeScreen: string | undefined, feedMenuOpen: boolean, feedScope: FeedScope): string {
  const onFeed = activeScreen === item.screen;
  // 화면 위치와 펼침 상태를 분리한다. 피드 화면이라는 이유로 강제로 열면 부모 단추를
  // 다시 눌러도 닫을 수 없다. 하위 항목 선택 뒤 계속 여는 처리는 클릭 분기에서 맡는다.
  const open = feedMenuOpen;
  /**
   * 펼쳐져 있으면 **하위가 활성 표시를 가져간다.**
   *
   * ⚠️ 피드는 하위 둘이 **같은 화면**(`feed`)이고 `feedScope` 로만 갈린다. 그래서 부모의
   *    `onFeed` 와 하위의 활성 조건이 **동시에 참**이 되어 흰 면 두 개가 맞닿았다 —
   *    워크스페이스는 하위가 다른 화면(`dashboard`)이라 이런 일이 없다.
   * ⚠️ 접혀 있으면 하위가 안 보이므로 부모가 받는다. 안 그러면 피드에 있는데
   *    레일 어디에도 표시가 없다.
   */
  const parentActive = onFeed && !open;
  return `
      <div class="deck-rail__group" data-group="feed" data-open="${open}">
        <button class="deck-rail__link deck-rail__link--parent${parentActive ? " deck-rail__link--active" : ""}" type="button"
          data-action="toggle-feed-menu" aria-haspopup="true" aria-expanded="${open}">
          ${item.icon}<span class="deck-rail__link-label">${escapeHtml(item.label)}</span>
          <span class="deck-rail__caret" aria-hidden="true">${CARET_ICON}</span>
        </button>
        <div class="deck-rail__submenu"${open ? "" : " inert"}>
          <div class="deck-rail__submenu-inner" role="menu">
            <button class="deck-rail__submenu-item${onFeed && feedScope === "mine" ? " deck-rail__submenu-item--active" : ""}" type="button" role="menuitem" data-feed-scope="mine">${navIcon("feed-mine", "deck-rail__subicon")}<span>내 피드</span></button>
            <button class="deck-rail__submenu-item${onFeed && feedScope === "all" ? " deck-rail__submenu-item--active" : ""}" type="button" role="menuitem" data-feed-scope="all">${navIcon("feed-all", "deck-rail__subicon")}<span>전체 피드</span></button>
          </div>
        </div>
      </div>`;
}

/**
 * 「워크스페이스」는 그 자체로 갈 수 있는 화면이라(피드와 달리) 눌렀을 때 그대로 이동해야
 * 한다. 그래서 라벨 단추는 지금처럼 data-screen 이동을 맡고, 펼치고 접는 것은 옆의
 * 작은 화살표 단추가 따로 맡는다 — 한 단추가 「이동」과 「펼치기」를 동시에 받을 수는 없다.
 */
function workspaceGroupMarkup(
  item: RailItem,
  activeScreen: string | undefined,
  workspaceMenuOpen: boolean,
  dashboardIcon: DashboardIconName,
): string {
  const onWorkspace = activeScreen === item.screen;
  const onDashboard = activeScreen === "dashboard";
  // 피드와 달리 워크스페이스·성과 화면에 있다고 저절로 펼치지 않는다 — 손으로 눌러야만 펼쳐진다.
  const open = workspaceMenuOpen;
  return `
      <div class="deck-rail__group" data-group="workspace" data-open="${open}">
        <div class="deck-rail__parent-row">
          <button class="deck-rail__link deck-rail__link--parent${onWorkspace ? " deck-rail__link--active" : ""}" type="button"
            data-screen="${escapeHtml(item.screen)}"${onWorkspace ? ' aria-current="page"' : ""}>
            ${item.icon}<span class="deck-rail__link-label">${escapeHtml(item.label)}</span>
          </button>
          <button class="deck-rail__caret-toggle" type="button" data-action="toggle-workspace-menu"
            aria-haspopup="true" aria-expanded="${open}" aria-label="워크스페이스 하위 메뉴 펼치기">
            <span class="deck-rail__caret" aria-hidden="true">${CARET_ICON}</span>
          </button>
        </div>
        <div class="deck-rail__submenu"${open ? "" : " inert"}>
          <div class="deck-rail__submenu-inner" role="menu">
            <button class="deck-rail__submenu-item${onDashboard ? " deck-rail__submenu-item--active" : ""}" type="button" role="menuitem" data-screen="dashboard">${navIcon(dashboardIcon, "deck-rail__subicon")}<span>성과</span></button>
          </div>
        </div>
      </div>`;
}

function railLinksMarkup(
  activeScreen: string | undefined,
  feedMenuOpen: boolean,
  feedScope: FeedScope,
  workspaceMenuOpen: boolean,
  dashboardIcon: DashboardIconName,
): string {
  return RAIL_ITEMS.map((item) => {
    if (item.screen === "deck") return workspaceGroupMarkup(item, activeScreen, workspaceMenuOpen, dashboardIcon);
    if (item.screen === "feed") return feedGroupMarkup(item, activeScreen, feedMenuOpen, feedScope);
    const active = item.screen === activeScreen;
    return `<button class="deck-rail__link${active ? " deck-rail__link--active" : ""}" type="button" data-screen="${escapeHtml(item.screen)}"${active ? ' aria-current="page"' : ""}>${item.icon}<span class="deck-rail__link-label">${escapeHtml(item.label)}</span></button>`;
  }).join("");
}

function railMarkup(
  accounts: AccountsState,
  activeScreen: string | undefined,
  menuOpen: boolean,
  feedMenuOpen: boolean,
  feedScope: FeedScope,
  workspaceMenuOpen: boolean,
  dashboardIcon: DashboardIconName,
): string {
  const list = accounts.kind === "ready" ? accounts.accounts : [];
  const connected = list.filter((account) => account.connected).length;
  const connectionStatus = accounts.kind === "error"
    ? `<span class="deck-rail__sns-note" data-kind="error" role="alert">${escapeHtml(accounts.message)}</span>`
    : connected > 0
      ? `<span class="deck-rail__sns-marks">${list.filter((account) => account.connected).map((account) => `
          <span class="deck-rail__sns-mark" data-platform="${escapeHtml(account.platform)}">${escapeHtml(PLATFORM_MARKS[account.platform])}</span>`).join("")}
        </span>`
      : '<span class="deck-rail__sns-note">연결하면 성과가 채워집니다</span>';

  return `
    <button class="deck-rail__brand" type="button" data-screen="home" aria-label="홈으로">
      ${brandMark("deck-rail__mark")}
      <span class="deck-rail__name">Prom<span class="deck-rail__name-hub">Hub</span></span>
    </button>
    <nav class="deck-rail__nav" aria-label="주요 기능">${railLinksMarkup(activeScreen, feedMenuOpen, feedScope, workspaceMenuOpen, dashboardIcon)}</nav>
    <div class="deck-rail__sns">
      <span class="deck-rail__sns-label">SNS 연결</span>
      <span class="deck-rail__sns-count">${accounts.kind === "error" ? "연결 확인 필요" : `${connected} / ${list.length || 4} 채널`}</span>
      ${connectionStatus}
      <button class="deck-rail__sns-manage" type="button" data-action="manage-social-accounts">계정 관리 →</button>
    </div>
    <div class="deck-rail__foot">
      <p class="deck-rail__offline" role="status">
        <span class="deck-rail__offline-dot" aria-hidden="true"></span>
        <span class="deck-rail__offline-text">오프라인 · 저장된 화면만 사용할 수 있습니다</span>
      </p>
      ${accountMenuMarkup(menuOpen)}
    </div>`;
}

/**
 * 계정 카드와 그 위로 열리는 메뉴.
 *
 * 헤더 계정 메뉴(main.ts)의 .account-menu__head · __head-name · __item 과
 * .app-nav__role-badge 를 그대로 쓴다 — 내용이 같으니 같게 보여야 한다.
 * 배지는 알약이지만 읽는 글자라 역할 행간을 쓴다(34절 (1)) — 그 클래스가 이미 그렇다.
 *
 * 배선은 둘 다 이미 있는 것에 얹는다:
 *   마이페이지 — 아래 root 클릭 위임의 button[data-screen]
 *   로그아웃   — main.ts 가 #app 에서 위임 처리하는 [data-account-action]
 *
 * ⚠️ 「회원 탈퇴」는 넣지 않는다. 팀원이 상단에서 빼고 마이페이지 안으로 옮겼다.
 *    「계정 설정」도 넣지 않는다. settings 화면에 실제 설정 기능이 없다. 결정문 41절.
 */
function accountMenuMarkup(open: boolean): string {
  const user = getCurrentUser();
  if (!user) return "";
  const initial = [...user.name][0] ?? "·";
  const province = user.province ?? "";
  const district = user.district ?? user.name;
  const roleName = "제작 계정";
  return `
      <div class="deck-rail__account-wrap" data-open="${open}">
        <div class="deck-rail__menu" role="menu"${open ? "" : " hidden"}>
          <p class="account-menu__head">
            <span class="account-menu__head-name">${escapeHtml(user.name)}</span>
            <span class="app-nav__role-badge app-nav__role-badge--${user.role}">${escapeHtml(roleName)}</span>
          </p>
          <button class="account-menu__item" type="button" role="menuitem" data-screen="my-page">마이페이지</button>
          <button class="account-menu__item" type="button" role="menuitem" data-account-action="logout">로그아웃</button>
        </div>
        <button class="deck-rail__account" type="button" data-action="account-menu"
          aria-haspopup="menu" aria-expanded="${open}">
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
        <!-- ⚠️ aria-expanded 는 여기서 false 로 시작하고 applyRail() 이 갱신한다.
             topbarMarkup 은 인자를 안 받아 railOpen 을 모른다 — 계정 메뉴가
             applyAccountMenu() 에서 속성만 손대는 것과 같은 자리다(55절 관례). -->
        <button class="deck-topbar__menu" type="button" data-action="rail-open"
          aria-expanded="false" aria-label="메뉴 열기">☰</button>
        <!-- ⚠️ 레일이 서랍으로 숨는 폭이라 이 로고가 레일 로고를 대신한다.
             같은 자리의 같은 로고이므로 같은 마크를 쓴다 — 여기만 단색 원으로 두면
             폭을 줄이는 순간 로고가 바뀐다. -->
        <button class="deck-topbar__brand" type="button" data-screen="home" aria-label="홈으로">
          ${brandMark("deck-topbar__mark")}
          <span class="deck-topbar__name">Prom<span class="deck-topbar__name-hub">Hub</span></span>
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
  // 계정 메뉴는 render() 가 통째로 다시 그려도 살아남아야 해서 여기 둔다.
  let accountMenuOpen = false;
  // 피드 하위 메뉴의 실제 펼침 상태. 현재 화면과 분리해야 부모 단추로 다시 접을 수 있다.
  let feedMenuOpen = false;
  // 마지막으로 고른 갈래. 화면이 피드일 때만 활성 표시에 쓰인다 — post-feed.ts가 실제 필터를 기억한다.
  let feedScope: "mine" | "all" = "all";
  // 워크스페이스 하위 메뉴(성과)를 손으로 펼쳤는지. 워크스페이스·성과 화면에 있는 동안은
  // 이 값과 무관하게 펼쳐 보인다 — feedMenuOpen과 같은 규칙이다.
  let workspaceMenuOpen = false;
  /**
   * 「성과」 옆에 지금 걸린 지표 아이콘.
   *
   * ⚠️ 마크업을 만들 때 뽑지 않는다. render() 는 계정을 받아 오거나 화면을 옮길 때도 도는데,
   *    거기서 뽑으면 캐럿을 건드리지 않았는데 그림이 바뀐다. **펼치는 순간에만** 다시 뽑고
   *    여기 담아 두면, 그 사이의 다시 그리기는 같은 그림을 유지한다.
   */
  let dashboardIcon: DashboardIconName = pickDashboardIcon();
  let pending: AbortController | undefined;

  const currentScreen = (): string | undefined => document.documentElement.dataset.screen;
  const onRailScreen = (): boolean => {
    const screen = currentScreen();
    return screen !== undefined && RAIL_SCREENS.has(screen);
  };

  /**
   * 레일의 여닫힘을 화면에 반영한다. **여닫는 자리는 전부 이것을 부른다.**
   *
   * ⚠️⚠️ `inert` 를 함께 붙인다. ≤800 에서 레일은 `transform: translateX(-100%)` 로만
   * 숨어(styles.css 의 ≤800 블록) **화면 밖에 칠해진 채 남는다.** 그대로 두면 안에 있는
   * 버튼 여덟이 탭 포커스를 받아 **키보드 사용자가 안 보이는 곳에 갇힌다**(실측: 400·520·800
   * 세 폭 모두 `deck-rail__brand` 가 x −297 에서 포커스를 받았다).
   *
   * ⚠️ 서랍(56절)처럼 `display: none` 으로 지우지 않는 이유가 둘이다.
   *   ① 서랍이 `none` 이어야 했던 까닭은 **높이**였다(내용 1041.4 가 본문 1002 보다 커서
   *      `.deck` 를 끌어올린다). 레일은 `position: fixed` 라 흐름에 영향이 **0**이다.
   *   ② `display` 를 `allow-discrete` 로 전환하면 **닫는 280ms 동안 포커스가 들어간다** —
   *      값이 전환이 끝난 뒤에야 넘어가기 때문이다. `inert` 는 첫 프레임부터 끊는다.
   * ⚠️ 그래서 여기서 재는 것은 「닫힘」이 아니라 **「안 닿음」**이다 —
   *    `display` 는 그대로 `flex` 이고 사각형(313×900)도 남는 것이 정상이다.
   * ⚠️ 저장소에서 `inert` 를 쓰는 **첫 자리**다.
   *
   * ⚠️⚠️ 폭이 넓어지면 반드시 떼야 한다. 넓은 폭 레일은 늘 보이는데 `inert` 가 남으면
   *    **레일 전체가 「눌러도 아무 일이 없는 자리」**가 된다(51절) — 지금 결함보다 나쁘다.
   *    그래서 아래에서 `NARROW` 의 `change` 도 듣는다.
   */
  const applyRail = (): void => {
    const rail = root.querySelector<HTMLElement>(".deck__rail");
    /**
     * ⚠️ 레일이 실제로 그려지는 화면에서만 ☰ 를 보인다.
     *
     * `.deck__rail` 은 기본이 `display: none` 이고 화면마다 켜 주는 구조인데(styles.css)
     * ☰ 는 모든 화면에 그려졌다. 그래서 레일이 없는 화면(랜딩·홈)에서 누르면
     * **막(scrim)만 화면을 덮고 메뉴는 아무것도 안 나왔다** — 어두워지기만 하고 X 로 닫는 것 말고
     * 할 수 있는 일이 없었다.
     *
     * 화면 이름 목록을 여기 또 적지 않는다. 레일 자신의 계산된 display 를 본다 —
     * 목록을 두 곳에 두면 한 곳만 바뀌었을 때 이 결함이 그대로 돌아온다.
     */
    const railUsable = Boolean(rail) && getComputedStyle(rail as HTMLElement).display !== "none";
    if (!railUsable) railOpen = false;

    document.documentElement.dataset.railOpen = String(railOpen);
    if (rail) rail.inert = NARROW.matches && !railOpen;
    const opener = root.querySelector<HTMLElement>('[data-action="rail-open"]');
    if (opener) opener.hidden = !railUsable;
    // ⚠️ ☰ 는 여닫는 패널을 여는 단추다 — 55절 관례대로 상태를 알린다.
    //    사진첩 단추 · 모델 단추 · 계정 메뉴가 이미 aria-expanded 를 쓴다.
    root.querySelector('[data-action="rail-open"]')?.setAttribute("aria-expanded", String(railOpen));
  };

  const render = (): void => {
    root.innerHTML = `
      ${topbarMarkup()}
      <div class="deck__scrim" data-action="rail-close" aria-hidden="true"></div>
      <aside class="deck__rail">${railMarkup(accounts, currentScreen(), accountMenuOpen, feedMenuOpen, feedScope, workspaceMenuOpen, dashboardIcon)}</aside>`;
    // ⚠️ innerHTML 을 갈아 끼우면 레일이 새 요소가 되어 inert 가 날아간다. 그려진 뒤 다시 붙인다.
    applyRail();
  };

  /**
   * 계정 메뉴(applyAccountMenu)와 같은 이유로 render() 를 부르지 않는다 —
   * 펼치고 접는 것은 속성만 바꾸고, 화면이 바뀔 때만 render() 가 다시 그린다.
   */
  const applyFeedMenu = (): void => {
    const group = root.querySelector<HTMLElement>('.deck-rail__group[data-group="feed"]');
    if (!group) return;
    const open = feedMenuOpen;
    group.dataset.open = String(open);
    group.querySelector('[data-action="toggle-feed-menu"]')?.setAttribute("aria-expanded", String(open));
    const submenu = group.querySelector<HTMLElement>(".deck-rail__submenu");
    if (submenu) submenu.inert = !open;
  };

  /** applyFeedMenu와 같은 이유로 render()를 부르지 않는다 — 워크스페이스 그룹판이다. */
  const applyWorkspaceMenu = (): void => {
    const group = root.querySelector<HTMLElement>('.deck-rail__group[data-group="workspace"]');
    if (!group) return;
    const open = workspaceMenuOpen;
    group.dataset.open = String(open);
    group.querySelector('[data-action="toggle-workspace-menu"]')?.setAttribute("aria-expanded", String(open));
    const submenu = group.querySelector<HTMLElement>(".deck-rail__submenu");
    if (submenu) submenu.inert = !open;
    // ⚠️ 여기서 다시 그리지 않으므로 새로 뽑은 아이콘을 손으로 밀어 넣는다.
    //    누른 것은 캐럿이고 바꾸는 것은 그 아래 「성과」라, 눌린 요소가 떨어져 나갈 걱정이 없다.
    const icon = group.querySelector('[data-screen="dashboard"] .deck-rail__subicon');
    if (icon) icon.outerHTML = navIcon(dashboardIcon, "deck-rail__subicon");
  };

  /**
   * ⚠️ 여닫기는 render() 를 부르지 않는다. render() 는 root.innerHTML 을 통째로 갈아
   * 끼우므로, 토글할 때 다시 그리면 방금 누른 요소가 DOM 에서 떨어져 나가 아래
   * 바깥 클릭 판정(closest)이 떨어진 가지를 훑게 된다. 헤더 계정 메뉴(main.ts)와
   * 같이 속성만 손대고, 상태는 accountMenuOpen 에 둬 render() 가 다시 반영한다.
   */
  const applyAccountMenu = (): void => {
    const wrap = root.querySelector<HTMLElement>(".deck-rail__account-wrap");
    if (!wrap) return;
    wrap.dataset.open = String(accountMenuOpen);
    wrap.querySelector(".deck-rail__account")?.setAttribute("aria-expanded", String(accountMenuOpen));
    const panel = wrap.querySelector<HTMLElement>(".deck-rail__menu");
    if (panel) panel.hidden = !accountMenuOpen;
  };

  const closeAccountMenu = (): void => {
    if (!accountMenuOpen) return;
    accountMenuOpen = false;
    applyAccountMenu();
  };

  // ⚠️ 마운트 시점에는 부르지 않는다 — 부팅 때는 로그인 전이라 /api/leaderboard가
  // 401을 받는다. deck.ts가 이미 쓰던 방법 그대로, 실제로 레일이 걸린 화면에
  // 들어왔을 때만 부른다. queueMicrotask로 미룬 뒤 실제 착지 화면을 다시 본다 —
  // navigate는 "요청"이고, 홍보 계정이 아니면 main.ts가 홈으로 되돌린다.
  const loadIfNeeded = async (): Promise<void> => {
    // 성과 화면은 leaderboard가 같은 응답을 이미 가져온다. 레일까지 따로 요청하면
    // 화면 진입마다 /api/leaderboard가 두 번 호출된다.
    if (!onRailScreen() || currentScreen() === "dashboard" || accounts.kind === "loading" || accounts.kind === "ready") return;
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    accounts = { kind: "loading" };
    try {
      const data = await fetchLeaderboard(7, controller.signal);
      if (controller.signal.aborted) return;
      accounts = { kind: "ready", accounts: data.accounts };
      render();
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-loaded", {
        detail: { accounts: data.accounts, source: "rail" },
      }));
      return;
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error && error.message
        ? error.message
        : "SNS 연결 상태를 불러오지 못했습니다.";
      accounts = { kind: "error", message };
      render();
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-failed", {
        detail: { message, source: "rail" },
      }));
    }
  };

  render();

  window.addEventListener("promhub:navigate", () => {
    // 메뉴 항목이 화면을 옮기는 것이라 옮긴 뒤에도 떠 있으면 안 된다. 레일은 공용이라
    // 화면이 바뀌어도 남는다 — 헤더 메뉴도 showScreen() 에서 같이 닫는다.
    accountMenuOpen = false;
    // 화면을 옮길 때는 접는다. 하위 피드 항목을 고른 경우에만 클릭 분기가 이동 뒤 다시 연다.
    feedMenuOpen = false;
    workspaceMenuOpen = false;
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

  window.addEventListener("promhub:social-accounts-changed", () => {
    accounts = { kind: "idle" };
    queueMicrotask(() => {
      render();
      void loadIfNeeded();
    });
  });

  window.addEventListener("promhub:social-accounts-loaded", (event) => {
    const detail = (event as CustomEvent<{ accounts?: unknown; source?: unknown }>).detail;
    if (detail?.source === "rail") return;
    const loadedAccounts = socialAccounts(detail?.accounts);
    if (!loadedAccounts) return;
    accounts = { kind: "ready", accounts: loadedAccounts };
    render();
  });

  window.addEventListener("promhub:social-accounts-failed", (event) => {
    const detail = (event as CustomEvent<{ message?: unknown; source?: unknown }>).detail;
    if (detail?.source === "rail") return;
    accounts = {
      kind: "error",
      message: typeof detail?.message === "string" && detail.message
        ? detail.message
        : "SNS 연결 상태를 불러오지 못했습니다.",
    };
    render();
  });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest('[data-action="account-menu"]')) {
      accountMenuOpen = !accountMenuOpen;
      applyAccountMenu();
      if (accountMenuOpen) root.querySelector<HTMLElement>(".account-menu__item")?.focus();
      return;
    }

    if (target.closest('[data-action="toggle-feed-menu"]')) {
      feedMenuOpen = !feedMenuOpen;
      applyFeedMenu();
      return;
    }

    if (target.closest('[data-action="toggle-workspace-menu"]')) {
      workspaceMenuOpen = !workspaceMenuOpen;
      // 펼칠 때만 다시 뽑는다. 접을 때도 뽑으면 안 보이는 사이에 바뀌어, 다시 펼쳤을 때
      // 「두 번 건너뛴」 것처럼 보인다.
      if (workspaceMenuOpen) dashboardIcon = pickDashboardIcon(dashboardIcon);
      applyWorkspaceMenu();
      return;
    }

    // 라벨 단추 자체를 눌러도 하위 메뉴가 펼쳐진다 — 화살표까지 따로 안 눌러도 된다.
    // ⚠️ 아래 범용 button[data-screen] 처리에 맡기면 안 된다: 그게 쏘는 promhub:navigate를
    // 이 파일 자신의 리스너가 받아 workspaceMenuOpen을 도로 false로 되돌리기 때문이다
    // (다른 화면으로 옮길 때 손으로 펼친 메뉴를 접는 그 규칙에 이 클릭도 걸린다).
    // 그래서 이동을 직접 보내고, 리스너가 끝난 다음 다시 켠다 — 여기서 return한다.
    if (target.closest('.deck-rail__parent-row button[data-screen="deck"]')) {
      railOpen = false;
      applyRail();
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "deck" } }));
      workspaceMenuOpen = true;
      return;
    }

    // 하위 항목(성과)도 같은 함정이 있다 — 눌러서 옮기면 그 navigate가 스스로 펼침을 접는다.
    if (target.closest('.deck-rail__submenu button[data-screen="dashboard"]')) {
      railOpen = false;
      applyRail();
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "dashboard" } }));
      workspaceMenuOpen = true;
      return;
    }

    const feedScopeButton = target.closest<HTMLElement>("button[data-feed-scope]");
    if (feedScopeButton) {
      const scope = feedScopeButton.dataset.feedScope === "mine" ? "mine" : "all";
      // 내 피드는 계정이 있어야 뜻이 있다 — 스튜디오와 같은 방식으로 로그인 화면으로 보낸다.
      if (scope === "mine" && !getCurrentUser()) {
        railOpen = false;
        applyRail();
        window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "login" } }));
        window.dispatchEvent(new CustomEvent("promhub:notice", { detail: { message: "내 피드는 로그인한 뒤 볼 수 있습니다." } }));
        return;
      }
      feedScope = scope;
      railOpen = false;
      applyRail();
      window.dispatchEvent(new CustomEvent("promhub:feed-scope-selected", { detail: { scope } }));
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "feed" } }));
      // navigate 리스너가 모든 화면 이동 메뉴를 닫은 뒤, 하위 항목 선택이라는 의도만 복원한다.
      // 따라서 내 피드·전체 피드를 눌렀을 때는 열려 있고 부모 피드를 다시 누르면 닫힌다.
      feedMenuOpen = true;
      applyFeedMenu();
      return;
    }

    if (target.closest('[data-action="rail-open"]')) {
      railOpen = true;
      applyRail();
      return;
    }
    if (target.closest('[data-action="rail-close"]')) {
      railOpen = false;
      applyRail();
      return;
    }
    if (target.closest('[data-action="manage-social-accounts"]')) {
      railOpen = false;
      applyRail();
      window.dispatchEvent(new CustomEvent("promhub:manage-social-accounts", {
        detail: accounts.kind === "ready" ? { accounts: accounts.accounts } : {},
        cancelable: true,
      }));
      if (accounts.kind === "error") accounts = { kind: "idle" };
      void loadIfNeeded();
      return;
    }

    const link = target.closest<HTMLElement>("button[data-screen]");
    const screen = link?.dataset.screen;
    if (screen) {
      // 좁은 폭에서 레일은 덮개다. 눌러서 화면을 옮겼으면 덮개는 걷혀야 한다.
      railOpen = false;
      applyRail();
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
    }
  });

  // 바깥을 누르면 닫는다 — 헤더 계정 메뉴와 같은 방식이다.
  // 감싸개 안(카드·항목)은 위 위임이 이미 처리했으므로 여기서 건드리지 않는다.
  document.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (target?.closest(".deck-rail__account-wrap")) return;
    closeAccountMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    // 덮고 있는 쪽부터 걷는다 — 계정 메뉴가 레일 위에 뜬다(31절 서랍·레일 순서와 같다).
    if (accountMenuOpen) { closeAccountMenu(); return; }
    if (!railOpen) return;
    railOpen = false;
    applyRail();
  });

  /**
   * ⚠️ 폭이 경계를 넘나들 때 `inert` 를 다시 맞춘다.
   * 넓어지는 쪽이 특히 중요하다 — 보이는 레일에 `inert` 가 남으면 레일 전체가
   * 「눌러도 아무 일이 없는 자리」가 된다(51절).
   * ⚠️ `NARROW` 는 `deck.ts` 것을 그대로 쓴다. 800 을 JS 에 한 벌 더 만들지 않는다.
   */
  NARROW.addEventListener("change", applyRail);

  void loadIfNeeded();
}
