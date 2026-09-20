import type { User } from "./types";
import { fetchCurrentUser } from "./auth-api";

const LOGIN_PERSISTENCE_KEY = "promhub:login-persistence";
const SOCIAL_OAUTH_RETURN_KEY = "promhub:social-oauth-return";
/**
 * "로그인 상태 유지"를 체크하지 않아도 **같은 탭 안에서는** 새로고침에 로그인이
 * 살아 있게 하는 열쇠. sessionStorage 라 새 탭·창에는 안 넘어가고 같은 탭을
 * 새로고침할 때만 남는다.
 *
 * 서버 쿠키는 로그인 상태 유지를 고르지 않으면 세션 쿠키로 발급된다. 이 표시는
 * 서버 세션의 수명을 정하지 않고, 같은 탭의 새로고침을 알아보는 데만 쓴다.
 */
const TAB_SESSION_KEY = "promhub:tab-session-active";

let currentUser: User | null = null;
let loginPersistenceEnabled = readLoginPersistence();

function readLoginPersistence(): boolean {
  try {
    return window.localStorage.getItem(LOGIN_PERSISTENCE_KEY) === "true";
  } catch {
    return false;
  }
}

function markTabSession(): void {
  try {
    window.sessionStorage.setItem(TAB_SESSION_KEY, "true");
  } catch {
    // 세션 저장소를 못 쓰는 브라우저에서는 새로고침 유지도 함께 포기한다.
  }
}

function clearTabSession(): void {
  try {
    window.sessionStorage.removeItem(TAB_SESSION_KEY);
  } catch {
    // 지울 것도 없다.
  }
}

function isTabSessionActive(): boolean {
  try {
    return window.sessionStorage.getItem(TAB_SESSION_KEY) === "true";
  } catch {
    return false;
  }
}

export function isLoginPersistenceEnabled(): boolean {
  return loginPersistenceEnabled;
}

export function setLoginPersistence(enabled: boolean): void {
  loginPersistenceEnabled = enabled;
  try {
    if (enabled) window.localStorage.setItem(LOGIN_PERSISTENCE_KEY, "true");
    else window.localStorage.removeItem(LOGIN_PERSISTENCE_KEY);
  } catch {
    // 저장소를 쓸 수 없는 브라우저에서는 현재 페이지에서만 선택값을 유지한다.
  }
}

export function markSocialOAuthReturnPending(): void {
  try {
    window.sessionStorage.setItem(SOCIAL_OAUTH_RETURN_KEY, "true");
  } catch {
    // 세션 저장소를 쓸 수 없는 브라우저에서는 기존 로그인 유지 설정에 맡긴다.
  }
}

export function isSocialOAuthReturnPending(): boolean {
  try {
    return window.sessionStorage.getItem(SOCIAL_OAUTH_RETURN_KEY) === "true";
  } catch {
    return false;
  }
}

function consumeSocialOAuthReturnPending(): boolean {
  const pending = isSocialOAuthReturnPending();
  if (!pending) return false;
  try {
    window.sessionStorage.removeItem(SOCIAL_OAUTH_RETURN_KEY);
  } catch {
    // 읽은 표시는 현재 초기화 흐름에서 이미 소비되므로 별도 처리가 필요 없다.
  }
  return true;
}

export function getCurrentUser(): User | null {
  return currentUser;
}

export function setCurrentUser(user: User | null): void {
  currentUser = user;
  if (!user) {
    setLoginPersistence(false);
    clearTabSession();
  } else {
    markTabSession();
  }
  window.dispatchEvent(new CustomEvent("promhub:auth-changed", { detail: { user } }));
}

export async function initAuthState(): Promise<void> {
  const isReturningFromSocialOAuth = consumeSocialOAuthReturnPending();
  // ⚠️ isTabSessionActive() 를 더했다 — "로그인 상태 유지"를 안 켰어도, 방금 이 탭에서
  //    로그인해 놓고 새로고침한 것이면 로그아웃시키지 않는다. 새 탭은 이 표시를
  //    물려받지 않고, 브라우저 종료 뒤에는 비영구 서버 쿠키도 사라진다.
  if (!isLoginPersistenceEnabled() && !isReturningFromSocialOAuth && !isTabSessionActive()) {
    setCurrentUser(null);
    return;
  }

  try {
    setCurrentUser(await fetchCurrentUser());
  } catch {
    setCurrentUser(null);
  }
}
