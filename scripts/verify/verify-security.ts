import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildSessionCookieHeader,
  createSessionToken,
  getAuthenticatedUser,
} from "../../server/features/auth/session.ts";
import {
  clearLoginFailures,
  loginRateLimitKey,
  loginRetryAfterSeconds,
  recordLoginFailure,
} from "../../server/features/auth/login-rate-limit.ts";
import { requiresContentStudioAuthentication } from "../../server/features/content-studio/content-studio-access.ts";
import { consumeContentStudioRequest } from "../../server/features/content-studio/content-studio-rate-limit.ts";
import { publicContentStudioConfig, type ContentStudioConfig } from "../../server/features/content-studio/config.ts";
import { canUseServerAi, serverApiKeyFor } from "../../server/features/content-studio/server-ai-access.ts";
import {
  consumePendingAuthorization,
  deleteSocialDataForUser,
  readSocialConnections,
  readSocialPostSnapshots,
  readSocialSnapshots,
  savePendingAuthorization,
  upsertSocialConnection,
  upsertSocialPostSnapshots,
  upsertSocialSnapshot,
} from "../../server/features/leaderboard/social-store.ts";

const secret = "security-verification-session-secret";
const user = {
  id: "security-user",
  username: "security-user",
  name: "보안 검사",
  passwordHash: "unused",
  role: "creator" as const,
  createdAt: "2026-09-20T00:00:00.000Z",
  sessionVersion: 2,
};
const requestWith = (token: string) => ({ headers: { cookie: `promhub_session=${token}` } });

const currentToken = createSessionToken(user.id, secret, 2);
const oldToken = createSessionToken(user.id, secret, 1);
assert.equal(getAuthenticatedUser(requestWith(currentToken) as never, [user], secret)?.id, user.id);
assert.equal(getAuthenticatedUser(requestWith(oldToken) as never, [user], secret), undefined);

const sessionCookie = buildSessionCookieHeader(currentToken, "https://promhub.example", false);
const persistentCookie = buildSessionCookieHeader(currentToken, "https://promhub.example", true);
assert.doesNotMatch(sessionCookie, /Max-Age=/);
assert.match(sessionCookie, /HttpOnly/);
assert.match(sessionCookie, /Secure/);
assert.match(persistentCookie, /Max-Age=604800/);

const rateKey = loginRateLimitKey("127.0.0.1", `security-${Date.now()}`);
for (let attempt = 0; attempt < 4; attempt += 1) assert.equal(recordLoginFailure(rateKey, attempt), 0);
assert.equal(recordLoginFailure(rateKey, 4), 900);
assert.equal(loginRetryAfterSeconds(rateKey, 5), 900);
clearLoginFailures(rateKey);
assert.equal(loginRetryAfterSeconds(rateKey, 5), 0);

for (const path of [
  "/api/content-studio/source-image",
  "/api/content-studio/models",
  "/api/content-studio/copy",
  "/api/content-studio/card-news",
]) assert.equal(requiresContentStudioAuthentication(path), true, `${path} 인증`);
assert.equal(requiresContentStudioAuthentication("/api/content-studio/config"), false);
assert.equal(requiresContentStudioAuthentication("/api/content-studio/media/example.jpg"), false);

assert.equal(canUseServerAi(undefined), false);
assert.equal(canUseServerAi({}), false);
assert.equal(canUseServerAi({ serverAiAccess: false }), false);
assert.equal(canUseServerAi({ serverAiAccess: true }), true);
assert.equal(serverApiKeyFor({ serverAiAccess: false }, "server-key"), undefined);
assert.equal(serverApiKeyFor({ serverAiAccess: true }, "server-key"), "server-key");

const configuredAi = {
  gemini: { apiKey: "server-key", model: "gemini" },
  openai: { apiKey: "server-key", model: "openai" },
  anthropic: { apiKey: "server-key", model: "anthropic" },
  pollinations: { model: "pollinations" },
  openaiImage: { apiKey: "server-key", model: "openai-image" },
  geminiImage: { apiKey: "server-key", model: "gemini-image" },
  shotstack: { apiKey: "server-key", environment: "stage", output: { width: 1080, height: 1920 } },
} satisfies ContentStudioConfig;
type PublicAiConfig = {
  copywriting: Array<{ ready: boolean }>;
  cardNews: Array<{ ready: boolean }>;
  shortForm: { ready: boolean };
};
const restrictedAi = publicContentStudioConfig(configuredAi, false) as PublicAiConfig;
assert.equal(restrictedAi.copywriting.some(({ ready }) => ready), false);
assert.equal(restrictedAi.cardNews.some(({ ready }) => ready), false);
assert.equal(restrictedAi.shortForm.ready, false);
const permittedAi = publicContentStudioConfig(configuredAi, true) as PublicAiConfig;
assert.equal(permittedAi.copywriting.every(({ ready }) => ready), true);
assert.equal(permittedAi.cardNews.every(({ ready }) => ready), true);
assert.equal(permittedAi.shortForm.ready, true);

const contentUser = `security-content-${Date.now()}`;
for (let request = 0; request < 10; request += 1) {
  assert.equal(consumeContentStudioRequest(contentUser, "/api/content-studio/card-news", request), 0);
}
assert.equal(consumeContentStudioRequest(contentUser, "/api/content-studio/card-news", 10), 900);

const dataDirectory = await mkdtemp(join(tmpdir(), "promhub-security-"));
try {
  const socialSecret = "security-verification-social-secret";
  await upsertSocialConnection(dataDirectory, socialSecret, {
    userId: user.id,
    platform: "youtube",
    accountId: "account",
    accountName: "account",
    handle: "account",
    accessToken: "access-token",
    refreshToken: "refresh-token",
    scopes: [],
    connectedAt: user.createdAt,
    updatedAt: user.createdAt,
  });
  await savePendingAuthorization(dataDirectory, {
    userId: user.id,
    platform: "youtube",
    state: "pending-state",
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
  await upsertSocialSnapshot(dataDirectory, {
    userId: user.id,
    platform: "youtube",
    date: "2026-09-20",
    views: 1,
    likes: 1,
    followers: 1,
  });
  await upsertSocialPostSnapshots(dataDirectory, [{
    userId: user.id,
    postId: "post",
    platform: "youtube",
    remoteId: "remote",
    date: "2026-09-20",
    views: 1,
    likes: 1,
  }]);

  await deleteSocialDataForUser(dataDirectory, user.id);
  assert.deepEqual(await readSocialConnections(dataDirectory, socialSecret), []);
  assert.deepEqual(await readSocialSnapshots(dataDirectory, user.id), []);
  assert.deepEqual(await readSocialPostSnapshots(dataDirectory, user.id), []);
  assert.equal(await consumePendingAuthorization(dataDirectory, "pending-state"), undefined);
} finally {
  await rm(dataDirectory, { recursive: true, force: true });
}

const serverSource = await readFile("server/post-server.ts", "utf8");
assert.doesNotMatch(serverSource, /request\.headers\.host/);
assert.match(serverSource, /new URL\(request\.url \?\? "\/", "http:\/\/localhost"\)/);

console.log("인증·서버 AI 권한·세션 폐기·로그인 제한·SNS 탈퇴 정리·요청 URL 보안 검사 통과");
