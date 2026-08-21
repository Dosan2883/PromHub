import "./styles.css";
import { mountContentStudio } from "./features/content-studio/content-studio";
import { mountDashboard } from "./features/dashboard/dashboard";
import { mountGallery } from "./features/gallery/gallery";
import { mountHome } from "./features/home/home";
import { mountMobileApp } from "./features/mobile-app/mobile-app";
import { mountPostFeed } from "./features/post-feed/post-feed";

type Screen = "home" | "studio" | "feed" | "gallery" | "dashboard";

type NavItem = {
  label: string;
  /** 이동할 화면. 없으면 준비 중 안내만 띄운다. */
  screen?: Screen;
};

const NAV_ITEMS: NavItem[] = [
  { label: "홈", screen: "home" },
  { label: "홍보물 만들기", screen: "studio" },
  { label: "피드", screen: "feed" },
  { label: "성과 대시보드", screen: "dashboard" },
  { label: "관광 데이터", screen: "gallery" },
];

/** 인증 백엔드가 아직 없어 버튼 클릭만으로 상태를 뒤집는 모의 로그인이다. */
const MOCK_USER_NAME = "테스트 계정";

const SCREEN_TITLES: Record<Screen, string> = {
  home: "PromHub | 관광 홍보물 통합 스튜디오",
  studio: "홍보물 만들기 | PromHub",
  feed: "홍보물 피드 | PromHub",
  gallery: "관광 데이터 사진첩 | PromHub",
  dashboard: "성과 대시보드 | PromHub",
};

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function navItem(item: NavItem): string {
  return `
        <button
          class="app-nav__link ${item.screen ? "" : "app-nav__link--preparing"}"
          type="button"
          ${item.screen ? `data-screen="${escapeHtml(item.screen)}"` : `data-notice="${escapeHtml(item.label)}" aria-disabled="true"`}>${escapeHtml(item.label)}</button>`;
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
      <div class="app-nav__actions"></div>
      <button class="app-nav__login" type="button" data-action="login">Login</button>
      <div class="app-nav__user" hidden>
        <button class="app-nav__user-link" type="button" data-screen="dashboard">
          <span class="app-nav__user-avatar" aria-hidden="true"></span>
          <span class="app-nav__user-name"></span>
        </button>
        <button class="app-nav__logout" type="button" data-action="logout">로그아웃</button>
      </div>
    </div>
  </header>
  <p class="app-notice" role="status" hidden></p>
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
    <div id="dashboard-root"></div>
  </div>`;

const homeScreen = document.querySelector<HTMLElement>("#home-screen");
const studioScreen = document.querySelector<HTMLElement>("#studio-screen");
const feedScreen = document.querySelector<HTMLElement>("#feed-screen");
const galleryScreen = document.querySelector<HTMLElement>("#gallery-screen");
const homeRoot = document.querySelector<HTMLElement>("#home-root");
const contentStudioRoot = document.querySelector<HTMLElement>("#content-studio-root");
const postFeedRoot = document.querySelector<HTMLElement>("#post-feed-root");
const galleryRoot = document.querySelector<HTMLElement>("#gallery-root");
const dashboardScreen = document.querySelector<HTMLElement>("#dashboard-screen");
const dashboardRoot = document.querySelector<HTMLElement>("#dashboard-root");
const notice = document.querySelector<HTMLElement>(".app-notice");
const appNav = document.querySelector<HTMLElement>(".app-nav");
const menuToggle = document.querySelector<HTMLButtonElement>(".app-nav__menu-toggle");
const loginButton = document.querySelector<HTMLButtonElement>(".app-nav__login");
const logoutButton = document.querySelector<HTMLButtonElement>(".app-nav__logout");
const userGroup = document.querySelector<HTMLElement>(".app-nav__user");
const userAvatar = document.querySelector<HTMLElement>(".app-nav__user-avatar");
const userName = document.querySelector<HTMLElement>(".app-nav__user-name");

if (!homeScreen || !studioScreen || !feedScreen || !galleryScreen || !dashboardScreen || !homeRoot || !contentStudioRoot || !postFeedRoot || !galleryRoot || !dashboardRoot || !notice || !appNav || !menuToggle
  || !loginButton || !logoutButton || !userGroup || !userAvatar || !userName) {
  throw new Error("Feature roots were not found.");
}

const screens: Record<Screen, HTMLElement> = {
  home: homeScreen,
  studio: studioScreen,
  feed: feedScreen,
  gallery: galleryScreen,
  dashboard: dashboardScreen,
};

const navLinks = Array.from(document.querySelectorAll<HTMLElement>(".app-nav__link"));

function isScreen(value: unknown): value is Screen {
  return value === "home" || value === "studio" || value === "feed" || value === "gallery" || value === "dashboard";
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

let isLoggedIn = false;

const setAuthState = (loggedIn: boolean): void => {
  isLoggedIn = loggedIn;
  loginButton.hidden = loggedIn;
  userGroup.hidden = !loggedIn;
  userAvatar.textContent = loggedIn ? MOCK_USER_NAME.charAt(0) : "";
  userName.textContent = loggedIn ? MOCK_USER_NAME : "";
  window.dispatchEvent(new CustomEvent("promhub:auth-changed", {
    detail: loggedIn ? { loggedIn: true, name: MOCK_USER_NAME } : { loggedIn: false },
  }));
};

loginButton.addEventListener("click", () => setAuthState(true));
logoutButton.addEventListener("click", () => setAuthState(false));
setAuthState(false);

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
  notice.hidden = true;
  closeMenu();
  document.documentElement.dataset.screen = screen;
  document.title = SCREEN_TITLES[screen];
  window.scrollTo({ top: 0, behavior: "auto" });
  if (moveFocus) screens[screen].focus({ preventScroll: true });
};

window.addEventListener("promhub:navigate", (event) => {
  const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
  if (!isScreen(screen)) return;
  if (screen === "dashboard" && !isLoggedIn) {
    showNotice("성과 대시보드는 로그인 후 이용할 수 있습니다. 우측 상단의 Login 버튼을 눌러 주세요.");
    return;
  }
  showScreen(screen);
});

window.addEventListener("promhub:notice", (event) => {
  const { message } = (event as CustomEvent<{ message?: unknown }>).detail ?? {};
  if (typeof message === "string" && message) showNotice(message);
});

menuToggle.addEventListener("click", () => toggleMenu());

document.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;
  if (appNav.dataset.menuOpen === "true" && !target?.closest(".app-nav")) closeMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && appNav.dataset.menuOpen === "true") closeMenu();
});

application.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;
  const trigger = target?.closest<HTMLElement>(".app-nav__brand, .app-nav__link, .app-nav__user-link");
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
mountDashboard(dashboardRoot);
mountMobileApp();

showScreen("home", false);
