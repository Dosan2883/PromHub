import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { StoredUser } from "./types.js";

export const SESSION_COOKIE_NAME = "promhub_session";
const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

/**
 * 표준 JWT(HS256) 형태로 직접 구현한다: base64url(헤더).base64url(내용).서명.
 * jsonwebtoken 같은 패키지를 새로 추가하지 않고 Node 내장 crypto만으로 만든다.
 * alg는 헤더 값을 신뢰해서 고르지 않고 항상 HS256로 고정 검증한다("alg: none" 우회 방지).
 */
const JWT_HEADER = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function base64UrlDecode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(signingInput: string, secret: string): string {
  return createHmac("sha256", secret).update(signingInput).digest("base64url");
}

export function createSessionToken(userId: string, secret: string, sessionVersion = 0): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(JSON.stringify({
    sub: userId,
    sv: sessionVersion,
    iat: nowSeconds,
    exp: nowSeconds + SESSION_DURATION_SECONDS,
  }));
  const signingInput = `${JWT_HEADER}.${payload}`;
  return `${signingInput}.${sign(signingInput, secret)}`;
}

export function verifySessionToken(token: string, secret: string): { userId: string; sessionVersion: number } | undefined {
  const parts = token.split(".");
  if (parts.length !== 3) return undefined;
  const [header, payload, signature] = parts;
  const signingInput = `${header}.${payload}`;
  const expected = sign(signingInput, secret);

  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(signature);
  if (expectedBuffer.length !== actualBuffer.length || !timingSafeEqual(expectedBuffer, actualBuffer)) {
    return undefined;
  }

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(base64UrlDecode(payload));
  } catch {
    return undefined;
  }

  if (
    typeof claims.sub !== "string"
    || typeof claims.exp !== "number"
    || !Number.isInteger(claims.sv)
    || Number(claims.sv) < 0
  ) return undefined;
  if (claims.exp <= Math.floor(Date.now() / 1000)) return undefined;

  return { userId: claims.sub, sessionVersion: Number(claims.sv) };
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex === -1) continue;
    const name = part.slice(0, separatorIndex).trim();
    const value = part.slice(separatorIndex + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      // 깨진 쿠키 하나 때문에 전체 요청을 500으로 만들지 않는다.
    }
  }
  return cookies;
}

export function buildSessionCookieHeader(token: string, allowedOrigin: string, persistent: boolean): string {
  const attributes = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
  ];
  if (persistent) attributes.push(`Max-Age=${SESSION_DURATION_SECONDS}`);
  if (allowedOrigin.startsWith("https://")) attributes.push("Secure");
  return attributes.join("; ");
}

export function buildClearCookieHeader(allowedOrigin: string): string {
  const attributes = [`${SESSION_COOKIE_NAME}=`, "HttpOnly", "Path=/", "SameSite=Lax", "Max-Age=0"];
  if (allowedOrigin.startsWith("https://")) attributes.push("Secure");
  return attributes.join("; ");
}

export function getAuthenticatedUser(
  request: IncomingMessage,
  users: StoredUser[],
  secret: string,
): StoredUser | undefined {
  const cookies = parseCookieHeader(request.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return undefined;

  const verified = verifySessionToken(token, secret);
  if (!verified) return undefined;

  return users.find((user) => (
    user.id === verified.userId
    && (user.sessionVersion ?? 0) === verified.sessionVersion
  ));
}
