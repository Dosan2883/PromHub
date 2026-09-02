import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { WITHDRAWN_CREATOR_NAME, handleAuthRoute } from "./features/auth/auth-routes.js";
import { getAuthenticatedUser } from "./features/auth/session.js";
import { readUsers, saveUsers } from "./features/auth/users-store.js";
import { handleContentStudioRoute } from "./features/content-studio/content-studio-routes.js";
import { handleLeaderboardRoute } from "./features/leaderboard/leaderboard-routes.js";
import { startSocialPostInsightScheduler } from "./features/leaderboard/post-insight-sync.js";
import { publishConnectedSocialChannels } from "./features/leaderboard/social-publishing.js";
import { loadServerRuntimeConfig } from "./features/deployment/runtime-config.js";
import { readPosts, savePosts, type StoredPost } from "./features/posts/posts-store.js";
import { handleStaticWebRoute } from "./features/static-web/static-web-routes.js";
import { handleTourismDataRoute } from "./features/tourism-data/tourism-data-routes.js";
import { isGeneratedPostDetails, isPostMedia } from "./features/content-studio/types.js";

type CreatePostInput = Pick<StoredPost, "title" | "content" | "author" | "generation" | "media">;

const runtimeConfig = loadServerRuntimeConfig();

function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": runtimeConfig.allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Credentials": "true",
    ...extraHeaders,
  });
  response.end(JSON.stringify(body));
}

/**
 * 본문 상한. 사진을 실어 보내는 경로가 있어 넉넉하지만, 없으면 한 요청이 메모리를 끝없이 먹는다.
 * 경로별 상한은 각자 더 좁게 두고, 여기서는 그 아래로 통과한 것만 막는다.
 */
const maximumRequestBodyBytes = 12 * 1024 * 1024;

export class PayloadTooLargeError extends Error {}

/**
 * content-length는 보내는 쪽이 정하는 값이라 믿을 수 없다.
 * chunked로 보내면 헤더 자체가 없으므로, 받으면서 세어 상한을 넘기면 끊는다.
 */
async function readRequestBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    // 여기서 소켓을 끊으면 413을 실어 보낼 길이 사라진다. 읽기만 멈추고 응답은 평소대로 쓴다.
    if (size > maximumRequestBodyBytes) throw new PayloadTooLargeError("요청 본문이 너무 큽니다.");
    chunks.push(Buffer.from(chunk));
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function isCreatePostInput(value: unknown): value is CreatePostInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const hasRequiredFields = [candidate.title, candidate.content, candidate.author].every(
    (field) => typeof field === "string" && field.trim().length > 0,
  );
  const hasValidGeneration = candidate.generation === undefined || isGeneratedPostDetails(candidate.generation);
  const hasValidMedia = candidate.media === undefined || isPostMedia(candidate.media);
  return hasRequiredFields && hasValidGeneration && hasValidMedia;
}

const deploymentChannels = new Set([
  "promhub",
  "instagram-feed",
  "instagram-story",
  "shortform",
  "facebook",
  "kakao",
  "youtube",
  "x",
]);

function readDeploymentInput(value: unknown): { channels: string[]; assets: Record<string, string> } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Record<string, unknown>;
  const channels = candidate.channels;
  if (!Array.isArray(channels) || channels.length === 0 || channels.length > 8) return undefined;
  const normalized = channels.filter((channel): channel is string => typeof channel === "string" && channel.trim().length > 0)
    .map((channel) => channel.trim());
  if (normalized.length !== channels.length || normalized.some((channel) => !deploymentChannels.has(channel))) return undefined;
  const rawAssets = candidate.assets;
  if (rawAssets !== undefined && (!rawAssets || typeof rawAssets !== "object" || Array.isArray(rawAssets))) return undefined;
  const assets = Object.fromEntries(Object.entries((rawAssets ?? {}) as Record<string, unknown>).flatMap(([channel, asset]) => {
    if (!normalized.includes(channel) || typeof asset !== "string" || asset.length > 2_048) return [];
    try {
      const url = new URL(asset, runtimeConfig.publicApiOrigin);
      if (url.protocol !== "https:" || (asset.startsWith("/") && !asset.startsWith("/api/content-studio/media/"))) return [];
      return [[channel, asset]];
    } catch {
      return [];
    }
  }));
  return { channels: [...new Set(normalized)], assets };
}

function getPageParameter(value: string | null, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const server = createServer(async (request, response) => {
  const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

  if (request.method === "OPTIONS") {
    sendJson(response, 204, null);
    return;
  }

  try {
    if (request.method === "GET" && requestUrl.pathname === "/api/health") {
      sendJson(response, 200, { status: "ok" });
      return;
    }

    const handledByAuth = await handleAuthRoute(request, response, requestUrl, {
      readBody: readRequestBody,
      sendJson,
    });
    if (handledByAuth) return;

    const handledByContentStudio = await handleContentStudioRoute(request, response, requestUrl, {
      readBody: readRequestBody,
      sendJson,
      getAuthenticatedUser: async () => getAuthenticatedUser(
        request,
        await readUsers(runtimeConfig.dataDirectory),
        runtimeConfig.sessionSecret,
      ),
    });
    if (handledByContentStudio) return;

    const handledByTourismData = await handleTourismDataRoute(request, response, requestUrl, { sendJson });
    if (handledByTourismData) return;

    const handledByLeaderboard = await handleLeaderboardRoute(request, response, requestUrl, {
      getAuthenticatedUser: async () => getAuthenticatedUser(
        request,
        await readUsers(runtimeConfig.dataDirectory),
        runtimeConfig.sessionSecret,
      ),
      getUserById: async (userId) => (await readUsers(runtimeConfig.dataDirectory))
        .find((user) => user.id === userId),
      readPosts: () => readPosts(runtimeConfig.dataDirectory),
      sendJson,
      dataDirectory: runtimeConfig.dataDirectory,
      frontendOrigin: runtimeConfig.oauthFrontendOrigin,
      publicApiOrigin: runtimeConfig.publicApiOrigin,
      socialTokenSecret: runtimeConfig.socialTokenSecret,
    });
    if (handledByLeaderboard) return;

    if (request.method === "GET" && requestUrl.pathname === "/api/posts") {
      const page = getPageParameter(requestUrl.searchParams.get("page"), 1);
      const limit = Math.min(getPageParameter(requestUrl.searchParams.get("limit"), 10), 100);
      // mine=1은 내가 만든 것, bookmarked=1은 관심에 담은 것만 돌려준다.
      // 누구 것인지는 로그인 정보로 정하므로, 남의 목록을 달라고 할 방법이 없다.
      const mine = requestUrl.searchParams.get("mine") === "1";
      const bookmarked = requestUrl.searchParams.get("bookmarked") === "1";
      const viewer = mine || bookmarked
        ? getAuthenticatedUser(request, await readUsers(runtimeConfig.dataDirectory), runtimeConfig.sessionSecret)
        : undefined;
      if ((mine || bookmarked) && !viewer) {
        sendJson(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      const bookmarkIds = new Set(viewer?.bookmarks ?? []);
      // 어디를 뒤질지 고를 수 있게 한다. "제주"가 지역인지 글에 나온 말인지에 따라
      // 찾고 싶은 것이 달라진다 — 전체로만 두면 지역을 찾는데 본문에 스친 글까지 걸린다.
      const keyword = (requestUrl.searchParams.get("keyword") ?? "").trim().toLowerCase();
      const field = requestUrl.searchParams.get("field") ?? "all";
      const searchFields = (post: StoredPost): (string | undefined)[] => {
        // 범위마다 뜻이 하나씩만 되게 나눈다. 촬영지와 소속을 한 이름에 묶으면
        // 「지역」이 무엇을 말하는지 쓰는 사람이 알 수 없다.
        // 탈퇴 자리표시는 이름이 아니다. 계정이 사라져 찾을 대상이 없으므로 제작자 검색에서 뺀다 —
        // 다른 서비스도 작성자를 계정으로 찾기 때문에 탈퇴한 사람은 자연히 검색되지 않는다.
        // 글 내용·제작 지자체로는 그대로 찾아진다. 그 지자체가 만든 것은 사실이기 때문이다.
        const creator = [post.author, post.creatorName].filter((value) => value !== WITHDRAWN_CREATOR_NAME);
        const municipality = [post.province, post.district];
        const content = [post.title, post.content, post.generation?.topic, ...(post.generation?.hashtags ?? [])];
        if (field === "creator") return creator;
        if (field === "municipality") return municipality;
        if (field === "content") return content;
        // 촬영지는 따로 고르는 자리를 두지 않는다 — AI가 장소 이름을 본문에 쓰므로
        // 글 내용으로 대부분 찾아진다. 다만 안 쓰인 경우에도 못 찾는 일이 없도록 전체에는 넣는다.
        return [...content, ...creator, ...municipality, post.media?.imageSource?.location];
      };
      const matches = (post: StoredPost): boolean => {
        if (!keyword) return true;
        return searchFields(post).some((value) => typeof value === "string" && value.toLowerCase().includes(keyword));
      };

      /**
       * 기간은 화면이 계산한 실제 시각(ISO)으로 받는다.
       * 「2026-08-31」 같은 날짜만 받아 여기서 자르면 보는 사람의 시간대와 어긋난다 —
       * 한국 시각 8월 31일 오전 1시는 UTC 로 8월 30일이라, 화면에 8월 31일로 보이는 글이 빠진다.
       * from 은 포함, to 는 미포함이라 화면이 「하루 뒤 0시」를 보낸다.
       */
      const from = requestUrl.searchParams.get("from") ?? "";
      const to = requestUrl.searchParams.get("to") ?? "";
      const inRange = (post: StoredPost): boolean => (
        (!from || post.createdAt >= from) && (!to || post.createdAt < to)
      );

      /**
       * 숏폼·사진첩 탭이 쓰는 거르기. 화면에서 걸러 두면 「저장된 홍보물 N개」가
       * 그 페이지에 온 것만 세게 되어 실제 개수와 어긋난다.
       */
      const has = requestUrl.searchParams.get("has") ?? "";
      const hasAsset = (post: StoredPost): boolean => {
        if (has === "video") return Boolean(post.media?.shortFormVideoUrl);
        if (has === "image") return Boolean(post.media?.cardNewsImageUrl);
        return true;
      };
      const posts = (await readPosts(runtimeConfig.dataDirectory))
        .filter((post) => (!mine || post.creatorId === viewer?.id) && (!bookmarked || bookmarkIds.has(post.id)) && matches(post) && inRange(post) && hasAsset(post))
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      const totalItems = posts.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / limit));
      const safePage = Math.min(page, totalPages);
      const offset = (safePage - 1) * limit;

      sendJson(response, 200, {
        posts: posts.slice(offset, offset + limit),
        page: safePage,
        totalPages,
        totalItems,
      });
      return;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/posts") {
      const user = getAuthenticatedUser(request, await readUsers(runtimeConfig.dataDirectory), runtimeConfig.sessionSecret);
      if (!user) {
        sendJson(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      if (user.role !== "creator" || !user.province || !user.district) {
        sendJson(response, 403, { message: "홍보물 제작 계정만 홍보물을 등록할 수 있습니다." });
        return;
      }

      const input = await readRequestBody(request);
      if (!isCreatePostInput(input)) {
        sendJson(response, 400, { message: "title, content, author는 비어 있지 않은 문자열이어야 합니다." });
        return;
      }

      const post: StoredPost = {
        id: randomUUID(),
        title: input.title.trim(),
        content: input.content.trim(),
        author: input.author.trim(),
        creatorId: user.id,
        creatorName: user.name,
        province: user.province,
        district: user.district,
        createdAt: new Date().toISOString(),
        ...(input.generation ? { generation: input.generation } : {}),
        ...(input.media ? { media: input.media } : {}),
      };
      const posts = await readPosts(runtimeConfig.dataDirectory);
      posts.push(post);
      await savePosts(runtimeConfig.dataDirectory, posts);
      sendJson(response, 201, post);
      return;
    }

    // 관심은 일반 계정도 쓴다. 홍보물을 만들지 않는 사람이 모아 보는 자리라 역할을 가리지 않는다.
    const bookmarkMatch = requestUrl.pathname.match(/^\/api\/posts\/([^/]+)\/bookmark$/);
    if (request.method === "PATCH" && bookmarkMatch) {
      const users = await readUsers(runtimeConfig.dataDirectory);
      const viewer = getAuthenticatedUser(request, users, runtimeConfig.sessionSecret);
      if (!viewer) {
        sendJson(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      const body = await readRequestBody(request);
      const bookmarked = (body as Record<string, unknown> | null)?.bookmarked;
      if (typeof bookmarked !== "boolean") {
        sendJson(response, 400, { message: "bookmarked는 true 또는 false여야 합니다." });
        return;
      }
      const postId = decodeURIComponent(bookmarkMatch[1] ?? "");
      const posts = await readPosts(runtimeConfig.dataDirectory);
      // 없는 글을 담아 두면 목록에 빈 자리가 생기므로 있는 것만 받는다.
      if (bookmarked && !posts.some((post) => post.id === postId)) {
        sendJson(response, 404, { message: "관심에 담을 홍보물을 찾을 수 없습니다." });
        return;
      }
      const stored = users.find((existing) => existing.id === viewer.id);
      if (!stored) {
        sendJson(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      const current = new Set(stored.bookmarks ?? []);
      if (bookmarked) current.add(postId);
      else current.delete(postId);
      stored.bookmarks = [...current];
      await saveUsers(runtimeConfig.dataDirectory, users);
      sendJson(response, 200, { bookmarks: stored.bookmarks });
      return;
    }

    const deploymentMatch = requestUrl.pathname.match(/^\/api\/posts\/([^/]+)\/deployment$/);
    if (request.method === "PATCH" && deploymentMatch) {
      const user = getAuthenticatedUser(request, await readUsers(runtimeConfig.dataDirectory), runtimeConfig.sessionSecret);
      if (!user) {
        sendJson(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      const deploymentInput = readDeploymentInput(await readRequestBody(request));
      if (!deploymentInput) {
        sendJson(response, 400, { message: "배포 채널을 하나 이상 선택해야 합니다." });
        return;
      }
      const postId = decodeURIComponent(deploymentMatch[1] ?? "");
      const posts = await readPosts(runtimeConfig.dataDirectory);
      const post = posts.find((item) => item.id === postId);
      if (!post) {
        sendJson(response, 404, { message: "배포할 홍보물을 찾을 수 없습니다." });
        return;
      }
      if (post.creatorId !== user.id) {
        sendJson(response, 403, { message: "본인이 만든 홍보물만 배포할 수 있습니다." });
        return;
      }
      const previousResults = post.deployment?.results ?? [];
      const alreadyPublished = new Map(previousResults
        .filter((result) => result.status === "published")
        .map((result) => [result.channel, result]));
      const channelsToPublish = deploymentInput.channels.filter((channel) => !alreadyPublished.has(channel));
      const attemptedResults = await publishConnectedSocialChannels(
        user.id,
        post,
        channelsToPublish,
        deploymentInput.assets,
        {
          dataDirectory: runtimeConfig.dataDirectory,
          publicApiOrigin: runtimeConfig.publicApiOrigin,
          socialTokenSecret: runtimeConfig.socialTokenSecret,
        },
      );
      const resultByChannel = new Map(previousResults.map((result) => [result.channel, result]));
      for (const result of attemptedResults) resultByChannel.set(result.channel, result);
      const results = [...resultByChannel.values()];
      const publishedChannels = results.filter((result) => result.status === "published").map((result) => result.channel);
      const publishedAt = post.deployment?.publishedAt ?? new Date().toISOString();
      post.deployment = { channels: publishedChannels, publishedAt, results };
      await savePosts(runtimeConfig.dataDirectory, posts);
      sendJson(response, 200, {
        publishedAt,
        results: deploymentInput.channels.flatMap((channel) => {
          const result = resultByChannel.get(channel);
          return result ? [result] : [];
        }),
      });
      return;
    }

    if (requestUrl.pathname === "/api" || requestUrl.pathname.startsWith("/api/")) {
      sendJson(response, 404, { message: "요청한 API를 찾을 수 없습니다." });
      return;
    }

    const handledByStaticWeb = await handleStaticWebRoute(
      request,
      response,
      requestUrl,
      runtimeConfig.webDirectory,
    );
    if (handledByStaticWeb) return;

    sendJson(response, 404, { message: "요청한 파일을 찾을 수 없습니다." });
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      sendJson(response, 413, { message: error.message });
      return;
    }
    console.error(error);
    sendJson(response, 500, { message: "서버 처리 중 오류가 발생했습니다." });
  }
});

server.listen(runtimeConfig.port, runtimeConfig.host, () => {
  console.log(`PromHub server is listening on http://${runtimeConfig.host}:${runtimeConfig.port}`);
  if (runtimeConfig.socialTokenSecret) {
    startSocialPostInsightScheduler({
      dataDirectory: runtimeConfig.dataDirectory,
      publicApiOrigin: runtimeConfig.publicApiOrigin,
      socialTokenSecret: runtimeConfig.socialTokenSecret,
      readPosts: () => readPosts(runtimeConfig.dataDirectory),
    });
  }
});
