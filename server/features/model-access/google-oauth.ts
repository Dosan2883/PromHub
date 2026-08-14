import { createHash, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";
import type { AuthenticatedUser } from "./types.js";

const stateTtlMilliseconds = 10 * 60 * 1_000;
const sessionTtlMilliseconds = 8 * 60 * 60 * 1_000;
const pendingLogins = new Map<string, { verifier: string; expiresAt: number }>();
const sessions = new Map<string, { user: AuthenticatedUser; expiresAt: number }>();

function oauthConfig(): { clientId: string; clientSecret: string; redirectUri: string } | undefined {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim()
    || `${loadServerRuntimeConfig().allowedOrigin.replace(/\/$/, "")}/api/model-access/google/callback`;
  return clientId && clientSecret ? { clientId, clientSecret, redirectUri } : undefined;
}

function base64Url(value: Buffer): string {
  return value.toString("base64url");
}

function cookieValue(request: IncomingMessage, name: string): string | undefined {
  const source = request.headers.cookie;
  if (!source) return undefined;
  return source.split(";").map((value) => value.trim()).find((value) => value.startsWith(`${name}=`))?.slice(name.length + 1);
}

function setSessionCookie(response: ServerResponse, sessionId: string): void {
  const secure = oauthConfig()?.redirectUri.startsWith("https://") ? "; Secure" : "";
  response.setHeader("Set-Cookie", `promhub_model_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionTtlMilliseconds / 1_000}${secure}`);
}

function clearSessionCookie(response: ServerResponse): void {
  response.setHeader("Set-Cookie", "promhub_model_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}

export function isGoogleOauthConfigured(): boolean {
  return Boolean(oauthConfig());
}

export function getAuthenticatedUser(request: IncomingMessage): AuthenticatedUser | undefined {
  const sessionId = cookieValue(request, "promhub_model_session");
  const session = sessionId ? sessions.get(sessionId) : undefined;
  if (!session) return undefined;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(sessionId!);
    return undefined;
  }
  return session.user;
}

export function createGoogleLoginUrl(): string | undefined {
  const config = oauthConfig();
  if (!config) return undefined;
  const state = base64Url(randomBytes(32));
  const verifier = base64Url(randomBytes(48));
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  pendingLogins.set(state, { verifier, expiresAt: Date.now() + stateTtlMilliseconds });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.href;
}

export async function finishGoogleLogin(code: string, state: string, response: ServerResponse): Promise<boolean> {
  const config = oauthConfig();
  const pending = pendingLogins.get(state);
  pendingLogins.delete(state);
  if (!config || !pending || pending.expiresAt <= Date.now()) return false;

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: pending.verifier,
    }),
  });
  const token: unknown = await tokenResponse.json();
  const accessToken = token && typeof token === "object" ? (token as Record<string, unknown>).access_token : undefined;
  if (!tokenResponse.ok || typeof accessToken !== "string") return false;

  const userResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const profile: unknown = await userResponse.json();
  const email = profile && typeof profile === "object" ? (profile as Record<string, unknown>).email : undefined;
  const name = profile && typeof profile === "object" ? (profile as Record<string, unknown>).name : undefined;
  if (!userResponse.ok || typeof email !== "string") return false;

  const sessionId = base64Url(randomBytes(32));
  sessions.set(sessionId, { user: { email, ...(typeof name === "string" ? { name } : {}) }, expiresAt: Date.now() + sessionTtlMilliseconds });
  setSessionCookie(response, sessionId);
  return true;
}

export function logout(request: IncomingMessage, response: ServerResponse): void {
  const sessionId = cookieValue(request, "promhub_model_session");
  if (sessionId) sessions.delete(sessionId);
  clearSessionCookie(response);
}
