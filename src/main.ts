import "./styles.css";
import { mountAuth } from "./features/auth/auth";
import { logout, withdraw } from "./features/auth/auth-api";
import { getCurrentUser, initAuthState, setCurrentUser } from "./features/auth/auth-state";
import { brandMark } from "./features/brand/brand-mark";
// 레일과 같은 아이콘 한 벌. 두 목록이 같은 열쇠로 같은 그림을 집는다(40절).
import { navIcon, pickDashboardIcon, type DashboardIconName, type NavIconName } from "./features/nav/nav-icons";
import { mountContentStudio } from "./features/content-studio/content-studio";
import { mountDeck } from "./features/deck/deck";
import { mountGallery } from "./features/gallery/gallery";
import { mountHome } from "./features/home/home";
import { mountLanding } from "./features/landing/landing";
import { mountLeaderboard } from "./features/leaderboard/leaderboard";
// 상단바의 SNS 채널 수가 쓰는 타입. 값은 성과 화면이 이벤트로 넘겨준다(112절).
import type { SocialAccount } from "./features/leaderboard/types";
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
  /**
   * 라벨 왼쪽 아이콘. 레일과 **같은 그림 한 벌**에서 온다(nav/nav-icons.ts).
   * ⚠️ 하위 항목(children)에는 안 붙인다 — 레일의 하위 항목도 글자만이다.
   *    한 단 들여쓴 자리에 아이콘이 또 서면 상위와 하위의 층이 흐려진다.
   * ⚠️ `screen` 과 따로 받는다. 하위 화면(dashboard 등)은 그림이 없어
   *    screen 을 그대로 열쇠로 쓰면 타입이 맞지 않는다.
   */
  icon?: NavIconName;
  /**
   * 하위 메뉴. 있으면 라벨 옆에 캐럿 단추가 붙는다 — 74절.
   * ⚠️ 라벨과 캐럿을 나눈다. 한 단추가 「이동」과 「펼치기」를 동시에 받을 수 없다
   *    (rail.ts:101-105 가 같은 이유로 같은 모양을 쓴다).
   *    ⚠️ 라벨 자체가 안 눌리면 51절 「눌러도 아무 일이 없는 자리」가 된다.
   */
  children?: Array<{
    label: string;
    screen: Screen;
    /**
     * ⚠️ 하위 둘이 **같은 화면**일 때 그 둘을 가르는 값(피드의 「내 것 / 전체」).
     *    ⚠️ 이것이 있으면 `data-screen` 만으로는 활성을 못 가른다 — 아래 `navGroupOf` 참조.
     */
    feedScope?: "mine" | "all";
    icon?: NavIconName;
    /** 펼칠 때마다 지표 아이콘을 다시 뽑는 자리(성과). icon 과 함께 쓰지 않는다. */
    randomIcon?: true;
  }>;
  /** 태블릿(700~1023)에서도 라벨을 노출할지. 시안은 셋만 남긴다(README 반응형). */
  tablet?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: "홈", screen: "home", icon: "home", tablet: true },
  {
    label: "대시보드", screen: "deck", icon: "deck", tablet: true,
    children: [{ label: "성과", screen: "dashboard", randomIcon: true }],
  },
  { label: "홍보물 만들기", screen: "studio", icon: "studio" },
  /**
   * ⚠️⚠️ **하위를 되살렸다**(108절). 104절에서 한 번 걷었던 것이다.
   *
   * 99절은 「내 것 목록이 이미 둘이라 셋째는 중복」이라고 보고 축을 없앴다.
   * **팀이 쓰면서 「내 피드가 보이는 부분을 따로 했으면 좋겠다 — 스크롤 내리는 것이
   * 불편할 것 같다」고 했다.** 중복이냐 아니냐가 아니라 **찾는 비용**이 근거다.
   * ⚠️ **레일은 안 되살린다.** 되돌린 것은 갈래뿐이고 하위는 **상단바**에 둔다.
   * ⚠️ V18(부모와 하위가 동시 활성)이 다시 열린다 — `navGroupOf` 가 막는다.
   */
  {
    label: "피드", screen: "feed", icon: "feed", tablet: true,
    children: [
      { label: "내 피드", screen: "feed", feedScope: "mine", icon: "feed-mine" },
      { label: "전체 피드", screen: "feed", feedScope: "all", icon: "feed-all" },
    ],
  },
  { label: "관광 데이터", screen: "gallery", icon: "gallery" },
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

/** 캐럿 셰브론. 열리면 CSS 가 180도 뒤집는다. */
const CARET = `<svg class="app-nav__caret" viewBox="0 0 12 12" aria-hidden="true" focusable="false"
  fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5 9 4.5"/></svg>`;

/**
 * 상단바 항목 하나.
 *
 * ⚠️ 하위가 있으면 라벨 <button> 과 캐럿 <button> 을 나란히 둔다. 라벨은 이동만,
 *    캐럿은 여닫기만 맡는다 — rail.ts 의 workspaceGroupMarkup 과 같은 모양이다.
 *    ⚠️ rail 의 feedGroupMarkup(라벨이 토글만 하는 쪽)은 따르지 않는다. 그러면
 *       「피드」가 눌러도 아무 데도 안 가서 51절 자리가 하나 는다.
 *
 * ⚠️ 하위 항목도 `.app-nav__link` 를 단다. lockableLinks(모듈 로드 때 한 번 잡는 배열)가
 *    그 선택자를 쓰므로, 클래스를 같이 주면 권한 감추기가 하위까지 처음부터 함께 잡는다 —
 *    상단바를 다시 그리지 않는 이유이기도 하다.
 */
/**
 * 지금 「성과」 옆에 걸린 지표 아이콘.
 *
 * ⚠️ 상단바는 한 번 그리고 다시 안 그린다(:459). 그래서 이 값이 바뀌면 아래
 *    rerollDashboardIcon() 이 그 자리 svg 를 손으로 갈아 끼운다 —
 *    레일은 자기 몫을 따로 들고 있다. 둘은 동시에 열리지 않아 맞출 이유가 없다.
 */
let dashboardIcon: DashboardIconName = pickDashboardIcon();

/** 하위 항목의 아이콘. 「성과」만 매번 달라져서 갈아 끼울 수 있게 감싸개를 씌운다. */
function panelIcon(child: NonNullable<NavItem["children"]>[number]): string {
  if (child.randomIcon) {
    return `<span class="app-nav__subicon-slot" data-random-icon="dashboard">${navIcon(dashboardIcon, "app-nav__subicon")}</span>`;
  }
  return child.icon ? navIcon(child.icon, "app-nav__subicon") : "";
}

function navItem(item: NavItem): string {
  const linkAttrs = item.screen
    ? `data-screen="${escapeHtml(item.screen)}"`
    : `data-notice="${escapeHtml(item.label)}" aria-disabled="true"`;
  // ⚠️ 아이콘은 라벨 **앞**에 둔다. 뒤에 두면 캐럿(하위 메뉴 화살표)과 나란히 서서
  //    어느 쪽이 눌리는 것인지 읽히지 않는다 — 레일도 같은 순서다.
  const label = `
          <button class="app-nav__link ${item.screen ? "" : "app-nav__link--preparing"}${item.tablet ? " app-nav__link--tablet" : ""}"
            type="button" ${linkAttrs}>${item.icon ? navIcon(item.icon, "app-nav__icon") : ""}${escapeHtml(item.label)}</button>`;
  if (!item.children) return label;

  const key = item.screen ?? item.label;
  return `
        <div class="app-nav__group${item.tablet ? " app-nav__group--tablet" : ""}" data-nav-group="${escapeHtml(key)}" data-open="false">${label}
          <button class="app-nav__caret-toggle" type="button" data-nav-toggle="${escapeHtml(key)}"
            aria-haspopup="menu" aria-expanded="false" aria-label="${escapeHtml(item.label)} 하위 메뉴 펼치기">${CARET}</button>
          <div class="app-nav__panel" inert>
            <div class="app-nav__panel-inner" role="menu">${item.children.map((child) => `
              <button class="app-nav__link app-nav__panel-item" type="button" role="menuitem"
                data-screen="${escapeHtml(child.screen)}"${child.feedScope ? ` data-feed-scope="${child.feedScope}"` : ""}>${panelIcon(child)}<span>${escapeHtml(child.label)}</span></button>`).join("")}
            </div>
          </div>
        </div>`;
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
        ${brandMark("app-nav__mark")}
        <span class="app-nav__name">Prom<span class="app-nav__name-hub">Hub</span></span>
      </button>
      <nav class="app-nav__links" id="app-nav-links" aria-label="주요 기능">
        <div class="app-nav__links-inner">${NAV_ITEMS.map(navItem).join("")}
        </div>
      </nav>
      <!--
        SNS 연결 채널 수. 레일을 걷으면서(104절) 사라진 「SNS 연결 · N / M 채널」을
        상단바로 옮긴 것이다(112절).
        ⚠️ .app-nav__actions 앞에 둔다 — 그쪽이 margin-left: auto 로 끝까지 밀리므로
           이 자리가 메뉴와 계정 칩 사이의 빈 곳(1440 에서 384px)이 된다.
        ⚠️ 버튼이 아니라 span 이다. 눌러도 아무 일이 없는 자리를 만들지 않으려면
           버튼처럼 보이지 않는 것이 먼저다(51절). 갈 곳은 상단바 메뉴에 이미 있다.
        ⚠️ 값은 watchSocialCount 가 채운다. 처음에는 비어 있으므로 hidden 이다.
      -->
      <!-- ⚠️ 누르는 자리다 — 마이페이지의 「SNS 연결」 탭으로 간다.
           읽기만 하는 글자였을 때는 보고도 어디서 연결하는지 알 길이 없었다. -->
      <button class="app-nav__sns" type="button" data-action="open-social-tab" hidden></button>
      <div class="app-nav__actions">
        <span class="app-nav__auth"></span>
      </div>
    </div>
  </header>
  <!--
    스크롤 보초. 상단바가 「맨 위인가」를 이것 하나로 안다(111절).
    ⚠️ 슬롯 밖(#app 직속)에 둔다 — 화면 안에 두면 숨은 화면에서 0x0 이 되어 함정 (43) 이 된다.
    ⚠️ 높이가 상단바와 같아야 「한 칸만큼 지나갔다」가 된다. 그래서 --app-nav-height 를 본다
       (110절에서 :root 로 올린 까닭이다).
  -->
  <div id="app-nav-sentinel" aria-hidden="true"></div>
  <p class="app-notice" role="status" hidden></p>
  <nav class="app-menu" data-open="false" aria-label="더 보기">
    <div class="app-menu__auth"></div>
    <button class="app-menu__link" type="button" data-screen="home">홈</button>
    <button class="app-menu__link" type="button" data-screen="studio">홍보물 만들기</button>
    <button class="app-menu__link" type="button" data-screen="dashboard">성과</button>
    <button class="app-menu__link" type="button" data-screen="gallery">관광 데이터</button>
  </nav>
  <!--
    본문 슬롯. 상단바 아래에서 화면이 갈아 끼워지는 자리다(103절).
    좌우 여백을 주지 않는다(100절 (2)) — 창 폭 = 칸 폭이어야 @media 가 보는 값과
    화면이 실제로 쓰는 칸이 같다. 스타일과 그 까닭은 styles.css 의 #app-screen-slot 에 있다.
    여기에 기준점을 옮기는 속성(transform 계열 등)을 걸지 마라 — 안쪽 fixed 가 뷰포트를
    떠난다(102절). verify-fixed-containing-block.ts 가 이 id 를 이 마크업에서 읽어 간다.
    탭바(app-tabbar)는 밖에 둔다 — fixed 이고 화면이 아니라 셸에 속한다.
  -->
  <div id="app-screen-slot">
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
  !deckScreen || !deckRoot ||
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
/**
 * popstate(뒤로·앞으로 가기)로 화면을 옮기는 동안 켠다. showScreen() 이 이 값을 보고
 * pushState 대신 주소를 그대로 두거나(이미 브라우저가 옮겨 둔 자리라 같음) replaceState 로
 * 고친다 — 안 그러면 뒤로 가기 한 번이 새 기록을 또 쌓아 두 번째 뒤로 가기부터 어긋난다.
 */
let isSyncingFromPopState = false;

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
 * 부팅 때 임시로 고른 화면(랜딩 등)이 진짜 화면으로 바뀌는 깜빡임을 가리던
 * 덮개를 없앤다(index.html · styles.css #boot-veil). 애매하지 않은 화면은
 * 곧장, 애매한 화면(아래 부팅부의 pendingUrlScreen·랜딩↔홈)은 그 답이
 * 정해진 뒤에 부른다. 이미 없앤 뒤에 또 불러도 안전하다(요소가 없으면 아무 일도 안 한다).
 */
function hideBootVeil(): void {
  document.getElementById("boot-veil")?.setAttribute("hidden", "");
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
 * URL 기반 라우팅 동기화 — 화면 ↔ 주소 매핑.
 *
 * ⚠️ landing 과 home 은 같은 자리("/")를 쓴다. 어느 쪽인지는 로그인 여부가 정하고
 *    그 판정은 이미 landingScreenFor() 하나에 있다 — 여기서 다시 가르지 않는다.
 * ⚠️ 이 표는 화면 목록(main.ts)에서만 쓴다. feature 는 여전히 promhub:navigate 로만
 *    화면을 옮기고 주소를 직접 만들지 않는다 — 계약이 늘지 않는다.
 */
const SCREEN_PATHS: Record<Screen, string> = {
  landing: "/",
  home: "/",
  deck: "/deck",
  studio: "/studio",
  feed: "/feed",
  gallery: "/gallery",
  dashboard: "/dashboard",
  shortform: "/shortform",
  photos: "/photos",
  settings: "/settings",
  "my-page": "/my-page",
  login: "/login",
};

function pathForScreen(screen: Screen): string {
  return SCREEN_PATHS[screen];
}

/** "/" 는 landingScreenFor() 가 가른다. 그 밖의 알 수 없는 주소는 undefined — 호출부가 랜딩으로 되돌린다. */
function screenForPath(pathname: string): Screen | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalized === "/") return landingScreenFor();
  const match = (Object.entries(SCREEN_PATHS) as Array<[Screen, string]>)
    .find(([screen, path]) => path === normalized && screen !== "landing" && screen !== "home");
  return match?.[0];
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
          <!-- ⚠️ 「제작 계정」 배지를 걷었다 — 계정 종류가 하나뿐이라 알려 줄 것이 없었다.
               필요하면 마이페이지 「내 정보」에 같은 값이 있다(my-page.ts 의 「계정 종류」). -->
          <span class="account-menu__head-name">${escapeHtml(user.name)}</span>
        </p>
        <button class="account-menu__item" type="button" role="menuitem" data-screen="my-page">마이페이지</button>
        <button class="account-menu__item" type="button" role="menuitem" data-account-action="logout">로그아웃</button>
      </div>
    </div>`;

  // ⚠️ 「제작」 배지를 걷었다 — 계정 종류가 하나뿐이라 알려 줄 것이 없다.
  //    계정 메뉴 쪽 배지도 같은 이유로 함께 뺐다.
  appMenuAuth!.innerHTML = `<span class="app-nav__user">${escapeHtml(user.name)}</span>`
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
  const locked = role !== "creator";
  for (const link of lockableLinks) {
    const screen = link.dataset.screen;
    if (screen !== "deck" && screen !== "studio" && screen !== "dashboard") continue;
    link.hidden = locked;
    // ⚠️ 라벨만 감추면 캐럿과 패널이 남는다 — 하위 메뉴가 붙은 라벨은 그룹째 감춘다(74절).
    const group = link.closest<HTMLElement>(".app-nav__group");
    if (group && group.querySelector(".app-nav__link") === link) group.hidden = locked;
  }
}

/* ── 상단바 하위 메뉴 — 74절 ────────────────────────────────────
   ⚠️ 다시 그리지 않는다. 여닫기는 속성 셋만 바꾼다(data-open · aria-expanded · hidden) —
      rail.ts 의 applyFeedMenu 와 main 의 계정 메뉴가 이미 같은 방식이고, 다시 그리면
      lockableLinks(모듈 로드 때 한 번 잡는 배열)에서 새 노드가 빠진다.
   ⚠️ 한 번에 하나만 연다. 시안이 `nav: 'workspace' | 'feed' | null` 하나로 관리하라고 정했다. */
let openNavGroup: string | undefined;

/**
 * 무엇이 열었는가. ⚠️ 이것이 없으면 호버와 클릭이 서로를 취소한다 —
 * 마우스가 캐럿으로 오면 mouseenter 가 먼저 열고, 이어진 클릭이 「이미 열렸다」고 보고
 * 닫아 버린다. 마우스가 그 위에 있는 한 mouseenter 가 다시 안 와서 영영 못 연다(실측).
 *
 * 그래서 **호버로 열린 것을 클릭이 닫지 않는다.** 클릭은 「고정」으로 승격시키고,
 * 고정된 것은 마우스가 떠나도 열려 있다가 밖을 누를 때 닫힌다 — 시안이 정한 규칙이다.
 */
let openNavBy: "hover" | "click" | undefined;

const applyNavGroups = (): void => {
  for (const group of document.querySelectorAll<HTMLElement>(".app-nav__group")) {
    const open = group.dataset.navGroup === openNavGroup;
    group.dataset.open = String(open);
    group.querySelector("[data-nav-toggle]")?.setAttribute("aria-expanded", String(open));
    const panel = group.querySelector<HTMLElement>(".app-nav__panel");
    // ⚠️ hidden 이 아니라 inert 다. hidden 은 `display: none` 이라 열 때 아무것도 못 움직인다 —
    //    닫힌 상태를 CSS 가 그릴 수 있어야 「높이 0 → 제 높이」로 부드럽게 펼 수 있다.
    //    inert 는 포커스와 보조기기 노출을 hidden 과 같이 끊어 준다(레일이 63절에서 쓰는 그것).
    if (panel) panel.inert = !open;
  }
};

/**
 * ⚠️ 여닫으면 **활성 표시도 따라가야 한다** — 하위가 보일 때는 부모가 양보하기 때문이다
 *    (`syncNavActive` ㉡). 안 부르면 패널을 닫았는데 상단바에 아무 표시가 없다.
 * ⚠️ `syncNavActive` 는 아래에 선언돼 있다. 함수 선언이 아니라 `const` 라 **부를 때는 이미 있다**
 *    (여닫기는 사용자 입력으로만 일어난다).
 */
const closeNavGroups = (): void => {
  if (openNavGroup === undefined) return;
  openNavGroup = undefined;
  openNavBy = undefined;
  applyNavGroups();
  syncNavActive(document.documentElement.dataset.screen as Screen);
};

/**
 * 「성과」 아이콘을 다시 뽑아 그 자리에 밀어 넣는다.
 *
 * ⚠️ 닫혀 있던 것이 **열리는 순간에만** 부른다. 이미 열린 것을 다시 부르면
 *    (호버로 열린 뒤 이어진 클릭이 그렇다) 손도 안 댄 그림이 눈앞에서 바뀐다.
 * ⚠️ 그 감싸개가 없는 그룹(피드)에서는 아무 일도 안 한다.
 */
const rerollDashboardIcon = (key: string): void => {
  const slot = document.querySelector<HTMLElement>(
    `.app-nav__group[data-nav-group="${key}"] [data-random-icon="dashboard"]`,
  );
  if (!slot) return;
  dashboardIcon = pickDashboardIcon(dashboardIcon);
  slot.innerHTML = navIcon(dashboardIcon, "app-nav__subicon");
};

const openNavGroupBy = (key: string, by: "hover" | "click"): void => {
  if (openNavGroup !== key) rerollDashboardIcon(key);
  openNavGroup = key;
  openNavBy = by;
  applyNavGroups();
  syncNavActive(document.documentElement.dataset.screen as Screen);
};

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

/**
 * 홈에서 어디까지 내려가 있었는지. **홈만 기억한다.**
 *
 * ⚠️ 왜 홈만인가 — 홈이 압도적으로 길다. 1440×900 에서 홈 `docH` 는 **뷰포트 6.5개**이고,
 *    홈에서 누를 수 있는 것 **26개 중 24개가 첫 화면 밖**이다. 가장 깊은 화면 전환 고리는
 *    **4235px(5번째 화면)의 「자세히 →」**(성과행)다. 맨 위로 돌려보내면 거기까지
 *    **4.7화면을 다시 내려가야 한다**(103절 실측).
 * ⚠️ 도구 화면은 1.2~2.7화면이라 기억할 값이 작고, 오히려 「새 화면인데 중간부터 보임」이
 *    어색하다. 그래서 도구 화면으로 들어갈 때는 늘 맨 위다.
 * ⚠️ 새로고침하면 잃는다 — 일부러 그렇다. 저장소에 해시 라우팅이 0건이라
 *    「돌아온 것」과 「새로 연 것」을 가릴 방법이 없고, 새로 연 쪽을 기본으로 둔다.
 */
let homeScrollY = 0;

/**
 * ⚠️⚠️ **하위가 있는 그룹의 이름.** ③(리더보드 합치기)이 정해지면 **이 한 줄만 갈아 끼운다.**
 *
 * 회의에서 「워크스페이스를 리더보드로 바꾸고 성과를 그 안으로」가 논의 중이다. 그러면
 * 피드 하위가 **다른 그룹 밑으로** 갈 수 있다. 그때 `navGroupOf` 만 바꾸면 되게 이름을 뺀다 —
 * `NAV_ITEMS` 의 한 블록을 옮기고 여기 한 줄을 고치는 것이 전부다(108절).
 */
const SCOPED_GROUP = "feed";

/**
 * 상단바 활성 표시.
 *
 * ⚠️⚠️ **`data-screen` 만으로는 못 가른다.** 「내 피드」와 「전체 피드」는 **같은 화면**이라
 *    셋(부모 + 하위 둘)이 한꺼번에 켜진다 — 그것이 **V18** 이다.
 * ⚠️ 부모와 하위가 **세로로 1px 간격**이라 흰 면 두 개가 맞닿는다(실측). 레일에서
 *    `6317c8b` 가 같은 것을 `parentActive` 로 갈랐다. **상단바도 같은 상황이다.**
 *
 * 규칙 둘:
 *   ㉠ **하위끼리** — `data-feed-scope` 가 지금 갈래와 같은 것만 켠다.
 *   ㉡ **부모** — 하위가 **보일 때**(패널이 열림) 부모는 끈다. 접혀 있으면 부모가 받는다.
 *      ⚠️ 안 그러면 피드에 있는데 상단바 어디에도 표시가 없다.
 */
let navScope: "mine" | "all" = "all";

const syncNavActive = (screen: Screen): void => {
  for (const link of navLinks) {
    const group = link.closest<HTMLElement>(".app-nav__group");
    const scoped = group?.dataset.navGroup === SCOPED_GROUP;
    const onScreen = link.dataset.screen === screen;
    const isChild = Boolean(link.dataset.feedScope);
    let isCurrent = onScreen;
    if (scoped && isChild) isCurrent = onScreen && link.dataset.feedScope === navScope;
    else if (scoped && onScreen) isCurrent = group?.dataset.open !== "true";
    link.classList.toggle("app-nav__link--active", isCurrent);
    if (isCurrent) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
};

const showScreen = (screen: Screen, moveFocus = true): void => {
  // ⚠️ `hidden` 을 바꾸기 **전에** 읽는다. 숨긴 뒤에는 문서가 짧아져 스크롤 값이 날아간다.
  const leavingHome = document.documentElement.dataset.screen === "home" && screen !== "home";
  if (leavingHome) homeScrollY = window.scrollY;

  for (const name of Object.keys(screens) as Screen[]) {
    screens[name].hidden = name !== screen;
  }
  syncNavActive(screen);
  for (const item of tabBarItems) {
    const isCurrent = item.dataset.screen === screen;
    item.classList.toggle("app-tabbar__item--active", isCurrent);
    if (isCurrent) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
  notice.hidden = true;
  closeMenu();
  closeAppMenu();
  closeNavGroups();
  document.documentElement.dataset.screen = screen;
  document.title = SCREEN_TITLES[screen];
  /**
   * URL 기반 라우팅 동기화 — 화면이 바뀔 때마다 주소도 따라간다. 새로고침·주소
   * 직접 입력·링크 공유가 이 한 곳에서 전부 갈린다(showScreen() 이 실제로 화면을
   * 바꾸는 유일한 자리이므로, 권한 가드가 다른 화면으로 돌려보낸 경우도 그 결과
   * 화면의 주소로 자동으로 맞는다 — 가드 분기마다 따로 챙길 필요가 없다).
   *
   * ⚠️ moveFocus === false 는 "사람이 지금 막 고른 화면이 아니다"라는 신호로도
   *    쓴다 — 첫 진입(세션 복원 전 임시 화면)과 복원 뒤 재조정이 그 둘뿐이다
   *    (main.ts 부팅부 참조). 그런 조용한 보정과 popstate 는 pushState 로 새
   *    기록을 쌓지 않고 replaceState 로 주소만 맞춘다.
   */
  const nextPath = pathForScreen(screen);
  if (window.location.pathname !== nextPath) {
    if (isSyncingFromPopState || !moveFocus) window.history.replaceState({}, "", nextPath);
    else window.history.pushState({}, "", nextPath);
  }
  /**
   * ⚠️⚠️ `behavior` 는 **`"instant"`** 여야 한다. `"auto"` 는 「즉시」가 아니라
   *    **「CSS 를 따른다」**는 뜻이고, 이 저장소는 `html { scroll-behavior: smooth }`
   *    다(`styles.css:325`). 그래서 `"auto"` 로 두면 화면이 바뀐 뒤에도 스크롤이
   *    **주르륵 흘러간다.**
   * ⚠️ 흘러가는 동안 문서 높이가 출렁여서 **자리를 놓친다** — 떠나는 화면이
   *    `transition: display allow-discrete` 로 280ms 더 남아 둘이 겹치기 때문이다.
   *    실측: 성과 → 홈 에서 `docH` 가 6569 → 7922 → 5841 로 움직였고,
   *    그 사이에 잘려 4235 를 부탁했는데 **4070** 에 섰다(103절).
   * ⚠️ 이것은 이번에 **만든** 문제가 아니라 **드러낸** 것이다 — 원래 `"auto"` 였고
   *    도구 화면은 짧아 눈에 안 띄었다.
   */
  window.scrollTo({ top: screen === "home" ? homeScrollY : 0, behavior: "instant" });
  // ⚠️ `preventScroll` 가 꼭 있어야 한다. 없으면 포커스가 화면 머리로 끌고 가 방금 맞춘 자리를 지운다.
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
  // ⚠️ 물러날 자리는 landingScreenFor() 가 정한다 — 로그아웃한 사람은 랜딩, 로그인한 사람은 홈이다.
  if (screen === "deck" && getCurrentUser()?.role !== "creator") {
    showScreen(landingScreenFor());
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

/**
 * 뒤로·앞으로 가기. 새 계약을 만들지 않고 기존 promhub:navigate 를 그대로 다시 쏜다 —
 * 그래야 위 권한 가드(로그인 여부·제작 계정 여부)를 다시 통과한다. 예를 들어 로그인한
 * 채로 /dashboard 를 보다가 로그아웃한 뒤 뒤로 가기를 누르면, 주소만 보고 곧장
 * showScreen("dashboard") 를 부르는 대신 이 가드를 거쳐 올바르게 막힌다.
 */
window.addEventListener("popstate", () => {
  const screen = screenForPath(window.location.pathname) ?? landingScreenFor();
  isSyncingFromPopState = true;
  window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  isSyncingFromPopState = false;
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


window.addEventListener("promhub:auth-changed", () => {
  renderNavActions();
  syncNavVisibility();

  // 홍보 계정으로 홍보물을 만들다가 로그아웃(또는 탈퇴)하면 지금 보고 있는 화면으로
  // 가는 메뉴가 사라진다. 그대로 두면 아무도 못 오는 화면에 혼자 남아, 저장은 401로
  // 실패하는데 화면은 멀쩡해 보이는 상태가 된다. 그래서 물러난다.
  //
  // ⚠️⚠️ 물러날 자리는 landingScreenFor() 가 정한다 — **여기서 "home" 을 못 박지 않는다.**
  //    자격을 잃는 길은 둘이고 답이 다르다: **로그아웃했으면 랜딩** · **일반 계정으로 로그인해
  //    있으면 홈**이다. 그 판정이 이미 그 함수 하나에 있다.
  //
  // ⚠️ 여기 「홈은 로그인하지 않은 사람이 있을 자리」라고 적혀 있었는데 **틀린 말이 됐다** —
  //    71절이 랜딩을 만든 뒤로 그 자리는 랜딩이다. 그 주석이 남아 있는 동안
  //    로그아웃한 사람이 **로그인 전용 화면인 홈**에 머물렀다(80절 뒤 정리에서 실측).
  //
  // 로그인 화면으로 안 보내는 판단은 그대로다 — 방금 스스로 나간 사람에게 곧바로
  // 다시 들어오라고 하는 꼴이 된다. 랜딩의 CTA 가 그 길을 안내한다.
  const onStudio = document.documentElement.dataset.screen === "studio";
  if (onStudio && getCurrentUser()?.role !== "creator") {
    showScreen(landingScreenFor());
    showNotice("로그아웃했습니다. 홍보물을 만들려면 홍보물 제작 계정으로 다시 로그인해 주세요.");
  }

  const onDashboard = document.documentElement.dataset.screen === "dashboard";
  if (onDashboard && getCurrentUser()?.role !== "creator") {
    showScreen(landingScreenFor());
    showNotice("성과 리더보드는 홍보물 제작 계정만 이용할 수 있습니다.");
  }

  // deck도 같다. 로그아웃하면 레일의 계정 카드가 빈 채로 남고 메뉴 절반이
  // 잠긴 화면이 되므로 물러난다.
  const onDeck = document.documentElement.dataset.screen === "deck";
  if (onDeck && getCurrentUser()?.role !== "creator") {
    showScreen(landingScreenFor());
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
  if (!target?.closest(".app-nav__group")) closeNavGroups();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (appNav.dataset.menuOpen === "true") closeMenu();
    if (appMenu.dataset.open === "true") closeAppMenu();
  }

  /* 상단바 하위 메뉴 — 계정 메뉴와 같은 규칙이다(74절).
     ⚠️ rail 은 하위 메뉴에 키보드가 0건이라 따를 수 없었다. 여기 계정 메뉴가
        Esc + 포커스 복귀 · 화살표 순환을 갖춘 저장소의 유일한 완전한 메뉴다. */
  const navGroup = openNavGroup
    ? document.querySelector<HTMLElement>(`.app-nav__group[data-nav-group="${openNavGroup}"]`)
    : (event.key === "ArrowDown"
      ? document.activeElement?.closest<HTMLElement>(".app-nav__group") ?? null
      : null);

  if (navGroup) {
    if (event.key === "Escape") {
      closeNavGroups();
      navGroup.querySelector<HTMLElement>("[data-nav-toggle]")?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // ↓ 로 열고, 열린 뒤에는 항목 사이를 순환한다.
      if (openNavGroup === undefined && event.key === "ArrowDown") {
        event.preventDefault();
        openNavGroupBy(navGroup.dataset.navGroup!, "click");
        navGroup.querySelector<HTMLElement>(".app-nav__panel-item")?.focus();
        return;
      }
      const items = Array.from(navGroup.querySelectorAll<HTMLElement>(".app-nav__panel-item"))
        .filter((item) => !item.hidden);
      if (items.length === 0) return;
      event.preventDefault();
      const current = items.findIndex((item) => item === document.activeElement);
      const last = items.length - 1;
      const next = event.key === "ArrowDown"
        ? (current >= last ? 0 : current + 1)
        : (current <= 0 ? last : current - 1);
      items[next].focus();
      return;
    }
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

  // 캐럿만 여닫는다. 라벨은 아래 button[data-screen] 처리로 내려가 그대로 이동한다.
  const navToggle = target?.closest<HTMLElement>("[data-nav-toggle]")?.dataset.navToggle;
  if (navToggle) {
    // ⚠️ 호버로 열린 것은 닫지 않고 「고정」으로 올린다 — 위 openNavBy 주석 참고.
    if (openNavGroup === navToggle && openNavBy === "click") closeNavGroups();
    else openNavGroupBy(navToggle, "click");
    return;
  }

  const accountAction = target?.closest<HTMLElement>("[data-account-action]")?.dataset.accountAction;
  if (accountAction) closeAccountMenu();

  if (accountAction === "logout") {
    void logout().finally(() => {
      setCurrentUser(null);
      // ⚠️ landingScreenFor() 를 쓴다 — 여기서 "home" 을 못 박으면 **로그아웃한 사람이
      //    로그인 전용 화면에 남는다.** 새로고침하면 랜딩으로 가는데 눌렀을 때만 홈이라
      //    같은 상태가 경로에 따라 다르게 보였다(실측).
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: landingScreenFor() } }));
    });
    return;
  }

  if (accountAction === "withdraw") {
    // finally 로 두면 비밀번호가 틀려 실패해도 "완료"라고 알리고 로그아웃시킨다.
    // 성공했을 때만 뒷정리한다.
    withdrawDialog(async (username, password) => {
      await withdraw(username, password);
      setCurrentUser(null);
      // 탈퇴하면 계정이 없다 — 로그아웃과 같은 자리로 간다.
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: landingScreenFor() } }));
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
    // 피드 하위(내 피드 · 전체 피드)는 **갈래를 먼저 알린다.** 화면은 같고 갈래만 다르다.
    const scope = trigger.dataset.feedScope;
    if (scope === "mine" && !getCurrentUser()) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "login" } }));
      showNotice("내 피드는 로그인한 뒤 볼 수 있습니다.");
      return;
    }
    if (scope === "mine" || scope === "all") {
      navScope = scope;
      window.dispatchEvent(new CustomEvent("promhub:feed-scope-selected", { detail: { scope } }));
    }
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
    return;
  }

  const label = trigger.dataset.notice;
  if (label) {
    closeMenu();
    showNotice(`${label} 기능은 준비 중입니다. 준비가 끝나는 대로 이 화면에서 바로 이용할 수 있습니다.`);
  }
});

/**
 * 마우스를 올리면 열린다 — 시안이 요구하는 넷 중 하나(클릭·터치·키보드는 위에서 처리).
 *
 * ⚠️⚠️ 리스너 자체를 `(hover: hover)` 로 가른다. CSS 만 미디어 쿼리로 감싸고 리스너를 그냥 달면
 *      터치 기기에서도 붙어, 탭한 뒤 메뉴가 열린 채 눌러붙는다 — 40절 미결의 그 결함이
 *      메뉴 전체에 생긴다. photo-slides 가 prefers-reduced-motion 을 같은 방식으로 다룬다.
 */
const canHover = window.matchMedia("(hover: hover)");
const wireNavHover = (): void => {
  for (const group of document.querySelectorAll<HTMLElement>(".app-nav__group")) {
    if (group.dataset.hoverWired === "true") continue;
    group.dataset.hoverWired = "true";
    group.addEventListener("mouseenter", () => {
      if (canHover.matches) openNavGroupBy(group.dataset.navGroup!, "hover");
    });
    group.addEventListener("mouseleave", () => {
      // 클릭으로 고정한 것은 마우스가 떠나도 열어 둔다. 밖을 누를 때 닫힌다.
      if (canHover.matches && openNavBy === "hover") closeNavGroups();
    });
  }
};
wireNavHover();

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
/**
 * ⚠️⚠️ **레일을 걷었다**(104절). `mountRail(appRailRoot)` 가 여기 있었다.
 *
 * 회의에서 「상단바는 그대로 두고 그 아래 본문만 갈아 끼운다」로 정해졌다.
 * 상단바에서 메뉴 이동이 되므로 레일이 할 일이 없어진다 — 둘은 **메뉴가 같았다.**
 * ⚠️ `rail.ts` 는 **지우지 않았다.** 팀원 구역이고 방금 고쳐진 파일이라
 *    되돌리기 쉬운 쪽을 골랐다. 아무도 부르지 않으므로 번들에서 빠진다.
 *    **지울지는 팀과 정한다**(미결).
 */
/**
 * ⚠️⚠️ **상단바에 SNS 연결 채널 수를 띄운다**(112절).
 *
 * 레일에 있던 「SNS 연결 · N / M 채널」이 레일을 걷으면서(104절) 함께 사라졌다.
 * 팀이 다시 보고 싶다고 해서 **상단바로 옮긴다.**
 *
 * ⚠️⚠️ **아무것도 안 부른다. 듣기만 한다.** 계정만 주는 서버 자리가 없어 그 값은
 *    성과가 받는 묶음 안에 들어 있는데, **홈도 같은 묶음을 이미 받고 있었다**
 *    (`home.ts` 의 `fetchLeaderboard(days)`). 그것을 안 쓰고 또 부르는 것이 40절 자리다.
 *    ⇒ 홈·성과·마이페이지가 받을 때 `promhub:social-accounts-loaded` 를 쏘고,
 *      여기는 **그것만 줍는다. 호출이 0건 는다.**
 *
 * ⚠️ 「받아 달라」고 부탁하는 길(`promhub:social-accounts-request`)도 있지만 **안 쓴다.**
 *    둘 다 두면 부팅 순서에 따라 호출이 0건일 때도 1건일 때도 생겨 **재현이 안 된다.**
 *    안전해 보이는 쪽이 오히려 나쁘다.
 * ⚠️ 그래서 값이 안 오면 **칩이 안 뜬다.** 조용히 틀린 값이 뜨는 것보다 낫다 — 새 경로가
 *    생겨 홈·성과·마이페이지를 어디도 안 지나면 여기가 빈다. 그때 이 주석을 보라.
 *
 * ⚠️ 「4」를 박지 않는다 — **받은 배열 길이**를 쓴다. 서버(`leaderboard-routes.ts` 의
 *    `PLATFORMS`)가 채널을 늘리면 저절로 따라간다.
 * ⚠️ 0개도 숨기지 않는다 — `0 / 4` 가 「연결하라」는 신호다.
 * ⚠️ 실패하면 **조용히 숨긴다.** 상단바는 오류를 띄우는 자리가 아니다.
 */
const watchSocialCount = (): void => {
  /**
   * 자리가 **둘**이다 — 넓은 폭의 상단바 칩과, 좁은 폭에서 메뉴가 들어가는 서랍 항목.
   * CSS 가 폭으로 갈라 한 번에 하나만 보인다. 값은 여기서 둘 다 채운다.
   */
  const slots = [...document.querySelectorAll<HTMLElement>(".app-nav__sns")];
  if (slots.length === 0) return;
  const slot = slots[0]!;

  const clear = (): void => {
    for (const el of slots) {
      el.hidden = true;
      el.innerHTML = "";
      el.removeAttribute("title");
      el.removeAttribute("aria-label");
    }
  };

  const draw = (accounts: SocialAccount[]): void => {
    if (!getCurrentUser()) { clear(); return; }
    const connected = accounts.filter((account) => account.connected).length;
    // ⚠️⚠️ **「SNS」를 뗄 수 없다.** 숫자 둘만 두었더니 화면에서 **쪽 번호로 읽혔다**(눈으로 확인).
    //    히어로 오른쪽 아래에 슬라이드 점이 있어 더 그랬다.
    // ⚠️ 처음에 「글자만」으로 정한 근거는 **「좁으니 가장 짧아야 한다」였고 그것이 틀렸다** —
    //    좁은 폭(≤1023)에서는 어차피 숨긴다. 보이는 폭에는 384px 이 빈다(112절, 함정 (22)).
    /**
     * ⚠️⚠️ **연결된 채널의 로고를 그대로 보인다.** 「2 / 4」만으로는 **무엇이** 연결됐는지
     *    알 수 없어 결국 눌러 봐야 했다. 로고가 있으면 안 눌러도 읽힌다.
     * ⚠️ 로고는 `platform-icons.ts` 한 벌에서 온다 — 성과 화면·배포한 글 표와 같은 것이다.
     *    여기서 다시 그리면 같은 채널이 화면마다 다르게 생긴다(그 파일 주석이 적은 자리).
     * ⚠️ 하나도 연결 안 했으면 로고가 없으니 **글자가 그 자리를 대신한다** —
     *    빈 칩은 「연결하라」는 신호를 못 준다.
     */
    /**
     * ⚠️⚠️ **「SNS」를 떼지 않는다** — 112절이 잡은 자리다.
     *    숫자 둘만 두면 화면에서 쪽 번호로 읽힌다.
     * ⚠️ 한때 연결된 채널의 로고를 나란히 보였다가 다시 뺐다 —
     *    네 개를 다 이으면 137px 이 되어 상단바에서 길었다(실측 137 -> 60).
     *    「어느 채널인가」는 눌러 들어가면 바로 보이므로 여기까지 둘 자리가 아니다.
     *    로고를 되살리려면 platformLogoMarkup 을 다시 여기 붙이면 된다.
     */
    const html = `<span class="app-nav__sns-label">SNS</span><span class="app-nav__sns-count">${connected}/${accounts.length}</span>`;
    // 오래 머무는 손과 읽는 기계에는 전문을 준다.
    // ⚠️ title 은 **마우스에만 나온다.** 화면에 보이는 것이 스스로 말해야 하는 까닭이다.
    const full = `SNS 연결 ${connected} / ${accounts.length} 채널 · 눌러서 관리`;
    for (const el of slots) {
      el.innerHTML = html;
      el.title = full;
      el.setAttribute("aria-label", full);
      el.hidden = false;
    }
  };

  window.addEventListener("promhub:social-accounts-loaded", (event) => {
    const accounts = (event as CustomEvent<{ accounts?: SocialAccount[] }>).detail?.accounts;
    if (!Array.isArray(accounts) || accounts.length === 0) return;
    draw(accounts);
  });
  window.addEventListener("promhub:social-accounts-failed", clear);
  // ⚠️ 연결·해제가 나면 성과가 다시 받아 알린다. 여기서는 낡은 값을 지우고 기다린다 —
  //    부탁하지 않으므로 호출이 안 는다.
  window.addEventListener("promhub:social-accounts-changed", clear);
  /**
   * 로그아웃하면 숨긴다.
   *
   * ⚠️⚠️ **재로그인만으로는 다시 안 뜬다 — 새로고침해야 뜬다**(실측, 112절).
   *    홈은 `started` 가드로 **한 세션에 한 번만** 부르기 때문이다(`home.ts:1109`,
   *    `1718da5` 부터 그랬다). 그래서 재로그인 뒤에는 알려 주는 쪽이 없다.
   * ⚠️ **여기서 부탁해 메우지 않는다.** 길이 둘이면 부팅 순서에 따라 호출이 0건일 때도
   *    1건일 때도 생겨 재현이 안 된다(112절 (2)). 홈의 문제는 홈에서 고친다.
   * ⚠️ 같은 가드 탓에 **성과판도 낡은 값이 그대로 남는다.** 칩만의 일이 아니다.
   */
  /**
   * 로그인했지만 **아직 값이 안 온** 사이.
   *
   * ⚠️⚠️ 실측에서 로그인 뒤 칩이 뜨기까지 **3.5초**가 걸렸다(SNS 성과를 함께 받는
   *    묶음이라 느리다). 읽기만 하던 때는 늦게 떠도 됐지만, **누르는 길이 된 지금은
   *    그 3.5초 동안 「없는 것」으로 보인다** — 실제로 그렇게 보고받았다.
   * ⚠️ 그래서 자리를 먼저 잡고 값만 나중에 채운다. 「··」는 모른다는 뜻이지
   *    틀린 값이 아니다 — 「조용히 틀린 값이 뜨는 것보다 낫다」(112절)를 어기지 않는다.
   * ⚠️ 이때도 누를 수 있다. 가는 곳(마이페이지 탭)은 이 값과 상관없이 열린다.
   */
  const waiting = (): void => {
    for (const el of slots) {
      el.innerHTML = '<span class="app-nav__sns-label">SNS</span><span class="app-nav__sns-count">··</span>';
      el.title = "SNS 연결 상태를 확인하는 중입니다";
      el.setAttribute("aria-label", el.title);
      el.hidden = false;
    }
  };

  window.addEventListener("promhub:auth-changed", () => {
    if (!getCurrentUser()) { clear(); return; }
    // 이미 값이 있으면 그대로 둔다 — 같은 사람의 값이 갱신될 때 칩이 깜빡이지 않게.
    if (slot.hidden) waiting();
  });
  // 새로고침으로 들어온 경우도 같은 길이다 — initAuthState 가 세션을 복원하면서
  // setCurrentUser 로 promhub:auth-changed 를 쏘므로 위 리스너가 받는다(auth-state.ts:65).
  // ⚠️ restoredAuth 를 여기서 보지 않는다. watchSocialCount() 는 그 const 보다 **먼저**
  //    불리므로(main.ts 의 호출 순서) 건드리면 TDZ 로 터진다.

  /**
   * 누르면 **마이페이지의 「SNS 연결」 탭**으로 간다.
   *
   * ⚠️ 성과 화면의 계정 관리창을 열지 않는다 — 연결·해제는 그 탭이 맡고,
   *    OAuth 가 돌아오는 자리도 거기다. 두 길을 두면 같은 일을 두 화면이 한다.
   */
  const goToSocialTab = (): void => {
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "my-page" } }));
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent("promhub:my-page-tab", { detail: { tab: "social" } }));
    });
  };
  for (const el of slots) el.addEventListener("click", goToSocialTab);
};

/**
 * ⚠️⚠️ **상단바가 「맨 위인가」를 표시로 알린다**(111절).
 *
 * 맨 위 — 그라데이션(불투명). **상단바와 본문이 또렷이 갈린다.**
 * 스크롤 뒤 — 반투명 + blur. **아래 내용이 비친다.**
 *
 * ⚠️ `IntersectionObserver` 를 쓴다 — **매 프레임 안 돈다.** 경계를 넘을 때만 부른다.
 *    `home.ts` 의 `revealOnScroll` 과 같은 방식이고 없을 때의 폴백도 같은 꼴이다.
 * ⚠️ 보초가 **슬롯 밖**이라 화면을 바꿔도 살아 있다 — 함정 (43) 을 안 만든다.
 * ⚠️ 전환 지점은 **보초 높이를 막 넘는 첫 픽셀**이다(실측 1440: 68px · ≤699: 59px).
 *    1px 만 움직여도 바뀌면 떨리고, 히어로 높이로 잡으면 화면마다 규칙이 달라진다.
 * ⚠️ 관찰자가 없으면 **스크롤 뒤 상태로 둔다** — 맨 위 전용 그라데이션이 안 나올 뿐
 *    지금까지 쓰던 모습이라 덜 놀랍다.
 */
const watchNavScroll = (): void => {
  const sentinel = document.querySelector<HTMLElement>("#app-nav-sentinel");
  const mark = (atTop: boolean): void => {
    document.documentElement.dataset.navScrolled = String(!atTop);
  };
  if (!sentinel || !("IntersectionObserver" in window)) {
    mark(false);
    return;
  }
  // ⚠️ 보초가 조금이라도 보이면 「맨 위」다. 완전히 벗어나야 바뀐다.
  new IntersectionObserver((entries) => {
    for (const entry of entries) mark(entry.isIntersecting);
  }).observe(sentinel);
};

watchNavScroll();
watchSocialCount();
mountMobileApp();

renderNavActions();
syncNavVisibility();
const restoredAuth = initAuthState();

// mountMobileApp()이 네이티브 앱일 때 <html>에 동기적으로 native-shell을 붙여둔다.
// 앱에서는 "만든 걸 확인"하는 용도가 우선이라 피드로 시작하고, 웹은 지금처럼 홈으로 시작한다.
/**
 * URL 기반 라우팅 동기화 — 새로고침·주소 직접 입력이 같은 화면으로 돌아온다.
 * ⚠️ 이 시점은 세션 복원 전이라 deck·studio·dashboard 처럼 자격이 필요한 화면인지
 *    아직 모른다. 그 셋은 일단 landingScreenFor() 로 띄워 두고 요청만 pendingUrlScreen 에
 *    적어 둔다 — 복원이 끝난 뒤 promhub:navigate 로 다시 물어야 위 권한 가드를 탄다.
 *    자격이 필요 없는 화면(feed·gallery·my-page 등)은 곧장 보여준다.
 */
const initialScreenFromUrl = isNativeShell() ? undefined : screenForPath(window.location.pathname);
let pendingUrlScreen: Screen | undefined;
let bootScreen: Screen;
if (isNativeShell()) {
  bootScreen = "feed";
} else if (!initialScreenFromUrl) {
  bootScreen = landingScreenFor();
} else if (initialScreenFromUrl === "deck" || initialScreenFromUrl === "studio" || initialScreenFromUrl === "dashboard") {
  pendingUrlScreen = initialScreenFromUrl;
  bootScreen = landingScreenFor();
} else {
  bootScreen = initialScreenFromUrl;
}
showScreen(bootScreen, false);
/**
 * ⚠️ bootScreen 이 "애매한" 경우(landingScreenFor() 로 짐작만 한 경우)에만 덮개를
 *    남겨 둔다 — 세션 복원이 끝나야 진짜 답(홈이 될지·요청한 화면이 될지)을 알기
 *    때문이다. 그 답은 아래 restoredAuth.then() 이 정하는 순간 덮개를 없앤다.
 *    이미 확실한 화면(gallery·feed·login 등 인증과 무관한 화면)은 다시 바뀔 일이
 *    없으므로 곧장 없앤다 — 그런 화면까지 기다리게 하면 새로고침마다 헛되이 늦어진다.
 */
if (isNativeShell() || (initialScreenFromUrl !== undefined && pendingUrlScreen === undefined)) hideBootVeil();

/**
 * 외부 SNS OAuth 콜백은 서버를 거쳐 이 주소로 돌아온다. 세션 복원이 끝난 뒤에만
 * 움직여야 비로그인 접근 제한과 충돌하지 않는다.
 *
 * ⚠️⚠️ **계정 관리창(다이얼로그)을 다시 열지 않는다.** 연결·해제는 이제 마이페이지의
 *    「SNS 연결」 탭이 맡는다 — 돌아오자마자 「내 정보」 탭 위에 창이 겹쳐 뜨면
 *    방금 연결한 것이 어디에 반영됐는지 안 보인다(실측).
 *    **그 탭으로 데려간다.** 다이얼로그는 작업 홈의 「SNS 계정 연결」 단추가 아직 쓴다.
 * ⚠️ 연결을 시작한 화면(returnScreen)은 더 보지 않는다 — 어디서 시작했든 결과를
 *    확인할 곳은 그 탭 하나다. 저장해 둔 값은 지우기만 한다.
 */
void restoredAuth.then(() => {
  const parameters = new URLSearchParams(window.location.search);
  const socialResult = parameters.get("social");
  if (socialResult !== "connected" && socialResult !== "error") return;
  // ⚠️ OAuth 복귀가 우선이다 — "어디서 시작했든 결과를 확인할 곳은 그 탭 하나다"라는
  //    위 규칙과 같은 이유로, 주소가 마침 deck·studio·dashboard 였어도 그쪽으로 안 보낸다.
  pendingUrlScreen = undefined;
  window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);
  if (getCurrentUser()?.role === "creator") {
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "my-page" } }));
    // ⚠️ 화면이 붙은 뒤에 탭을 고른다. 같은 틱에 보내면 마이페이지가 아직 안 그려져 있다.
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent("promhub:my-page-tab", { detail: { tab: "social" } }));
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
  // 주소가 deck·studio·dashboard 를 가리켜 부팅 때 보류해 둔 요청이 있으면 이제(로그인
  // 여부를 아는 시점) promhub:navigate 로 다시 물어 권한 가드를 태운다 — 자격이 있으면
  // 그 화면으로, 없으면 가드가 정한 로그인·홈으로 간다. 아래 랜딩↔홈 재조정은 건너뛴다 —
  // 이 dispatch 가 이미 알맞은 화면(과 주소)으로 옮겨 둔다.
  if (pendingUrlScreen) {
    const requested = pendingUrlScreen;
    pendingUrlScreen = undefined;
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: requested } }));
    hideBootVeil();
    return;
  }
  const landing = landingScreenFor();
  const current = document.documentElement.dataset.screen;
  if ((current !== "home" && current !== "landing") || current === landing) {
    hideBootVeil();
    return;
  }
  showScreen(landing, false);
  hideBootVeil();
});
