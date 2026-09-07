import "./styles.css";
import { mountAuth } from "./features/auth/auth";
import { logout, withdraw } from "./features/auth/auth-api";
import { getCurrentUser, initAuthState, setCurrentUser } from "./features/auth/auth-state";
import { mountContentStudio } from "./features/content-studio/content-studio";
import { mountDeck } from "./features/deck/deck";
import { mountRail } from "./features/deck/rail";
import { mountGallery } from "./features/gallery/gallery";
import { mountHome } from "./features/home/home";
import { mountLanding } from "./features/landing/landing";
import { mountLeaderboard } from "./features/leaderboard/leaderboard";
import { mountMobileApp } from "./features/mobile-app/mobile-app";
import { mountPostFeed } from "./features/post-feed/post-feed";
import { mountSettings } from "./features/settings/settings";
import { mountMyPage } from "./features/my-page/my-page";

type Screen =
  | "landing" | "home" | "deck" | "studio" | "feed" | "gallery" | "dashboard"
  | "shortform" | "photos" | "settings" | "my-page" | "login";

type NavItem = {
  label: string;
  /** 이동할 화면. 없으면 준비 중 안내만 띄운다. */
  screen?: Screen;
};

const NAV_ITEMS: NavItem[] = [
  { label: "홈", screen: "home" },
  { label: "워크스페이스", screen: "deck" },
  { label: "홍보물 만들기", screen: "studio" },
  { label: "피드", screen: "feed" },
  { label: "관광 데이터", screen: "gallery" },
];

/** 네이티브 앱 전용 하단 탭바. 글/숏폼/사진첩은 같은 피드를 모드만 바꿔서 보여준다. */
const APP_TAB_ITEMS: NavItem[] = [
  { label: "글", screen: "feed" },
  { label: "숏폼", screen: "shortform" },
  { label: "사진첩", screen: "photos" },
  { label: "설정", screen: "settings" },
];

const SCREEN_TITLES: Record<Screen, string> = {
  landing: "PromHub | 관광 홍보물 통합 스튜디오",
  home: "PromHub | 관광 홍보물 통합 스튜디오",
  deck: "PromHub | 내 채널 현황",
  studio: "홍보물 만들기 | PromHub",
  feed: "홍보물 피드 | PromHub",
  gallery: "관광 데이터 사진첩 | PromHub",
  dashboard: "성과 리더보드 | PromHub",
  shortform: "숏폼 모아보기 | PromHub",
  photos: "사진첩 | PromHub",
  settings: "설정 | PromHub",
  "my-page": "마이페이지 | PromHub",
  login: "로그인 | PromHub",
};

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

/**
 * window.confirm()은 이 앱이 내장 브라우저 안에서 열릴 때 자동으로 취소 처리되어
 * 버튼이 아예 안 눌리는 것처럼 보인다. 화면 안에 직접 그리는 확인창으로 대신한다.
 */
/**
 * 탈퇴 확인 창. 세션만으로 지우게 두면 자리를 비운 사이 남이 계정을 없앨 수 있어
 * 비밀번호를 다시 받는다. 비밀번호를 바꾸는 것보다 무거운 일이다.
 *
 * 틀렸을 때 창을 닫아 버리면 처음부터 다시 열어야 하므로, 창 안에서 다시 받는다.
 */
function withdrawDialog(onConfirm: (username: string, password: string) => Promise<void>): void {
  const dialog = document.createElement("dialog");
  dialog.className = "confirm-dialog";
  dialog.innerHTML = `
      <form class="confirm-dialog__body">
        <p class="confirm-dialog__message">정말 회원탈퇴 하시겠어요? 계정은 삭제되고 되돌릴 수 없습니다. 그동안 만든 홍보물은 지워지지 않고, 제작자를 알아볼 수 없도록 처리한 뒤 남습니다.</p>
        <label class="my-page-field">
          <span class="my-page-field__label">아이디</span>
          <input class="my-page-field__input" type="text" name="username" autocomplete="username" required />
        </label>
        <label class="my-page-field">
          <span class="my-page-field__label">비밀번호</span>
          <input class="my-page-field__input" type="password" name="password" autocomplete="current-password" required />
        </label>
        <p class="my-page-status" data-status="withdraw" hidden role="status"></p>
        <div class="confirm-dialog__actions">
          <button type="button" class="confirm-dialog__cancel" data-action="close">취소</button>
          <button type="submit" class="confirm-dialog__confirm">탈퇴하기</button>
        </div>
      </form>`;

  const form = dialog.querySelector<HTMLFormElement>("form")!;
  const submit = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const status = dialog.querySelector<HTMLElement>('[data-status="withdraw"]')!;

  dialog.querySelector('[data-action="close"]')?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const username = String(data.get("username") ?? "");
    const password = String(data.get("password") ?? "");
    submit.disabled = true;
    status.hidden = true;
    try {
      await onConfirm(username, password);
      dialog.close();
    } catch (error) {
      status.textContent = error instanceof Error && error.message ? error.message : "탈퇴하지 못했습니다.";
      status.dataset.kind = "error";
      status.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  document.body.append(dialog);
  dialog.showModal();
}

function navItem(item: NavItem): string {
  return `
        <button
          class="app-nav__link ${item.screen ? "" : "app-nav__link--preparing"}"
          type="button"
          ${item.screen ? `data-screen="${escapeHtml(item.screen)}"` : `data-notice="${escapeHtml(item.label)}" aria-disabled="true"`}>${escapeHtml(item.label)}</button>`;
}

/** 네이티브 앱 전용 하단 탭바 항목. 준비 중 개념 없이 4개 화면만 오간다. */
function tabBarItem(item: NavItem): string {
  return `
        <button class="app-tabbar__item" type="button" data-screen="${escapeHtml(item.screen ?? "")}">
          <span class="app-tabbar__dot" aria-hidden="true"></span>
          <span class="app-tabbar__label">${escapeHtml(item.label)}</span>
        </button>`;
}

const application = document.querySelector<HTMLElement>("#app");

if (!application) {
  throw new Error("Application root was not found.");
}

application.innerHTML = `
  <header class="app-nav">
    <div class="app-nav__inner">
      <button class="app-nav__menu-toggle" type="button" aria-expanded="false" aria-controls="app-nav-links" aria-label="메뉴 열기">
        <span class="app-nav__menu-bar" aria-hidden="true"></span>
        <span class="app-nav__menu-bar" aria-hidden="true"></span>
        <span class="app-nav__menu-bar" aria-hidden="true"></span>
      </button>
      <button class="app-nav__brand" type="button" data-screen="home" aria-label="홈으로">
        <span class="app-nav__mark" aria-hidden="true"></span>
        <span class="app-nav__name">PromHub</span>
      </button>
      <nav class="app-nav__links" id="app-nav-links" aria-label="주요 기능">
        <div class="app-nav__links-inner">${NAV_ITEMS.map(navItem).join("")}
        </div>
      </nav>
      <div class="app-nav__actions">
        <span class="app-nav__auth"></span>
      </div>
    </div>
  </header>
  <p class="app-notice" role="status" hidden></p>
  <nav class="app-menu" data-open="false" aria-label="더 보기">
    <div class="app-menu__auth"></div>
    <button class="app-menu__link" type="button" data-screen="home">홈</button>
    <button class="app-menu__link" type="button" data-screen="studio">홍보물 만들기</button>
    <button class="app-menu__link" type="button" data-screen="dashboard">성과</button>
    <button class="app-menu__link" type="button" data-screen="gallery">관광 데이터</button>
  </nav>
  <div id="app-rail-root"></div>
  <div class="screen" id="deck-screen" tabindex="-1" hidden>
    <div id="deck-root"></div>
  </div>
  <div class="screen" id="landing-screen" tabindex="-1" hidden>
    <div id="landing-root"></div>
  </div>
  <div class="screen" id="home-screen" tabindex="-1">
    <div id="home-root"></div>
  </div>
  <div class="screen" id="studio-screen" tabindex="-1" hidden>
    <div id="content-studio-root"></div>
  </div>
  <div class="screen" id="feed-screen" tabindex="-1" hidden>
    <div id="post-feed-root"></div>
  </div>
  <div class="screen" id="gallery-screen" tabindex="-1" hidden>
    <div id="gallery-root"></div>
  </div>
  <div class="screen" id="dashboard-screen" tabindex="-1" hidden>
    <div id="leaderboard-root"></div>
  </div>
  <div class="screen" id="shortform-screen" tabindex="-1" hidden>
    <div id="shortform-root"></div>
  </div>
  <div class="screen" id="photos-screen" tabindex="-1" hidden>
    <div id="photos-root"></div>
  </div>
  <div class="screen" id="settings-screen" tabindex="-1" hidden>
    <div id="settings-root"></div>
  </div>
  <div class="screen" id="my-page-screen" tabindex="-1" hidden>
    <div id="my-page-root"></div>
  </div>
  <div class="screen" id="login-screen" tabindex="-1" hidden>
    <div id="auth-root"></div>
  </div>
  <nav class="app-tabbar" aria-label="주요 기능">${APP_TAB_ITEMS.map(tabBarItem).join("")}
  </nav>`;

const deckScreen = document.querySelector<HTMLElement>("#deck-screen");
const homeScreen = document.querySelector<HTMLElement>("#home-screen");
const studioScreen = document.querySelector<HTMLElement>("#studio-screen");
const feedScreen = document.querySelector<HTMLElement>("#feed-screen");
const galleryScreen = document.querySelector<HTMLElement>("#gallery-screen");
const dashboardScreen = document.querySelector<HTMLElement>("#dashboard-screen");
const shortformScreen = document.querySelector<HTMLElement>("#shortform-screen");
const photosScreen = document.querySelector<HTMLElement>("#photos-screen");
const settingsScreen = document.querySelector<HTMLElement>("#settings-screen");
const myPageScreen = document.querySelector<HTMLElement>("#my-page-screen");
const loginScreen = document.querySelector<HTMLElement>("#login-screen");
const landingScreen = document.querySelector<HTMLElement>("#landing-screen");
const landingRoot = document.querySelector<HTMLElement>("#landing-root");
const deckRoot = document.querySelector<HTMLElement>("#deck-root");
const appRailRoot = document.querySelector<HTMLElement>("#app-rail-root");
const homeRoot = document.querySelector<HTMLElement>("#home-root");
const contentStudioRoot = document.querySelector<HTMLElement>("#content-studio-root");
const postFeedRoot = document.querySelector<HTMLElement>("#post-feed-root");
const galleryRoot = document.querySelector<HTMLElement>("#gallery-root");
const leaderboardRoot = document.querySelector<HTMLElement>("#leaderboard-root");
const shortformRoot = document.querySelector<HTMLElement>("#shortform-root");
const photosRoot = document.querySelector<HTMLElement>("#photos-root");
const settingsRoot = document.querySelector<HTMLElement>("#settings-root");
const myPageRoot = document.querySelector<HTMLElement>("#my-page-root");
const authRoot = document.querySelector<HTMLElement>("#auth-root");
const notice = document.querySelector<HTMLElement>(".app-notice");
const appNav = document.querySelector<HTMLElement>(".app-nav");
const navActions = document.querySelector<HTMLElement>(".app-nav__actions");
const navAuth = document.querySelector<HTMLElement>(".app-nav__auth");
const appMenuAuth = document.querySelector<HTMLElement>(".app-menu__auth");
const menuToggle = document.querySelector<HTMLButtonElement>(".app-nav__menu-toggle");
const appMenu = document.querySelector<HTMLElement>(".app-menu");

if (
  !deckScreen || !deckRoot || !appRailRoot ||
  !homeScreen || !studioScreen || !feedScreen || !galleryScreen || !dashboardScreen || !shortformScreen || !photosScreen || !settingsScreen || !myPageScreen || !loginScreen || !landingScreen || !landingRoot ||
  !homeRoot || !contentStudioRoot || !postFeedRoot || !galleryRoot || !leaderboardRoot || !shortformRoot || !photosRoot || !settingsRoot || !myPageRoot || !authRoot ||
  !notice || !appNav || !navActions || !navAuth || !appMenuAuth || !menuToggle || !appMenu
) {
  throw new Error("Feature roots were not found.");
}

const screens: Record<Screen, HTMLElement> = {
  landing: landingScreen,
  home: homeScreen,
  deck: deckScreen,
  studio: studioScreen,
  feed: feedScreen,
  gallery: galleryScreen,
  dashboard: dashboardScreen,
  shortform: shortformScreen,
  photos: photosScreen,
  settings: settingsScreen,
  "my-page": myPageScreen,
  login: loginScreen,
};

const navLinks = Array.from(document.querySelectorAll<HTMLElement>(".app-nav__link"));
const tabBarItems = Array.from(document.querySelectorAll<HTMLElement>(".app-tabbar__item"));
let pendingAuthenticatedScreen: "dashboard" | undefined;
const SOCIAL_ACCOUNT_RETURN_SCREEN_KEY = "promhub:social-account-return-screen";

/**
 * 잠금 표시를 붙일 곳. 웹 상단 메뉴와 앱 드로어 둘 다다. 같은 기능이
 * 어느 쪽에서는 잠겨 보이고 어느 쪽에서는 안 잠겨 보이면 안 된다.
 * navLinks와 따로 두는 이유는 현재 화면 표시(app-nav__link--active)가
 * 상단 메뉴 전용 클래스라 드로어까지 끌고 가면 안 되기 때문이다.
 */
const lockableLinks = Array.from(
  document.querySelectorAll<HTMLElement>(".app-nav__link, .app-menu__link"),
);

/**
 * mountMobileApp()이 네이티브 앱일 때 <html>에 동기적으로 native-shell을 붙인다.
 * 붙는 시점보다 이 파일이 먼저 읽히므로 값이 아니라 함수로 둔다.
 */
function isNativeShell(): boolean {
  return document.documentElement.classList.contains("native-shell");
}

/**
 * 로그인·세션 복원 뒤 착지할 화면.
 *
 * 로그인 전에는 랜딩, 로그인하면 홈이다 — 시안이 둘을 다른 화면으로 가른다(결정문 69절 1).
 * 홈이 기능을 설명하는 화면이라 작업 화면보다 먼저 보이는 판단(27절)은 그대로다.
 *
 * ⚠️ 첫 호출은 세션 복원 전이라 누구에게나 "landing" 이다. 복원이 끝나면 아래
 *    restoredAuth.then 이 다시 물어 로그인한 사람을 홈으로 옮긴다 — 71절.
 *
 * 착지 규칙을 여기 한곳에 모아 둔다. 값이 나중에 바뀌어도 이 함수만 고친다.
 */
function landingScreenFor(): Screen {
  return getCurrentUser() ? "home" : "landing";
}

function isScreen(value: unknown): value is Screen {
  return (
    value === "landing" ||
    value === "home" || value === "deck" || value === "studio" || value === "feed" ||
    value === "gallery" || value === "dashboard" || value === "shortform" ||
    value === "photos" || value === "settings" || value === "my-page" || value === "login"
  );
}

/**
 * 로그인 상태 표시는 두 곳에 그린다 — 웹 상단 app-nav__auth, 앱 "더 보기" 메뉴의
 * app-menu__auth(app-nav는 앱에서 통째로 숨겨져 있어 로그아웃/탈퇴 갈 곳이 없었다).
 * app-nav__actions 전체가 아니라 전용 슬롯에만 그리는 이유는, mobile-app.ts가 같은
 * app-nav__actions에 붙이는 오프라인 표시 툴바를 innerHTML로 함께 지우지 않기 위해서다.
 *
 * 같은 내용이지만 모양은 자리에 맞춘다.
 * 웹 상단은 폭이 좁고 되돌릴 수 없는 탈퇴가 늘 보이면 곤란해 드롭다운 한 겹 안에 넣는다.
 * 제작 계정은 소속 지자체가 신분이라 이름보다 앞세우고, 시·도를 작게 위에 시/군/구를
 * 아래에 두 줄로 접어 "전남광주통합특별시 화순군"에서도 헤더가 밀리지 않게 폭을 묶는다.
 * 앱 드로어는 그 자체가 이미 메뉴라 안에 또 메뉴를 넣지 않고 항목을 그대로 늘어놓는다.
 */
function renderNavActions(): void {
  const user = getCurrentUser();
  const signInButton = `<button class="app-nav__login app-nav__link" type="button" data-screen="login">로그인</button>`;

  if (!user) {
    navAuth!.innerHTML = signInButton;
    appMenuAuth!.innerHTML = signInButton;
    return;
  }

  const roleName = "제작 계정";
  const region = user.province && user.district
    ? `<span class="account-menu__province">${escapeHtml(user.province)}</span>`
      + `<span class="account-menu__district">${escapeHtml(user.district)}</span>`
    : `<span class="account-menu__district">${escapeHtml(user.name)}</span>`;

  navAuth!.innerHTML = `
    <div class="account-menu" data-open="false">
      <button class="account-menu__trigger" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="계정 메뉴 열기">
        <span class="account-menu__avatar" aria-hidden="true">${escapeHtml([...user.name][0] ?? "·")}</span>
        <span class="account-menu__id">${region}</span>
      </button>
      <div class="account-menu__panel" role="menu" hidden>
        <p class="account-menu__head">
          <span class="account-menu__head-name">${escapeHtml(user.name)}</span>
          <span class="app-nav__role-badge app-nav__role-badge--${user.role}">${escapeHtml(roleName)}</span>
        </p>
        <button class="account-menu__item" type="button" role="menuitem" data-screen="my-page">마이페이지</button>
        <button class="account-menu__item" type="button" role="menuitem" data-account-action="logout">로그아웃</button>
      </div>
    </div>`;

  appMenuAuth!.innerHTML = `<span class="app-nav__user">${escapeHtml(user.name)}</span>`
    + `<span class="app-nav__role-badge app-nav__role-badge--${user.role}">제작</span>`
    + `<button class="app-menu__link" type="button" data-screen="my-page">마이페이지</button>`
    + `<button class="app-nav__logout" type="button" data-account-action="logout">로그아웃</button>`;
}

/**
 * 권한이 없는 메뉴를 감춘다.
 *
 * 잠긴 모습으로 두고 눌리게 하는 방식을 먼저 썼는데(자물쇠 → 점선 밑줄),
 * 실제 화면에서 '잠김'으로 읽히지 않았다. 눌러 보고서야 안 되는 걸 아는 메뉴는
 * 있는 것보다 없는 게 낫다. 제작 계정으로 로그인하면 메뉴가 늘어나는 것으로
 * 권한이 생겼음을 알린다. 홈 카드도 같은 기준으로 감춘다.
 *
 * 막는 판정 자체는 promhub:navigate 한 곳이 계속 맡는다. 주소로 직접 들어오거나
 * 다른 화면의 버튼으로 오는 길이 남아 있어서, 메뉴를 감추는 것만으로는 부족하다.
 */
function syncNavVisibility(): void {
  const role = getCurrentUser()?.role;
  for (const link of lockableLinks) {
    if (link.dataset.screen === "deck") link.hidden = role !== "creator";
    if (link.dataset.screen === "studio") link.hidden = role !== "creator";
    if (link.dataset.screen === "dashboard") link.hidden = role !== "creator";
  }
}

/** 드롭다운은 웹 상단 슬롯에만 있다. 앱 드로어는 항목을 그대로 늘어놓아 여닫을 것이 없다. */
const accountMenu = (): HTMLElement | null => navAuth!.querySelector(".account-menu");

const closeAccountMenu = (): void => {
  const menu = accountMenu();
  if (!menu) return;
  menu.dataset.open = "false";
  menu.querySelector(".account-menu__trigger")?.setAttribute("aria-expanded", "false");
  const panel = menu.querySelector<HTMLElement>(".account-menu__panel");
  if (panel) panel.hidden = true;
};

const toggleAccountMenu = (): void => {
  const menu = accountMenu();
  if (!menu) return;
  const opening = menu.dataset.open !== "true";
  menu.dataset.open = String(opening);
  menu.querySelector(".account-menu__trigger")?.setAttribute("aria-expanded", String(opening));
  const panel = menu.querySelector<HTMLElement>(".account-menu__panel");
  if (panel) panel.hidden = !opening;
  if (opening) menu.querySelector<HTMLElement>(".account-menu__item")?.focus();
};

const showNotice = (message: string): void => {
  notice.textContent = message;
  notice.hidden = false;
};

const closeMenu = (): void => {
  delete appNav.dataset.menuOpen;
  menuToggle.setAttribute("aria-expanded", "false");
};

const toggleMenu = (): void => {
  const opening = appNav.dataset.menuOpen !== "true";
  if (opening) appNav.dataset.menuOpen = "true";
  else delete appNav.dataset.menuOpen;
  menuToggle.setAttribute("aria-expanded", String(opening));
};

/**
 * 앱 전용 "더 보기" 메뉴. 탭바에 없는 화면(홈·홍보물 만들기·관광 데이터)으로 가는 통로다.
 * 여는 버튼은 RN 네이티브 헤더(PROMHUB 로고 좌측, mobile/src/App.tsx)에 있어서, 여기서는
 * injectJavaScript로 쏘는 promhub:toggle-app-menu 이벤트만 받아 연다.
 */
const closeAppMenu = (): void => {
  appMenu.dataset.open = "false";
};

/**
 * position은 RN 헤더의 실제 버튼 좌표(웹뷰 기준 상대값)다. RN이 못 보내주면(웹에선 아예 안 옴)
 * CSS 기본 위치(top-left)를 그대로 쓴다.
 */
const toggleAppMenu = (position?: { left?: unknown; top?: unknown }): void => {
  const opening = appMenu.dataset.open !== "true";
  appMenu.dataset.open = String(opening);
  if (opening && position && typeof position.left === "number" && typeof position.top === "number") {
    appMenu.style.left = `${position.left}px`;
    appMenu.style.top = `${position.top}px`;
  }
};

const showScreen = (screen: Screen, moveFocus = true): void => {
  for (const name of Object.keys(screens) as Screen[]) {
    screens[name].hidden = name !== screen;
  }
  for (const link of navLinks) {
    const isCurrent = link.dataset.screen === screen;
    link.classList.toggle("app-nav__link--active", isCurrent);
    if (isCurrent) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const item of tabBarItems) {
    const isCurrent = item.dataset.screen === screen;
    item.classList.toggle("app-tabbar__item--active", isCurrent);
    if (isCurrent) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
  notice.hidden = true;
  closeMenu();
  closeAppMenu();
  document.documentElement.dataset.screen = screen;
  document.title = SCREEN_TITLES[screen];
  window.scrollTo({ top: 0, behavior: "auto" });
  if (moveFocus) screens[screen].focus({ preventScroll: true });
};

window.addEventListener("promhub:navigate", (event) => {
  const { screen: requestedScreen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
  if (!isScreen(requestedScreen)) return;

  let screen = requestedScreen;
  if (screen === "home" && pendingAuthenticatedScreen && getCurrentUser()) {
    const authenticatedScreen = pendingAuthenticatedScreen;
    pendingAuthenticatedScreen = undefined;
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: authenticatedScreen } }));
    return;
  } else if (screen !== "login" && screen !== "dashboard" && !getCurrentUser()) {
    pendingAuthenticatedScreen = undefined;
  }

  // deck으로 오는 길(레일·상단 메뉴·주소창)은 홍보 계정 자격을 요구한다.
  if (screen === "deck" && getCurrentUser()?.role !== "creator") {
    showScreen("home");
    return;
  }

  if (screen === "dashboard" && !getCurrentUser()) {
    pendingAuthenticatedScreen = "dashboard";
    showScreen("login");
    showNotice("성과 리더보드는 로그인한 뒤 이용할 수 있습니다.");
    return;
  }
  if (screen === "dashboard" && getCurrentUser()?.role !== "creator") {
    pendingAuthenticatedScreen = undefined;
    showScreen("home");
    showNotice("성과 리더보드는 홍보물 제작 계정만 이용할 수 있습니다.");
    return;
  }

  if (screen === "studio" && getCurrentUser()?.role !== "creator") {
    showScreen("login");
    showNotice("홍보물 제작 계정으로 로그인해야 홍보물을 만들 수 있습니다.");
    return;
  }
  showScreen(screen);
});

window.addEventListener("promhub:notice", (event) => {
  const { message } = (event as CustomEvent<{ message?: unknown }>).detail ?? {};
  if (typeof message === "string" && message) showNotice(message);
});

// SNS 계정 관리창은 body에 붙는 dialog라 어느 화면에서도 열 수 있다. 따라서 각 feature가
// API를 부르거나 dialog를 만들기 전에 셸이 로그인 여부를 먼저 막아야 한다.
window.addEventListener("promhub:manage-social-accounts", (event) => {
  if (getCurrentUser()) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  pendingAuthenticatedScreen = undefined;
  showScreen("login");
  showNotice("SNS 계정을 연결하려면 먼저 로그인해 주세요.");
});

window.addEventListener("promhub:social-oauth-starting", (event) => {
  const { returnScreen } = (event as CustomEvent<{ returnScreen?: unknown }>).detail ?? {};
  if (!isScreen(returnScreen)) return;
  try {
    window.sessionStorage.setItem(SOCIAL_ACCOUNT_RETURN_SCREEN_KEY, returnScreen);
  } catch {
    // 저장소를 쓸 수 없는 브라우저에서는 기존 동작대로 성과 화면으로 돌아간다.
  }
});

window.addEventListener("promhub:auth-changed", () => {
  renderNavActions();
  syncNavVisibility();

  // 홍보 계정으로 홍보물을 만들다가 로그아웃(또는 탈퇴)하면 지금 보고 있는 화면으로
  // 가는 메뉴가 사라진다. 그대로 두면 아무도 못 오는 화면에 혼자 남아, 저장은 401로
  // 실패하는데 화면은 멀쩡해 보이는 상태가 된다. 그래서 홈으로 물러난다.
  //
  // 로그인 화면이 아니라 홈으로 보내는 이유: 방금 스스로 나간 사람에게 곧바로
  // 다시 들어오라고 하는 꼴이 된다. 홈은 로그인하지 않은 사람이 있을 자리이고,
  // 다시 만들고 싶어지면 홈의 기능 카드가 그 길을 안내한다.
  const onStudio = document.documentElement.dataset.screen === "studio";
  if (onStudio && getCurrentUser()?.role !== "creator") {
    showScreen("home");
    showNotice("로그아웃했습니다. 홍보물을 만들려면 홍보물 제작 계정으로 다시 로그인해 주세요.");
  }

  const onDashboard = document.documentElement.dataset.screen === "dashboard";
  if (onDashboard && getCurrentUser()?.role !== "creator") {
    showScreen("home");
    showNotice("성과 리더보드는 홍보물 제작 계정만 이용할 수 있습니다.");
  }

  // deck도 같다. 로그아웃하면 레일의 계정 카드가 빈 채로 남고 메뉴 절반이
  // 잠긴 화면이 되므로, 로그인하지 않은 사람이 있을 자리인 홈으로 물러난다.
  const onDeck = document.documentElement.dataset.screen === "deck";
  if (onDeck && getCurrentUser()?.role !== "creator") {
    showScreen("home");
  }

  // 앱 시작 직후 세션 복원이 끝나기 전에 리더보드를 눌렀다면 로그인 화면에 머물지 않는다.
  // 일반 로그인은 auth.ts가 곧 home 이동을 발신하고 위 분기가 목적 화면으로 돌려보낸다.
  if (!pendingAuthenticatedScreen || !getCurrentUser()) return;
  queueMicrotask(() => {
    if (pendingAuthenticatedScreen && getCurrentUser() && document.documentElement.dataset.screen === "login") {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
    }
  });
});

menuToggle.addEventListener("click", () => toggleMenu());
window.addEventListener("promhub:toggle-app-menu", (event) => {
  toggleAppMenu((event as CustomEvent<{ left?: unknown; top?: unknown }>).detail);
});

document.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;
  if (appNav.dataset.menuOpen === "true" && !target?.closest(".app-nav")) closeMenu();
  if (appMenu.dataset.open === "true" && !target?.closest(".app-menu")) closeAppMenu();
  if (!target?.closest(".account-menu")) closeAccountMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (appNav.dataset.menuOpen === "true") closeMenu();
    if (appMenu.dataset.open === "true") closeAppMenu();
  }

  // 계정 드롭다운은 Esc 말고 화살표도 받으므로, Esc가 아니라고 여기서 빠져나가면 안 된다.
  const menu = accountMenu();
  if (!menu || menu.dataset.open !== "true") return;

  if (event.key === "Escape") {
    closeAccountMenu();
    menu.querySelector<HTMLElement>(".account-menu__trigger")?.focus();
    return;
  }

  // 열린 메뉴 안에서는 위/아래로 항목을 옮긴다. Tab은 브라우저 기본 이동에 맡긴다.
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const items = Array.from(menu.querySelectorAll<HTMLElement>(".account-menu__item"));
  if (items.length === 0) return;
  event.preventDefault();
  const current = items.findIndex((item) => item === document.activeElement);
  const last = items.length - 1;
  const next = event.key === "ArrowDown"
    ? (current >= last ? 0 : current + 1)
    : (current <= 0 ? last : current - 1);
  items[next].focus();
});

application.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;

  if (target?.closest(".account-menu__trigger")) {
    toggleAccountMenu();
    return;
  }

  const accountAction = target?.closest<HTMLElement>("[data-account-action]")?.dataset.accountAction;
  if (accountAction) closeAccountMenu();

  if (accountAction === "logout") {
    void logout().finally(() => {
      setCurrentUser(null);
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
    });
    return;
  }

  if (accountAction === "withdraw") {
    // finally 로 두면 비밀번호가 틀려 실패해도 "완료"라고 알리고 로그아웃시킨다.
    // 성공했을 때만 뒷정리한다.
    withdrawDialog(async (username, password) => {
      await withdraw(username, password);
      setCurrentUser(null);
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
      showNotice("회원탈퇴가 완료되었습니다.");
      // 탈퇴 전 피드 화면이 이미 열려 있었다면 옛 제작자 이름을 그대로 들고 있으므로 다시 불러온다.
      window.dispatchEvent(new CustomEvent("promhub:post-saved"));
    });
    return;
  }

  const trigger = target?.closest<HTMLElement>(".app-nav__brand, .app-nav__link, .app-tabbar__item, .app-menu__link, .account-menu__item");
  if (!trigger) return;

  const screen = trigger.dataset.screen;
  if (isScreen(screen)) {
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
    return;
  }

  const label = trigger.dataset.notice;
  if (label) {
    closeMenu();
    showNotice(`${label} 기능은 준비 중입니다. 준비가 끝나는 대로 이 화면에서 바로 이용할 수 있습니다.`);
  }
});

mountLanding(landingRoot);
mountHome(homeRoot);
mountContentStudio(contentStudioRoot);
mountPostFeed(postFeedRoot);
mountGallery(galleryRoot);
mountLeaderboard(leaderboardRoot);
mountPostFeed(shortformRoot, { mode: "video" });
mountPostFeed(photosRoot, { mode: "image" });
mountSettings(settingsRoot);
mountMyPage(myPageRoot);
mountAuth(authRoot);
mountDeck(deckRoot);
mountRail(appRailRoot);
mountMobileApp();

renderNavActions();
syncNavVisibility();
const restoredAuth = initAuthState();

// mountMobileApp()이 네이티브 앱일 때 <html>에 동기적으로 native-shell을 붙여둔다.
// 앱에서는 "만든 걸 확인"하는 용도가 우선이라 피드로 시작하고, 웹은 지금처럼 홈으로 시작한다.
showScreen(isNativeShell() ? "feed" : landingScreenFor(), false);

// 외부 SNS OAuth 콜백은 서버를 거쳐 이 주소로 돌아온다. 세션 복원이 끝난 뒤에만
// 연결을 시작한 화면으로 돌아가 계정 관리창을 다시 열어야 비로그인 접근 제한과 충돌하지 않는다.
void restoredAuth.then(() => {
  const parameters = new URLSearchParams(window.location.search);
  const socialResult = parameters.get("social");
  if (socialResult !== "connected" && socialResult !== "error") return;
  window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);
  let returnScreen: Screen = "dashboard";
  try {
    const storedScreen = window.sessionStorage.getItem(SOCIAL_ACCOUNT_RETURN_SCREEN_KEY);
    if (isScreen(storedScreen)) returnScreen = storedScreen;
    window.sessionStorage.removeItem(SOCIAL_ACCOUNT_RETURN_SCREEN_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 기존 기본값인 성과 화면을 쓴다.
  }
  if (getCurrentUser()?.role === "creator") {
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: returnScreen } }));
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent("promhub:manage-social-accounts"));
    });
  }
  queueMicrotask(() => showNotice(
    socialResult === "connected"
      ? "SNS 계정 연결이 완료되었습니다."
      : parameters.get("message") ?? "SNS 계정을 연결하지 못했습니다.",
  ));
});

// 시작 화면은 로그인 여부를 알기 전에 정해진다. 세션 복원이 끝나면 착지 규칙을
// 다시 물어본다 — 역할에 따라 착지가 갈리게 되면 여기서 옮긴다.
//
// 복원 전에는 누구나 랜딩에서 시작하므로, 로그인한 사람은 여기서 홈으로 옮겨진다.
// 앱은 피드로 시작하므로 제외한다.
//
// 시작 화면(랜딩 · 홈)에 그대로 있을 때만 옮긴다. 복원하는 동안 사용자가 다른 곳으로 갔거나
// 위 OAuth 분기가 이미 성과로 보냈으면 그 판단이 우선이다.
void restoredAuth.then(() => {
  if (isNativeShell()) return;
  const landing = landingScreenFor();
  const current = document.documentElement.dataset.screen;
  if ((current !== "home" && current !== "landing") || current === landing) return;
  showScreen(landing, false);
});
