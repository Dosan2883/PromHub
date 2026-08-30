import { createHash, randomBytes } from "node:crypto";
import type { SocialPlatform } from "./types.js";
import type { PendingSocialAuthorization, SocialConnection } from "./social-store.js";

export type SocialProviderConfig = {
  platform: SocialPlatform;
  name: string;
  clientId?: string;
  clientSecret?: string;
  callbackUrl: string;
  configured: boolean;
  configurationMessage?: string;
};

type OAuthTokenResponse = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  scopes: string[];
};

type SocialIdentity = {
  accountId: string;
  accountName: string;
  handle: string;
  accessToken?: string;
};

const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
};

const META_GRAPH_VERSION = process.env.PROMHUB_META_GRAPH_VERSION?.trim() || "v23.0";

export const SOCIAL_OAUTH_SCOPES: Record<SocialPlatform, string[]> = {
  instagram: ["instagram_business_basic", "instagram_business_manage_insights", "instagram_business_content_publish"],
  youtube: [
    "https://www.googleapis.com/auth/youtube.readonly",
    "https://www.googleapis.com/auth/yt-analytics.readonly",
    "https://www.googleapis.com/auth/youtube.upload",
  ],
  facebook: ["pages_show_list", "pages_read_engagement", "read_insights", "pages_manage_posts"],
  x: ["tweet.read", "tweet.write", "users.read", "offline.access"],
};

export const SOCIAL_PUBLISH_SCOPE: Record<SocialPlatform, string> = {
  instagram: "instagram_business_content_publish",
  youtube: "https://www.googleapis.com/auth/youtube.upload",
  facebook: "pages_manage_posts",
  x: "tweet.write",
};

function configuredValue(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

function callbackUrl(publicApiOrigin: string, platform: SocialPlatform): string {
  return `${publicApiOrigin.replace(/\/$/, "")}/api/leaderboard/connections/${platform}/callback`;
}

export function readSocialProviderConfigs(publicApiOrigin: string, tokenSecret?: string): Record<SocialPlatform, SocialProviderConfig> {
  const values: Record<SocialPlatform, { clientId?: string; clientSecret?: string; missing: string }> = {
    instagram: {
      clientId: configuredValue(process.env.PROMHUB_INSTAGRAM_CLIENT_ID),
      clientSecret: configuredValue(process.env.PROMHUB_INSTAGRAM_CLIENT_SECRET),
      missing: "PROMHUB_INSTAGRAM_CLIENT_ID / PROMHUB_INSTAGRAM_CLIENT_SECRET",
    },
    youtube: {
      clientId: configuredValue(process.env.PROMHUB_YOUTUBE_CLIENT_ID),
      clientSecret: configuredValue(process.env.PROMHUB_YOUTUBE_CLIENT_SECRET),
      missing: "PROMHUB_YOUTUBE_CLIENT_ID / PROMHUB_YOUTUBE_CLIENT_SECRET",
    },
    facebook: {
      clientId: configuredValue(process.env.PROMHUB_FACEBOOK_CLIENT_ID),
      clientSecret: configuredValue(process.env.PROMHUB_FACEBOOK_CLIENT_SECRET),
      missing: "PROMHUB_FACEBOOK_CLIENT_ID / PROMHUB_FACEBOOK_CLIENT_SECRET",
    },
    x: {
      clientId: configuredValue(process.env.PROMHUB_X_CLIENT_ID),
      clientSecret: configuredValue(process.env.PROMHUB_X_CLIENT_SECRET),
      missing: "PROMHUB_X_CLIENT_ID / PROMHUB_X_CLIENT_SECRET",
    },
  };

  return Object.fromEntries((Object.keys(values) as SocialPlatform[]).map((platform) => {
    const value = values[platform];
    const configured = Boolean(value.clientId && value.clientSecret && tokenSecret?.trim());
    const missing = !tokenSecret?.trim() ? "PROMHUB_SOCIAL_TOKEN_SECRET" : value.missing;
    return [platform, {
      platform,
      name: PLATFORM_NAMES[platform],
      clientId: value.clientId,
      clientSecret: value.clientSecret,
      callbackUrl: callbackUrl(publicApiOrigin, platform),
      configured,
      ...(!configured ? { configurationMessage: `${missing} 환경변수 설정이 필요합니다.` } : {}),
    }];
  })) as Record<SocialPlatform, SocialProviderConfig>;
}

function base64UrlHash(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

export function createAuthorizationRequest(
  config: SocialProviderConfig,
  userId: string,
): { authorizationUrl: string; pending: PendingSocialAuthorization } {
  if (!config.configured || !config.clientId) throw new Error(config.configurationMessage ?? "SNS OAuth 설정이 필요합니다.");
  const state = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1_000).toISOString();
  const pending: PendingSocialAuthorization = { state, userId, platform: config.platform, expiresAt };

  if (config.platform === "youtube") {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callbackUrl,
      response_type: "code",
      scope: SOCIAL_OAUTH_SCOPES.youtube.join(" "),
      access_type: "offline",
      include_granted_scopes: "true",
      prompt: "consent",
      state,
    }).toString();
    return { authorizationUrl: url.toString(), pending };
  }

  if (config.platform === "instagram") {
    const url = new URL("https://www.instagram.com/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callbackUrl,
      response_type: "code",
      scope: SOCIAL_OAUTH_SCOPES.instagram.join(","),
      enable_fb_login: "0",
      force_authentication: "1",
      state,
    }).toString();
    return { authorizationUrl: url.toString(), pending };
  }

  if (config.platform === "facebook") {
    const url = new URL(`https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callbackUrl,
      response_type: "code",
      scope: SOCIAL_OAUTH_SCOPES.facebook.join(","),
      auth_type: "rerequest",
      state,
    }).toString();
    return { authorizationUrl: url.toString(), pending };
  }

  const codeVerifier = randomBytes(64).toString("base64url");
  pending.codeVerifier = codeVerifier;
  const url = new URL("https://x.com/i/oauth2/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    scope: SOCIAL_OAUTH_SCOPES.x.join(" "),
    state,
    code_challenge: base64UrlHash(codeVerifier),
    code_challenge_method: "S256",
  }).toString();
  return { authorizationUrl: url.toString(), pending };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

async function fetchJson(url: string | URL, init?: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) });
  const body = record(await response.json().catch(() => ({})));
  if (!response.ok) {
    const nestedError = record(body.error);
    const message = stringValue(body.error_description) ?? stringValue(body.message)
      ?? stringValue(nestedError.message) ?? `SNS API 요청에 실패했습니다. (${response.status})`;
    throw new Error(message);
  }
  return body;
}

function tokenExpiry(expiresIn: unknown): string | undefined {
  const seconds = numberValue(expiresIn);
  return seconds ? new Date(Date.now() + seconds * 1_000).toISOString() : undefined;
}

function tokenFrom(body: Record<string, unknown>): OAuthTokenResponse {
  const accessToken = stringValue(body.access_token);
  if (!accessToken) throw new Error("SNS가 액세스 토큰을 반환하지 않았습니다.");
  const scope = stringValue(body.scope);
  return {
    accessToken,
    ...(stringValue(body.refresh_token) ? { refreshToken: stringValue(body.refresh_token) } : {}),
    ...(tokenExpiry(body.expires_in) ? { expiresAt: tokenExpiry(body.expires_in) } : {}),
    scopes: scope ? scope.split(/[ ,]+/).filter(Boolean) : [],
  };
}

async function exchangeToken(config: SocialProviderConfig, code: string, codeVerifier?: string): Promise<OAuthTokenResponse> {
  if (!config.clientId || !config.clientSecret) throw new Error("SNS OAuth 자격 증명이 없습니다.");

  if (config.platform === "youtube") {
    return tokenFrom(await fetchJson("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.callbackUrl,
        grant_type: "authorization_code",
      }),
    }));
  }

  if (config.platform === "instagram") {
    const shortToken = tokenFrom(await fetchJson("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: "authorization_code",
        redirect_uri: config.callbackUrl,
        code,
      }),
    }));
    const longUrl = new URL("https://graph.instagram.com/access_token");
    longUrl.search = new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: config.clientSecret,
      access_token: shortToken.accessToken,
    }).toString();
    const longToken = tokenFrom(await fetchJson(longUrl));
    return { ...longToken, scopes: shortToken.scopes };
  }

  if (config.platform === "facebook") {
    const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.callbackUrl,
      code,
    }).toString();
    const shortToken = tokenFrom(await fetchJson(url));
    const longUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
    longUrl.search = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      fb_exchange_token: shortToken.accessToken,
    }).toString();
    return tokenFrom(await fetchJson(longUrl));
  }

  if (!codeVerifier) throw new Error("X OAuth PKCE 검증 정보가 없습니다.");
  const authorization = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
  return tokenFrom(await fetchJson("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authorization}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code,
      grant_type: "authorization_code",
      redirect_uri: config.callbackUrl,
      code_verifier: codeVerifier,
    }),
  }));
}

async function identityFor(config: SocialProviderConfig, token: OAuthTokenResponse): Promise<SocialIdentity> {
  const headers = { Authorization: `Bearer ${token.accessToken}` };

  if (config.platform === "youtube") {
    const url = new URL("https://www.googleapis.com/youtube/v3/channels");
    url.search = new URLSearchParams({ part: "snippet,statistics", mine: "true" }).toString();
    const body = await fetchJson(url, { headers });
    const item = record((Array.isArray(body.items) ? body.items[0] : undefined));
    const snippet = record(item.snippet);
    const id = stringValue(item.id);
    const title = stringValue(snippet.title);
    if (!id || !title) throw new Error("선택한 Google 계정에 YouTube 채널이 없습니다.");
    return { accountId: id, accountName: title, handle: stringValue(snippet.customUrl) ?? title };
  }

  if (config.platform === "instagram") {
    const url = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/me`);
    url.search = new URLSearchParams({ fields: "id,user_id,username,name", access_token: token.accessToken }).toString();
    const body = await fetchJson(url);
    const id = stringValue(body.user_id) ?? stringValue(body.id);
    const username = stringValue(body.username);
    if (!id || !username) throw new Error("Instagram 전문 계정 정보를 찾을 수 없습니다.");
    return { accountId: id, accountName: stringValue(body.name) ?? username, handle: `@${username}` };
  }

  if (config.platform === "facebook") {
    const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/me/accounts`);
    url.search = new URLSearchParams({ fields: "id,name,access_token,tasks", access_token: token.accessToken }).toString();
    const body = await fetchJson(url);
    const pages = Array.isArray(body.data) ? body.data.map(record) : [];
    const page = pages.find((candidate) => Array.isArray(candidate.tasks) && candidate.tasks.includes("CREATE_CONTENT"))
      ?? pages[0]
      ?? {};
    const id = stringValue(page.id);
    const name = stringValue(page.name);
    const pageToken = stringValue(page.access_token);
    if (!id || !name || !pageToken) throw new Error("관리 권한이 있는 Facebook 페이지를 찾을 수 없습니다.");
    return { accountId: id, accountName: name, handle: name, accessToken: pageToken };
  }

  const body = await fetchJson("https://api.x.com/2/users/me?user.fields=name,username,public_metrics", { headers });
  const user = record(body.data);
  const id = stringValue(user.id);
  const username = stringValue(user.username);
  if (!id || !username) throw new Error("X 계정 정보를 찾을 수 없습니다.");
  return { accountId: id, accountName: stringValue(user.name) ?? username, handle: `@${username}` };
}

async function grantedMetaScopes(platform: SocialPlatform, accessToken: string): Promise<string[] | undefined> {
  if (platform !== "instagram" && platform !== "facebook") return undefined;
  const host = platform === "instagram" ? "graph.instagram.com" : "graph.facebook.com";
  const url = new URL(`https://${host}/${META_GRAPH_VERSION}/me/permissions`);
  url.searchParams.set("access_token", accessToken);
  const body = await fetchJson(url);
  if (!Array.isArray(body.data)) return [];
  return body.data.flatMap((item) => {
    const permission = record(item);
    const name = stringValue(permission.permission);
    return name && permission.status === "granted" ? [name] : [];
  });
}

export async function exchangeAuthorizationCode(
  config: SocialProviderConfig,
  pending: PendingSocialAuthorization,
  code: string,
): Promise<SocialConnection> {
  const token = await exchangeToken(config, code, pending.codeVerifier);
  const identity = await identityFor(config, token);
  const metaScopes = await grantedMetaScopes(config.platform, token.accessToken).catch(() => undefined);
  const scopes = metaScopes ?? (token.scopes.length > 0 ? token.scopes : SOCIAL_OAUTH_SCOPES[config.platform]);
  const now = new Date().toISOString();
  return {
    userId: pending.userId,
    platform: config.platform,
    accountId: identity.accountId,
    accountName: identity.accountName,
    handle: identity.handle,
    accessToken: identity.accessToken ?? token.accessToken,
    ...(token.refreshToken ? { refreshToken: token.refreshToken } : {}),
    ...(token.expiresAt ? { expiresAt: token.expiresAt } : {}),
    scopes,
    connectedAt: now,
    updatedAt: now,
  };
}

export async function refreshSocialConnection(
  connection: SocialConnection,
  config: SocialProviderConfig,
): Promise<SocialConnection> {
  if (!connection.expiresAt || Date.parse(connection.expiresAt) > Date.now() + 5 * 60 * 1_000) return connection;
  if (!config.clientId || !config.clientSecret) throw new Error("SNS OAuth 자격 증명이 없습니다.");

  let token: OAuthTokenResponse;
  if (connection.platform === "instagram") {
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.search = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: connection.accessToken }).toString();
    token = tokenFrom(await fetchJson(url));
  } else if (connection.platform === "youtube" && connection.refreshToken) {
    token = tokenFrom(await fetchJson("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: connection.refreshToken,
        grant_type: "refresh_token",
      }),
    }));
  } else if (connection.platform === "x" && connection.refreshToken) {
    const authorization = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
    token = tokenFrom(await fetchJson("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: { Authorization: `Basic ${authorization}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        refresh_token: connection.refreshToken,
        grant_type: "refresh_token",
        client_id: config.clientId,
      }),
    }));
  } else {
    return connection;
  }

  return {
    ...connection,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken ?? connection.refreshToken,
    expiresAt: token.expiresAt,
    scopes: token.scopes.length > 0 ? token.scopes : connection.scopes,
    updatedAt: new Date().toISOString(),
  };
}

export async function revokeSocialConnection(connection: SocialConnection, config: SocialProviderConfig): Promise<void> {
  try {
    if (connection.platform === "youtube") {
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: connection.accessToken }),
        signal: AbortSignal.timeout(10_000),
      });
      return;
    }
    if (connection.platform === "instagram") {
      const url = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/me/permissions`);
      url.searchParams.set("access_token", connection.accessToken);
      await fetch(url, { method: "DELETE", signal: AbortSignal.timeout(10_000) });
      return;
    }
    if (connection.platform === "facebook") {
      const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/me/permissions`);
      url.searchParams.set("access_token", connection.accessToken);
      await fetch(url, { method: "DELETE", signal: AbortSignal.timeout(10_000) });
      return;
    }
    if (!config.clientId || !config.clientSecret) return;
    const authorization = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
    await fetch("https://api.x.com/2/oauth2/revoke", {
      method: "POST",
      headers: { Authorization: `Basic ${authorization}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: connection.accessToken, token_type_hint: "access_token" }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // 로컬 연결은 반드시 끊는다. 공급자 철회 요청은 네트워크 오류여도 정리를 막지 않는다.
  }
}
