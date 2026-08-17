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
import { lookupCardNewsModels, lookupCopyModels } from "./providers/model-lookup.js";
import type { CardNewsProvider, ContentBrief, CopyProvider } from "./types.js";
import { readGeneratedImage } from "./generated-media-store.js";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";

const allowedOrigin = loadServerRuntimeConfig().allowedOrigin;

type RouteDependencies = {
  readBody(request: IncomingMessage): Promise<unknown>;
  sendJson(response: ServerResponse, statusCode: number, body: unknown): void;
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

function isVideoRequest(value: unknown): value is { title: string; script: string; imageUrl: string } {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return isSizedString(candidate.title, 300)
    && isSizedString(candidate.script, 4_000)
    && isHttpsUrl(candidate.imageUrl);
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
          : await generateCardNewsImages(input.prompt, userApiKey || config.pollinations.apiKey, requestedModel || config.pollinations.model, input.count);
      dependencies.sendJson(response, 200, generated);
      return true;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/short-form") {
      const input = await dependencies.readBody(request);
      if (!isVideoRequest(input)) {
        dependencies.sendJson(response, 400, { message: "제목, 대본, 카드뉴스 이미지가 필요합니다." });
        return true;
      }
      const candidate = input as Record<string, unknown>;
      const userApiKey = isNonEmptyString(candidate.apiKey) ? candidate.apiKey.trim() : undefined;
      const render = await queueShortFormVideo(input, userApiKey || config.shotstack.apiKey, config.shotstack.environment);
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
