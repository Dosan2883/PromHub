import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";
import { isValidRegion, REGIONS } from "./region-data.js";
import { hashPassword, verifyPassword } from "./password.js";
import { buildClearCookieHeader, buildSessionCookieHeader, createSessionToken, getAuthenticatedUser } from "./session.js";
import { readUsers, saveUsers } from "./users-store.js";
import { toPublicUser, type StoredUser, type UserRole } from "./types.js";
import { readPosts, savePosts } from "../posts/posts-store.js";
import { deleteApiKeysForUser } from "../content-studio/api-key-store.js";
import {
  clearLoginFailures,
  loginRateLimitKey,
  loginRetryAfterSeconds,
  recordLoginFailure,
} from "./login-rate-limit.js";

const runtimeConfig = loadServerRuntimeConfig();
/**
 * 탈퇴한 계정이 만든 홍보물은 삭제하지 않는다. 지자체 홍보 자료는 만든 사람이 그만두었다고
 * 없앨 것이 아니기 때문이다. 대신 누가 만들었는지 알아볼 수 없게 지운다 —
 * 그래야 개인정보가 아니게 되어 기간 제한 없이 보존할 수 있다.
 */
export const WITHDRAWN_CREATOR_NAME = "탈퇴한 회원";

type RouteDependencies = {
  readBody(request: IncomingMessage): Promise<unknown>;
  sendJson(response: ServerResponse, statusCode: number, body: unknown, extraHeaders?: Record<string, string>): void;
  deleteSocialConnections(userId: string): Promise<void>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isUserRole(value: unknown): value is UserRole {
  return value === "creator";
}

/** 영어·숫자·특수문자만 허용, 8~15자. 어떤 조합이든 상관없다. */
const USERNAME_PATTERN = /^[A-Za-z0-9!@#$%^&*()_+={}|;:,.<>/?~-]{8,15}$/;
/** 10~64자이면서 영어·숫자·특수문자를 각각 최소 1개 이상 포함. */
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*()_+={}|;:,.<>/?~-]).{10,64}$/;
const MAX_NAME_LENGTH = 50;

function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value);
}

function isValidPassword(value: string): boolean {
  return PASSWORD_PATTERN.test(value);
}

function isValidName(value: string): boolean {
  return value.trim().length > 0 && value.trim().length <= MAX_NAME_LENGTH;
}

type SignupInput = {
  username: string;
  name: string;
  password: string;
  role: UserRole;
  province?: string;
  district?: string;
};

function parseSignupInput(value: unknown): SignupInput | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Record<string, unknown>;

  if (
    !isNonEmptyString(candidate.username)
    || !isValidUsername(candidate.username.trim())
    || !isNonEmptyString(candidate.name)
    || !isValidName(candidate.name)
    || !isNonEmptyString(candidate.password)
    || !isValidPassword(candidate.password)
    || !isUserRole(candidate.role)
  ) {
    return undefined;
  }

  if (
    !isNonEmptyString(candidate.province)
    || !isNonEmptyString(candidate.district)
    || !isValidRegion(candidate.province.trim(), candidate.district.trim())
  ) {
    return undefined;
  }

  return {
    username: candidate.username.trim(),
    name: candidate.name.trim(),
    password: candidate.password,
    role: "creator",
    province: candidate.province.trim(),
    district: candidate.district.trim(),
  };
}

function parseLoginInput(value: unknown): { username: string; password: string; persistent: boolean } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Record<string, unknown>;
  if (
    !isNonEmptyString(candidate.username)
    || candidate.username.trim().length > 15
    || !isNonEmptyString(candidate.password)
    || candidate.password.length > 64
  ) return undefined;
  return {
    username: candidate.username.trim(),
    password: candidate.password,
    persistent: candidate.persistent === true,
  };
}

function sessionHeaders(user: StoredUser, persistent: boolean): Record<string, string> {
  const token = createSessionToken(user.id, runtimeConfig.sessionSecret, user.sessionVersion ?? 0);
  return { "Set-Cookie": buildSessionCookieHeader(token, runtimeConfig.allowedOrigin, persistent) };
}

export async function handleAuthRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  deps: RouteDependencies,
): Promise<boolean> {
  if (!requestUrl.pathname.startsWith("/api/auth")) return false;

  if (request.method === "GET" && requestUrl.pathname === "/api/auth/regions") {
    deps.sendJson(response, 200, { regions: REGIONS });
    return true;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/auth/me") {
    const users = await readUsers(runtimeConfig.dataDirectory);
    const user = getAuthenticatedUser(request, users, runtimeConfig.sessionSecret);
    deps.sendJson(response, 200, { user: user ? toPublicUser(user) : null });
    return true;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/auth/signup") {
    const input = parseSignupInput(await deps.readBody(request));
    if (!input) {
      deps.sendJson(response, 400, {
        message: "아이디(8~15자, 영어·숫자·특수문자), 비밀번호(10~64자, 영어·숫자·특수문자 각 1개 이상), 이름, 계정 유형(및 제작 계정의 경우 지자체)을 올바르게 입력해주세요.",
      });
      return true;
    }

    const users = await readUsers(runtimeConfig.dataDirectory);
    if (users.some((existing) => existing.username === input.username)) {
      deps.sendJson(response, 409, { message: "이미 사용 중인 아이디입니다." });
      return true;
    }

    const user: StoredUser = {
      id: randomUUID(),
      username: input.username,
      name: input.name,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      serverAiAccess: false,
      createdAt: new Date().toISOString(),
      province: input.province,
      district: input.district,
    };
    users.push(user);
    await saveUsers(runtimeConfig.dataDirectory, users);

    deps.sendJson(response, 201, { user: toPublicUser(user) }, sessionHeaders(user, false));
    return true;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/auth/login") {
    const input = parseLoginInput(await deps.readBody(request));
    if (!input) {
      deps.sendJson(response, 400, { message: "아이디와 비밀번호를 입력해주세요." });
      return true;
    }

    const rateLimitKey = loginRateLimitKey(request.socket.remoteAddress, input.username);
    const currentRetryAfter = loginRetryAfterSeconds(rateLimitKey);
    if (currentRetryAfter > 0) {
      deps.sendJson(response, 429, { message: "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요." }, {
        "Retry-After": String(currentRetryAfter),
      });
      return true;
    }

    const users = await readUsers(runtimeConfig.dataDirectory);
    const user = users.find((existing) => existing.username === input.username);
    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      const retryAfter = recordLoginFailure(rateLimitKey);
      deps.sendJson(
        response,
        retryAfter > 0 ? 429 : 401,
        { message: retryAfter > 0 ? "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요." : "아이디 또는 비밀번호가 올바르지 않습니다." },
        retryAfter > 0 ? { "Retry-After": String(retryAfter) } : undefined,
      );
      return true;
    }

    clearLoginFailures(rateLimitKey);
    deps.sendJson(response, 200, { user: toPublicUser(user) }, sessionHeaders(user, input.persistent));
    return true;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/auth/logout") {
    const users = await readUsers(runtimeConfig.dataDirectory);
    const user = getAuthenticatedUser(request, users, runtimeConfig.sessionSecret);
    if (user) {
      user.sessionVersion = (user.sessionVersion ?? 0) + 1;
      await saveUsers(runtimeConfig.dataDirectory, users);
    }
    deps.sendJson(response, 200, { ok: true }, { "Set-Cookie": buildClearCookieHeader(runtimeConfig.allowedOrigin) });
    return true;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/auth/password") {
    const users = await readUsers(runtimeConfig.dataDirectory);
    const user = getAuthenticatedUser(request, users, runtimeConfig.sessionSecret);
    if (!user) {
      deps.sendJson(response, 401, { message: "로그인이 필요합니다." });
      return true;
    }

    const body = await deps.readBody(request);
    const candidate = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    if (!isNonEmptyString(candidate.currentPassword) || !isNonEmptyString(candidate.newPassword)) {
      deps.sendJson(response, 400, { message: "현재 비밀번호와 새 비밀번호를 모두 입력해 주세요." });
      return true;
    }
    if (!isValidPassword(candidate.newPassword)) {
      deps.sendJson(response, 400, { message: "새 비밀번호는 10~64자이면서 영어·숫자·특수문자를 각각 하나 이상 포함해야 합니다." });
      return true;
    }

    // 세션만으로 바꾸게 두면 자리를 비운 사이 남이 비밀번호를 갈아치울 수 있다.
    const stored = users.find((existing) => existing.id === user.id);
    if (!stored || !await verifyPassword(candidate.currentPassword, stored.passwordHash)) {
      deps.sendJson(response, 400, { message: "현재 비밀번호가 올바르지 않습니다." });
      return true;
    }
    if (candidate.currentPassword === candidate.newPassword) {
      deps.sendJson(response, 400, { message: "지금 쓰는 것과 다른 비밀번호를 정해 주세요." });
      return true;
    }

    stored.passwordHash = await hashPassword(candidate.newPassword);
    stored.sessionVersion = (stored.sessionVersion ?? 0) + 1;
    await saveUsers(runtimeConfig.dataDirectory, users);
    // 다른 기기의 세션은 끊되 비밀번호를 바꾼 현재 화면은 새 버전 세션으로 계속 쓴다.
    deps.sendJson(response, 200, { ok: true }, sessionHeaders(stored, false));
    return true;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/auth/withdraw") {
    const users = await readUsers(runtimeConfig.dataDirectory);
    const user = getAuthenticatedUser(request, users, runtimeConfig.sessionSecret);
    if (!user) {
      deps.sendJson(response, 401, { message: "로그인이 필요합니다." });
      return true;
    }

    // 세션만으로 지우게 두면 자리를 비운 사이 남이 계정을 없앨 수 있다.
    // 되돌릴 수 없는 일이라 아이디까지 함께 받아, 어느 계정을 지우는지 알고 누르게 한다.
    const body = await deps.readBody(request);
    const candidate = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    if (!isNonEmptyString(candidate.username) || !isNonEmptyString(candidate.password)) {
      deps.sendJson(response, 400, { message: "탈퇴하려면 아이디와 비밀번호를 입력해 주세요." });
      return true;
    }
    const matches = candidate.username.trim() === user.username
      && await verifyPassword(candidate.password, user.passwordHash);
    if (!matches) {
      deps.sendJson(response, 400, { message: "아이디 또는 비밀번호가 올바르지 않습니다." });
      return true;
    }

    // 외부·로컬 자격 증명을 먼저 없앤다. 여기서 실패했는데 계정부터 지우면 다시 시도할
    // 주체가 사라진 채 토큰만 남으므로, 정리가 끝난 뒤 사용자 레코드를 지운다.
    await deleteApiKeysForUser(runtimeConfig.dataDirectory, user.id);
    await deps.deleteSocialConnections(user.id);
    await saveUsers(runtimeConfig.dataDirectory, users.filter((existing) => existing.id !== user.id));

    const posts = await readPosts(runtimeConfig.dataDirectory);
    let postsChanged = false;
    for (const post of posts) {
      if (post.creatorId !== user.id) continue;
      post.creatorName = WITHDRAWN_CREATOR_NAME;
      // 계정을 지워도 이 값이 남으면 같은 사람이 만든 글끼리 묶을 수 있다.
      delete post.creatorId;
      // 작성자 자리에 본인 이름을 적어 둔 경우가 있어 함께 지운다.
      // "PromHub AI" 처럼 사람 이름이 아닌 표기는 글의 일부이므로 그대로 둔다.
      if (post.author === user.name) post.author = WITHDRAWN_CREATOR_NAME;
      postsChanged = true;
    }
    if (postsChanged) await savePosts(runtimeConfig.dataDirectory, posts);

    deps.sendJson(response, 200, { ok: true }, { "Set-Cookie": buildClearCookieHeader(runtimeConfig.allowedOrigin) });
    return true;
  }

  return false;
}
