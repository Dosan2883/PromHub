import type { Region, User, UserRole } from "./types";
import { readJsonResponse } from "../api-client/json-response";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      "Accept": "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  return readJsonResponse<T>(response, "요청을 처리하지 못했습니다.");
}

export type SignupInput = {
  username: string;
  name: string;
  password: string;
  role: UserRole;
  province?: string;
  district?: string;
};

export function fetchRegions(): Promise<Region[]> {
  return requestJson<{ regions: Region[] }>("/api/auth/regions").then((payload) => payload.regions);
}

export function fetchCurrentUser(): Promise<User | null> {
  return requestJson<{ user: User | null }>("/api/auth/me").then((payload) => payload.user);
}

export function signup(input: SignupInput): Promise<User> {
  return requestJson<{ user: User }>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(input),
  }).then((payload) => payload.user);
}

export function login(username: string, password: string, persistent: boolean): Promise<User> {
  return requestJson<{ user: User }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password, persistent }),
  }).then((payload) => payload.user);
}

export function logout(): Promise<void> {
  return requestJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" }).then(() => undefined);
}

export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return requestJson<{ ok: boolean }>("/api/auth/password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  }).then(() => undefined);
}

/**
 * 되돌릴 수 없는 일이라 세션만으로는 받지 않는다.
 * 아이디까지 받는 것은 어느 계정을 지우는지 알고 누르게 하려는 것이다.
 */
export function withdraw(username: string, password: string): Promise<void> {
  return requestJson<{ ok: boolean }>("/api/auth/withdraw", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }).then(() => undefined);
}
