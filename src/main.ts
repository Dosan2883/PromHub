import "./styles.css";
import { mountAuth } from "./features/auth/auth";
import { logout, withdraw } from "./features/auth/auth-api";
import { getCurrentUser, initAuthState, setCurrentUser } from "./features/auth/auth-state";
import { mountContentStudio } from "./features/content-studio/content-studio";
import { mountGallery } from "./features/gallery/gallery";
import { mountHome } from "./features/home/home";
import { mountMobileApp } from "./features/mobile-app/mobile-app";
import { mountPostFeed } from "./features/post-feed/post-feed";
import { mountSettings } from "./features/settings/settings";

type Screen = "home" | "studio" | "feed" | "gallery" | "shortform" | "photos" | "settings" | "login";

type NavItem = {
  label: string;
  /** 이동할 화면. 없으면 준비 중 안내만 띄운다. */
  screen?: Screen;
};

const NAV_ITEMS: NavItem[] = [
  { label: "홈", screen: "home" },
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
  home: "PromHub | 관광 홍보물 통합 스튜디오",
  studio: "홍보물 만들기 | PromHub",
  feed: "홍보물 피드 | PromHub",
  gallery: "관광 데이터 사진첩 | PromHub",
  shortform: "숏폼 모아보기 | PromHub",
  photos: "사진첩 | PromHub",
  settings: "설정 | PromHub",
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
function confirmDialog(message: string, confirmLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";
    dialog.innerHTML = `
      <form method="dialog" class="confirm-dialog__body">
        <p class="confirm-dialog__message">${escapeHtml(message)}</p>
        <div class="confirm-dialog__actions">
          <button type="submit" value="cancel" class="confirm-dialog__cancel">취소</button>
          <button type="submit" value="confirm" class="confirm-dialog__confirm">${escapeHtml(confirmLabel)}</button>
        </div>
      </form>`;
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "confirm");
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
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
    <button class="app-menu__link" type="button" data-screen="gallery">관광 데이터</button>
  </nav>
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
  <div class="screen" id="shortform-screen" tabindex="-1" hidden>
    <div id="shortform-root"></div>
  </div>
  <div class="screen" id="photos-screen" tabindex="-1" hidden>
    <div id="photos-root"></div>
  </div>
  <div class="screen" id="settings-screen" tabindex="-1" hidden>
    <div id="settings-root"></div>
  </div>
  <div class="screen" id="login-screen" tabindex="-1" hidden>
    <div id="auth-root"></div>
  </div>
  <nav class="app-tabbar" aria-label="주요 기능">${APP_TAB_ITEMS.map(tabBarItem).join("")}
  </nav>`;

const homeScreen = document.querySelector<HTMLElement>("#home-screen");
const studioScreen = document.querySelector<HTMLElement>("#studio-screen");
const feedScreen = document.querySelector<HTMLElement>("#feed-screen");
const galleryScreen = document.querySelector<HTMLElement>("#gallery-screen");
const shortformScreen = document.querySelector<HTMLElement>("#shortform-screen");
const photosScreen = document.querySelector<HTMLElement>("#photos-screen");
const settingsScreen = document.querySelector<HTMLElement>("#settings-screen");
const loginScreen = document.querySelector<HTMLElement>("#login-screen");
const homeRoot = document.querySelector<HTMLElement>("#home-root");
const contentStudioRoot = document.querySelector<HTMLElement>("#content-studio-root");
const postFeedRoot = document.querySelector<HTMLElement>("#post-feed-root");
const galleryRoot = document.querySelector<HTMLElement>("#gallery-root");
const shortformRoot = document.querySelector<HTMLElement>("#shortform-root");
const photosRoot = document.querySelector<HTMLElement>("#photos-root");
const settingsRoot = document.querySelector<HTMLElement>("#settings-root");
const authRoot = document.querySelector<HTMLElement>("#auth-root");
const notice = document.querySelector<HTMLElement>(".app-notice");
const appNav = document.querySelector<HTMLElement>(".app-nav");
const navActions = document.querySelector<HTMLElement>(".app-nav__actions");
const navAuth = document.querySelector<HTMLElement>(".app-nav__auth");
const appMenuAuth = document.querySelector<HTMLElement>(".app-menu__auth");
const menuToggle = document.querySelector<HTMLButtonElement>(".app-nav__menu-toggle");
const appMenu = document.querySelector<HTMLElement>(".app-menu");

if (
  !homeScreen || !studioScreen || !feedScreen || !galleryScreen || !shortformScreen || !photosScreen || !settingsScreen || !loginScreen ||
  !homeRoot || !contentStudioRoot || !postFeedRoot || !galleryRoot || !shortformRoot || !photosRoot || !settingsRoot || !authRoot ||
  !notice || !appNav || !navActions || !navAuth || !appMenuAuth || !menuToggle || !appMenu
) {
  throw new Error("Feature roots were not found.");
}

const screens: Record<Screen, HTMLElement> = {
  home: homeScreen,
  studio: studioScreen,
  feed: feedScreen,
  gallery: galleryScreen,
  shortform: shortformScreen,
  photos: photosScreen,
  settings: settingsScreen,
  login: loginScreen,
};

const navLinks = Array.from(document.querySelectorAll<HTMLElement>(".app-nav__link"));
const tabBarItems = Array.from(document.querySelectorAll<HTMLElement>(".app-tabbar__item"));

function isScreen(value: unknown): value is Screen {
  return (
    value === "home" || value === "studio" || value === "feed" || value === "gallery" ||
    value === "shortform" || value === "photos" || value === "settings" || value === "login"
  );
}

/**
 * 로그인 상태 표시는 두 곳에 같은 내용을 그린다 — 웹 상단 app-nav__auth, 앱 "더 보기"
 * 메뉴의 app-menu__auth(app-nav는 앱에서 통째로 숨겨져 있어 로그아웃/탈퇴 갈 곳이 없었다).
 * app-nav__actions 전체가 아니라 전용 슬롯에만 그리는 이유는, mobile-app.ts가 같은
 * app-nav__actions에 붙이는 오프라인 표시 툴바를 innerHTML로 함께 지우지 않기 위해서다.
 */
function renderNavActions(): void {
  const user = getCurrentUser();
  const authHtml = user
    ? `<span class="app-nav__user">${escapeHtml(user.name)}</span>`
      + `<span class="app-nav__role-badge app-nav__role-badge--${user.role}">${user.role === "creator" ? "제작" : "일반"}</span>`
      + `<button class="app-nav__logout" type="button">로그아웃</button>`
      + `<button class="app-nav__withdraw" type="button">탈퇴</button>`
    : `<button class="app-nav__login app-nav__link" type="button" data-screen="login">로그인</button>`;
  navAuth!.innerHTML = authHtml;
  appMenuAuth!.innerHTML = authHtml;
}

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
  const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
  if (!isScreen(screen)) return;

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

window.addEventListener("promhub:auth-changed", () => renderNavActions());

menuToggle.addEventListener("click", () => toggleMenu());
window.addEventListener("promhub:toggle-app-menu", (event) => {
  toggleAppMenu((event as CustomEvent<{ left?: unknown; top?: unknown }>).detail);
});

document.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;
  if (appNav.dataset.menuOpen === "true" && !target?.closest(".app-nav")) closeMenu();
  if (appMenu.dataset.open === "true" && !target?.closest(".app-menu")) closeAppMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (appNav.dataset.menuOpen === "true") closeMenu();
  if (appMenu.dataset.open === "true") closeAppMenu();
});

application.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;

  if (target?.closest(".app-nav__logout")) {
    void logout().finally(() => {
      setCurrentUser(null);
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
    });
    return;
  }

  if (target?.closest(".app-nav__withdraw")) {
    void confirmDialog(
      "정말 회원탈퇴 하시겠어요? 계정은 삭제되고 되돌릴 수 없습니다. 그동안 만든 홍보물은 지워지지 않고, 제작자 표시만 \"탈퇴한 회원\"으로 바뀝니다.",
      "탈퇴하기",
    ).then((confirmed) => {
      if (!confirmed) return;
      void withdraw().finally(() => {
        setCurrentUser(null);
        window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
        showNotice("회원탈퇴가 완료되었습니다.");
        // 탈퇴 전 피드 화면이 이미 열려 있었다면 옛 제작자 이름을 그대로 들고 있으므로 다시 불러온다.
        window.dispatchEvent(new CustomEvent("promhub:post-saved"));
      });
    });
    return;
  }

  const trigger = target?.closest<HTMLElement>(".app-nav__brand, .app-nav__link, .app-tabbar__item, .app-menu__link");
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

mountHome(homeRoot);
mountContentStudio(contentStudioRoot);
mountPostFeed(postFeedRoot);
mountGallery(galleryRoot);
mountPostFeed(shortformRoot, { mode: "video" });
mountPostFeed(photosRoot, { mode: "image" });
mountSettings(settingsRoot);
mountAuth(authRoot);
mountMobileApp();

renderNavActions();
void initAuthState();

// mountMobileApp()이 네이티브 앱일 때 <html>에 동기적으로 native-shell을 붙여둔다.
// 앱에서는 "만든 걸 확인"하는 용도가 우선이라 피드로 시작하고, 웹은 지금처럼 홈으로 시작한다.
const isNativeShell = document.documentElement.classList.contains("native-shell");
showScreen(isNativeShell ? "feed" : "home", false);
