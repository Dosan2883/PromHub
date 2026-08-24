import type { User } from "./types";
import { fetchCurrentUser } from "./auth-api";

let currentUser: User | null = null;

export function getCurrentUser(): User | null {
  return currentUser;
}

export function setCurrentUser(user: User | null): void {
  currentUser = user;
  window.dispatchEvent(new CustomEvent("promhub:auth-changed", { detail: { user } }));
}

export async function initAuthState(): Promise<void> {
  try {
    setCurrentUser(await fetchCurrentUser());
  } catch {
    setCurrentUser(null);
  }
}
