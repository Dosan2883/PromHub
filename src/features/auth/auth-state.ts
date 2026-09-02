import type { User } from "./types";
import { fetchCurrentUser } from "./auth-api";

const LOGIN_PERSISTENCE_KEY = "promhub:login-persistence";
const SOCIAL_OAUTH_RETURN_KEY = "promhub:social-oauth-return";

let currentUser: User | null = null;
let loginPersistenceEnabled = readLoginPersistence();

function readLoginPersistence(): boolean {
  try {
    return window.localStorage.getItem(LOGIN_PERSISTENCE_KEY) === "true";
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
  if (!user) setLoginPersistence(false);
  window.dispatchEvent(new CustomEvent("promhub:auth-changed", { detail: { user } }));
}

export async function initAuthState(): Promise<void> {
  const isReturningFromSocialOAuth = consumeSocialOAuthReturnPending();
  if (!isLoginPersistenceEnabled() && !isReturningFromSocialOAuth) {
    setCurrentUser(null);
    return;
  }

  try {
    setCurrentUser(await fetchCurrentUser());
  } catch {
    setCurrentUser(null);
  }
}
