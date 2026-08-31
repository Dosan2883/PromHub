import type { IncomingMessage, ServerResponse } from "node:http";
import { loadContentStudioConfig, publicContentStudioConfig } from "./config.js";
import { ProviderError } from "./provider-error.js";
import { generateCopyWithGemini } from "./providers/gemini-copywriter.js";
import { generateCopyWithOpenAi } from "./providers/openai-copywriter.js";
import { generateCopyWithAnthropic } from "./providers/anthropic-copywriter.js";
import { generateCardNewsImages } from "./providers/pollinations-card-news.js";
import { generateCardNewsImagesWithOpenAi } from "./providers/openai-card-news.js";
import { generateCardNewsImagesWithGemini } from "./providers/gemini-card-news.js";
import { getShortFormVideoStatus, queueShortFormVideo } from "./providers/shotstack-short-form.js";
import { ingestRenderImage } from "./providers/shotstack-ingest.js";
import { lookupCardNewsModels, lookupCopyModels } from "./providers/model-lookup.js";
import type { CardNewsProvider, ContentBrief, CopyProvider } from "./types.js";
import { readGeneratedImage, saveGeneratedImage } from "./generated-media-store.js";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";

const allowedOrigin = loadServerRuntimeConfig().allowedOrigin;

type RouteDependencies = {
  readBody(request: IncomingMessage): Promise<unknown>;
  sendJson(response: ServerResponse, statusCode: number, body: unknown): void;
  getAuthenticatedUser(): Promise<{ id: string; role: "creator" | "viewer" } | undefined>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isSizedString(value: unknown, maximumLength: number): value is string {
  return isNonEmptyString(value) && value.trim().length <= maximumLength;
}

function isHttpsUrl(value: unknown): value is string {
  if (!isSizedString(value, 2_048)) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function isContentBrief(value: unknown): value is ContentBrief {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const sourcePhoto = candidate.sourcePhoto as Record<string, unknown> | undefined;
  const hasValidSourcePhoto = sourcePhoto === undefined || (
    sourcePhoto !== null
    && typeof sourcePhoto === "object"
    && isSizedString(sourcePhoto.title, 300)
    && isSizedString(sourcePhoto.location, 300)
    && isSizedString(sourcePhoto.provider, 300)
  );
  return isSizedString(candidate.topic, 2_000)
    && [candidate.audience, candidate.channel, candidate.tone, candidate.goal]
      .every((field) => isSizedString(field, 300))
    && hasValidSourcePhoto;
}

/** 브라우저가 출처를 새겨 올려보내는 사진의 상한. 본문을 읽기 전에 헤더로 먼저 걸러 디스크를 지킨다. */
const maximumAttributedImageBytes = 8 * 1024 * 1024;

/**
 * 영상 한 편에 넣을 수 있는 사진 수.
 * 더 넣을 수야 있지만 한 장이 스치는 시간이 짧아져, 어디를 봤는지 남지 않는다.
 */
const maximumVideoImages = 5;

/** 사진 여러 장이 한 요청에 실리므로 영상 경로만 상한을 따로 둔다. 서버 본문 상한 안이다. */
const maximumVideoRequestBytes = 12 * 1024 * 1024;

/**
 * 클라이언트가 보낸 data URL에서 JPEG 바이트를 꺼낸다.
 * 확장자는 호출자가 정하는 값이라 믿을 수 없으므로, 실제 앞머리(FF D8 FF)로 JPEG인지 확인한다.
 */
function readJpegDataUrl(value: unknown): Buffer | undefined {
  if (typeof value !== "string") return undefined;
  const prefix = "data:image/jpeg;base64,";
  if (!value.startsWith(prefix)) return undefined;
  const base64 = value.slice(prefix.length);
  if (base64.length > maximumAttributedImageBytes) return undefined;
  const image = Buffer.from(base64, "base64");
  const isJpeg = image.length > 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
  return isJpeg ? image : undefined;
}

/** 프록시로 대신 받아올 수 있는 이미지 호스트. 임의 주소를 서버가 대신 요청하지 않도록 화이트리스트로 제한한다. */
const allowedSourceImageHosts = new Set(["tong.visitkorea.or.kr", "media.pollinations.ai"]);

function isAllowedSourceImage(value: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && allowedSourceImageHosts.has(url.hostname);
  } catch {
    return false;
  }
}

function isCopyProvider(value: unknown): value is CopyProvider {
  return value === "gemini" || value === "openai" || value === "anthropic";
}

function isCardNewsProvider(value: unknown): value is CardNewsProvider {
  return value === "pollinations" || value === "openai" || value === "gemini";
}

function isImageRequest(value: unknown): value is { prompt: string; count: number } {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return isSizedString(candidate.prompt, 4_000)
    && Number.isInteger(candidate.count)
    && Number(candidate.count) >= 1
    && Number(candidate.count) <= 10;
}

/**
 * https 검사는 서버가 아무 주소나 대신 받아오지 않게 막으려는 것이라,
 * 주소로만 넘길 때에만 뜻이 있다. 사진을 데이터로 함께 보냈으면 그 주소는
 * 렌더 쪽에 올린 주소로 갈아끼워져 쓰이지 않으므로, 형식을 따질 이유가 없다.
 * (따지면 우리 서버가 만든 http 주소 — AI 그림 — 가 쓰지도 않을 검사에 걸린다.)
 */
function isVideoRequest(value: unknown): value is { title: string; script: string; imageUrl?: string; imageUrls?: string[] } {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (!isSizedString(candidate.title, 300) || !isSizedString(candidate.script, 4_000)) return false;
  // 사진은 네 가지 모양 중 하나로 온다 — 실어 보낸 것 한 장·여러 장, 주소 한 개·여러 개.
  // 옛 모양(image·imageUrl)도 그대로 받는다. 앱 셸이 아직 그쪽으로 보낼 수 있다.
  if (candidate.image !== undefined || isHttpsUrl(candidate.imageUrl)) return true;
  if (Array.isArray(candidate.images) && candidate.images.length > 0) return true;
  return Array.isArray(candidate.imageUrls) && candidate.imageUrls.every((url) => isHttpsUrl(url)) && candidate.imageUrls.length > 0;
}

export async function handleContentStudioRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  dependencies: RouteDependencies,
): Promise<boolean> {
  if (!requestUrl.pathname.startsWith("/api/content-studio")) return false;
  const config = await loadContentStudioConfig();

  try {
    const mediaMatch = requestUrl.pathname.match(/^\/api\/content-studio\/media\/([^/]+)$/);
    if (request.method === "GET" && mediaMatch) {
      const media = await readGeneratedImage(mediaMatch[1]);
      if (!media) {
        dependencies.sendJson(response, 404, { message: "생성된 이미지 파일을 찾을 수 없습니다." });
        return true;
      }
      response.writeHead(200, {
        "Content-Type": media.mediaType,
        "Content-Length": media.body.byteLength,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": allowedOrigin,
      });
      response.end(media.body);
      return true;
    }

    // 관광공사 이미지 서버가 CORS 헤더를 주지 않아 브라우저 캔버스가 원본을 읽지 못한다.
    // 크롭 미리보기와 채널별 내려받기를 위해, 허용된 호스트에 한해 서버가 대신 받아 같은 출처로 넘긴다.
    if (request.method === "GET" && requestUrl.pathname === "/api/content-studio/source-image") {
      const target = requestUrl.searchParams.get("url");
      if (!isAllowedSourceImage(target)) {
        dependencies.sendJson(response, 400, { message: "허용되지 않은 이미지 주소입니다." });
        return true;
      }
      const upstream = await fetch(target, { signal: AbortSignal.timeout(30_000) });
      if (!upstream.ok) {
        dependencies.sendJson(response, 502, { message: `원본 이미지를 가져오지 못했습니다. (${upstream.status})` });
        return true;
      }
      const mediaType = upstream.headers.get("content-type") || "image/jpeg";
      if (!mediaType.startsWith("image/")) {
        dependencies.sendJson(response, 502, { message: "원본 주소가 이미지가 아닙니다." });
        return true;
      }
      const body = Buffer.from(await upstream.arrayBuffer());
      response.writeHead(200, {
        "Content-Type": mediaType,
        "Content-Length": body.byteLength,
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": allowedOrigin,
      });
      response.end(body);
      return true;
    }

    // 피드에 실리는 사진은 관광공사 원본 주소를 그대로 가리켜 출처가 화면에 드러나지 않는다.
    // 브라우저가 출처를 새긴 사본을 만들어 보내면 여기서 받아 두고, 게시물이 그 사본을 가리키게 한다.
    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/attributed-image") {
      const user = await dependencies.getAuthenticatedUser();
      if (!user) {
        dependencies.sendJson(response, 401, { message: "로그인이 필요합니다." });
        return true;
      }
      if (user.role !== "creator") {
        dependencies.sendJson(response, 403, { message: "홍보물 제작 계정만 사진을 올릴 수 있습니다." });
        return true;
      }
      // 본문을 통째로 버퍼에 담기 전에 길이부터 본다.
      if (Number(request.headers["content-length"]) > maximumAttributedImageBytes) {
        dependencies.sendJson(response, 413, { message: "사진이 너무 큽니다." });
        return true;
      }
      const body = await dependencies.readBody(request) as Record<string, unknown> | null;
      const image = readJpegDataUrl(body?.image);
      if (!image) {
        dependencies.sendJson(response, 400, { message: "출처를 새긴 JPEG 사진이 필요합니다." });
        return true;
      }
      dependencies.sendJson(response, 201, { url: await saveGeneratedImage(image, "image/jpeg") });
      return true;
    }

    if (request.method === "GET" && requestUrl.pathname === "/api/content-studio/config") {
      dependencies.sendJson(response, 200, publicContentStudioConfig(config));
      return true;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/models") {
      const input = await dependencies.readBody(request);
      const candidate = input && typeof input === "object" ? input as Record<string, unknown> : {};
      const apiKey = isNonEmptyString(candidate.apiKey) ? candidate.apiKey.trim() : undefined;
      if (!apiKey) {
        dependencies.sendJson(response, 400, { message: "API 키를 입력해 주세요." });
        return true;
      }
      const result = candidate.scope === "cardNews" ? await lookupCardNewsModels(apiKey) : await lookupCopyModels(apiKey);
      dependencies.sendJson(response, 200, result);
      return true;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/copy") {
      const input = await dependencies.readBody(request);
      if (!isContentBrief(input)) {
        dependencies.sendJson(response, 400, { message: "글 주제와 작성 조건을 모두 입력해 주세요." });
        return true;
      }
      const candidate = input as Record<string, unknown>;
      const provider = isCopyProvider(candidate.provider) ? candidate.provider : "gemini";
      const userApiKey = isNonEmptyString(candidate.apiKey) ? candidate.apiKey.trim() : undefined;
      const brief: ContentBrief = {
        topic: input.topic,
        audience: input.audience,
        channel: input.channel,
        tone: input.tone,
        goal: input.goal,
        provider,
        ...(input.sourcePhoto ? { sourcePhoto: input.sourcePhoto } : {}),
      };
      const providerConfig = provider === "openai" ? config.openai : provider === "anthropic" ? config.anthropic : config.gemini;
      const apiKey = userApiKey || providerConfig.apiKey;
      const model = isNonEmptyString(candidate.model) ? candidate.model.trim() : providerConfig.model;
      const generated = provider === "openai"
        ? await generateCopyWithOpenAi(brief, apiKey, model)
        : provider === "anthropic"
          ? await generateCopyWithAnthropic(brief, apiKey, model)
          : await generateCopyWithGemini(brief, apiKey, model);
      dependencies.sendJson(response, 200, generated);
      return true;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/card-news") {
      const input = await dependencies.readBody(request);
      if (!isImageRequest(input)) {
        dependencies.sendJson(response, 400, { message: "카드뉴스 이미지 프롬프트가 필요합니다." });
        return true;
      }
      const candidate = input as Record<string, unknown>;
      const provider = isCardNewsProvider(candidate.provider) ? candidate.provider : "pollinations";
      const userApiKey = isNonEmptyString(candidate.apiKey) ? candidate.apiKey.trim() : undefined;
      const requestedModel = isNonEmptyString(candidate.model) ? candidate.model.trim() : undefined;
      const generated = provider === "openai"
        ? await generateCardNewsImagesWithOpenAi(input.prompt, userApiKey || config.openaiImage.apiKey, requestedModel || config.openaiImage.model, input.count)
        : provider === "gemini"
          ? await generateCardNewsImagesWithGemini(input.prompt, userApiKey || config.geminiImage.apiKey, requestedModel || config.geminiImage.model, input.count)
          : await generateCardNewsImages(input.prompt, userApiKey || config.pollinations.apiKey, requestedModel || config.pollinations.model, input.count, Boolean(userApiKey));
      dependencies.sendJson(response, 200, generated);
      return true;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/short-form") {
      // 서버 키로 렌더를 돌리고 사진까지 렌더 저장소에 올리는 경로라, 홍보물을 만들 사람만 들어온다.
      const user = await dependencies.getAuthenticatedUser();
      if (!user) {
        dependencies.sendJson(response, 401, { message: "로그인이 필요합니다." });
        return true;
      }
      if (user.role !== "creator") {
        dependencies.sendJson(response, 403, { message: "홍보물 제작 계정만 영상을 만들 수 있습니다." });
        return true;
      }
      // 사진을 여러 장 실어 보낼 수 있는 경로라 본문을 담기 전에 길이부터 본다.
      if (Number(request.headers["content-length"]) > maximumVideoRequestBytes) {
        dependencies.sendJson(response, 413, { message: "사진이 너무 큽니다." });
        return true;
      }
      const input = await dependencies.readBody(request);
      if (!isVideoRequest(input)) {
        dependencies.sendJson(response, 400, { message: "제목, 대본, 카드뉴스 이미지가 필요합니다." });
        return true;
      }
      const candidate = input as Record<string, unknown>;
      const userApiKey = isNonEmptyString(candidate.apiKey) ? candidate.apiKey.trim() : undefined;
      const apiKey = userApiKey || config.shotstack.apiKey;
      // 사진을 함께 보냈으면 주소를 알려주는 대신 렌더 쪽에 직접 올린다.
      // 그래야 우리 서버가 밖에서 닿지 않는 곳에 있어도 렌더가 사진을 받아볼 수 있다.
      // 한 장만 보내던 옛 모양(image)도 여기서 한 장짜리 목록으로 받아 같은 길을 타게 한다.
      const sent = Array.isArray(candidate.images) ? candidate.images
        : candidate.image !== undefined ? [candidate.image]
          : [];
      if (sent.length > maximumVideoImages) {
        dependencies.sendJson(response, 400, { message: `영상에는 사진을 ${maximumVideoImages}장까지 넣을 수 있습니다.` });
        return true;
      }
      const images = sent.map((value) => readJpegDataUrl(value))
        .filter((value): value is Buffer => value !== undefined);
      if (images.length !== sent.length) {
        dependencies.sendJson(response, 400, { message: "영상에 넣을 JPEG 사진이 올바르지 않습니다." });
        return true;
      }
      if (images.length && !apiKey) {
        dependencies.sendJson(response, 503, { message: "SHOTSTACK_API_KEY가 설정되지 않았습니다." });
        return true;
      }
      // 사진을 실어 보냈으면 그걸 올린 주소를 쓰고, 아니면 받은 주소를 그대로 쓴다.
      // 둘 다 없는 요청은 isVideoRequest에서 걸리지만, 여기서도 값을 확정해 둔다.
      // 올리기는 한꺼번에 한다 — 다섯 장을 차례로 기다리면 그만큼 렌더가 늦게 시작한다.
      // ⚠️ 주소는 여기서 다시 거른다. isVideoRequest 는 사진이 「어떤 모양으로든 있다」만 보므로,
      // image 와 엉터리 imageUrls 를 함께 보내면 검사되지 않은 주소가 그대로 렌더로 넘어간다.
      const fallbackUrls = (Array.isArray(input.imageUrls) ? input.imageUrls
        : input.imageUrl ? [input.imageUrl]
          : []).filter((url) => isHttpsUrl(url));
      const imageUrls = images.length
        ? await Promise.all(images.map((value) => (
          ingestRenderImage(value, "image/jpeg", apiKey as string, config.shotstack.environment)
        )))
        : fallbackUrls.slice(0, maximumVideoImages);
      if (!imageUrls.length) {
        dependencies.sendJson(response, 400, { message: "영상에 넣을 사진이 필요합니다." });
        return true;
      }
      const render = await queueShortFormVideo(
        { ...input, imageUrls },
        apiKey,
        config.shotstack.environment,
        config.shotstack.output,
      );
      dependencies.sendJson(response, 202, render);
      return true;
    }

    const statusMatch = requestUrl.pathname.match(/^\/api\/content-studio\/short-form\/([^/]+)$/);
    if (request.method === "GET" && statusMatch) {
      const render = await getShortFormVideoStatus(statusMatch[1], config.shotstack.apiKey, config.shotstack.environment);
      dependencies.sendJson(response, 200, render);
      return true;
    }

    dependencies.sendJson(response, 404, { message: "콘텐츠 스튜디오 API를 찾을 수 없습니다." });
    return true;
  } catch (error) {
    if (error instanceof ProviderError) {
      dependencies.sendJson(response, error.statusCode, { message: error.message });
      return true;
    }
    throw error;
  }
}
