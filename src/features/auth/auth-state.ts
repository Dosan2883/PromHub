import type { User } from "./types";
import { fetchCurrentUser } from "./auth-api";

const LOGIN_PERSISTENCE_KEY = "promhub:login-persistence";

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

export function getCurrentUser(): User | null {
  return currentUser;
}

export function setCurrentUser(user: User | null): void {
  currentUser = user;
  if (!user) setLoginPersistence(false);
  window.dispatchEvent(new CustomEvent("promhub:auth-changed", { detail: { user } }));
}

export async function initAuthState(): Promise<void> {
  if (!isLoginPersistenceEnabled()) {
    setCurrentUser(null);
    return;
  }

  try {
    setCurrentUser(await fetchCurrentUser());
  } catch {
    setCurrentUser(null);
  }
}
