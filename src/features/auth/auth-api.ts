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

export function login(username: string, password: string): Promise<User> {
  return requestJson<{ user: User }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }).then((payload) => payload.user);
}

export function logout(): Promise<void> {
  return requestJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" }).then(() => undefined);
}

export function withdraw(): Promise<void> {
  return requestJson<{ ok: boolean }>("/api/auth/withdraw", { method: "POST" }).then(() => undefined);
}
