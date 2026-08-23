import "./styles.css";
import { mountAuth } from "./features/auth/auth";
import { logout, withdraw } from "./features/auth/auth-api";
import { getCurrentUser, initAuthState, setCurrentUser } from "./features/auth/auth-state";
import { mountContentStudio } from "./features/content-studio/content-studio";
import { mountGallery } from "./features/gallery/gallery";
import { mountHome } from "./features/home/home";
import { mountMobileApp } from "./features/mobile-app/mobile-app";
import { mountPostFeed } from "./features/post-feed/post-feed";

type Screen = "home" | "studio" | "feed" | "gallery" | "login";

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

const SCREEN_TITLES: Record<Screen, string> = {
  home: "PromHub | 관광 홍보물 통합 스튜디오",
  studio: "홍보물 만들기 | PromHub",
  feed: "홍보물 피드 | PromHub",
  gallery: "관광 데이터 사진첩 | PromHub",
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
  <div class="screen" id="login-screen" tabindex="-1" hidden>
    <div id="auth-root"></div>
  </div>`;

const homeScreen = document.querySelector<HTMLElement>("#home-screen");
const studioScreen = document.querySelector<HTMLElement>("#studio-screen");
const feedScreen = document.querySelector<HTMLElement>("#feed-screen");
const galleryScreen = document.querySelector<HTMLElement>("#gallery-screen");
const loginScreen = document.querySelector<HTMLElement>("#login-screen");
const homeRoot = document.querySelector<HTMLElement>("#home-root");
const contentStudioRoot = document.querySelector<HTMLElement>("#content-studio-root");
const postFeedRoot = document.querySelector<HTMLElement>("#post-feed-root");
const galleryRoot = document.querySelector<HTMLElement>("#gallery-root");
const authRoot = document.querySelector<HTMLElement>("#auth-root");
const notice = document.querySelector<HTMLElement>(".app-notice");
const appNav = document.querySelector<HTMLElement>(".app-nav");
const navActions = document.querySelector<HTMLElement>(".app-nav__actions");
const menuToggle = document.querySelector<HTMLButtonElement>(".app-nav__menu-toggle");

if (!homeScreen || !studioScreen || !feedScreen || !galleryScreen || !loginScreen || !homeRoot || !contentStudioRoot || !postFeedRoot || !galleryRoot || !authRoot || !notice || !appNav || !navActions || !menuToggle) {
  throw new Error("Feature roots were not found.");
}

const screens: Record<Screen, HTMLElement> = {
  home: homeScreen,
  studio: studioScreen,
  feed: feedScreen,
  gallery: galleryScreen,
  login: loginScreen,
};

const navLinks = Array.from(document.querySelectorAll<HTMLElement>(".app-nav__link"));

function isScreen(value: unknown): value is Screen {
  return value === "home" || value === "studio" || value === "feed" || value === "gallery" || value === "login";
}

function renderNavActions(): void {
  const user = getCurrentUser();
  navActions!.innerHTML = user
    ? `<span class="app-nav__user">${escapeHtml(user.name)}</span>`
      + `<span class="app-nav__role-badge app-nav__role-badge--${user.role}">${user.role === "creator" ? "제작" : "일반"}</span>`
      + `<button class="app-nav__logout" type="button">로그아웃</button>`
      + `<button class="app-nav__withdraw" type="button">탈퇴</button>`
    : `<button class="app-nav__login app-nav__link" type="button" data-screen="login">로그인</button>`;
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

document.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : undefined;
  if (appNav.dataset.menuOpen === "true" && !target?.closest(".app-nav")) closeMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && appNav.dataset.menuOpen === "true") closeMenu();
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

  const trigger = target?.closest<HTMLElement>(".app-nav__brand, .app-nav__link");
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
mountAuth(authRoot);
mountMobileApp();

renderNavActions();
void initAuthState();

showScreen("home", false);
