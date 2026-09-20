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
import { MAX_IMAGES } from "./providers/shotstack-timeline.js";
import { translatePromptToEnglish } from "./providers/prompt-translate.js";
import { fetchTourismPlace } from "../tourism-data/tourism-data-provider.js";
import { ingestRenderImage } from "./providers/shotstack-ingest.js";
import { lookupCardNewsModels, lookupCopyModels } from "./providers/model-lookup.js";
import type { CardNewsProvider, ContentBrief, CopyProvider } from "./types.js";
import { readGeneratedMedia, saveGeneratedImage, saveGeneratedVideo } from "./generated-media-store.js";
import {
  deleteApiKey,
  isApiKeySlot,
  readApiKey,
  readApiKeySummaries,
  saveApiKey,
  type ApiKeySlot,
} from "./api-key-store.js";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";
import { readCardNewsFont } from "./card-news-font-store.js";
import { isMp4Video, MAXIMUM_SHORT_FORM_UPLOAD_BYTES } from "./short-form-upload.js";
import { requiresContentStudioAuthentication } from "./content-studio-access.js";
import { consumeContentStudioRequest } from "./content-studio-rate-limit.js";
import { canUseServerAi, serverApiKeyFor } from "./server-ai-access.js";

const runtimeConfig = loadServerRuntimeConfig();
const allowedOrigin = runtimeConfig.allowedOrigin;

/**
 * 로그인한 사람이 맡겨 둔 키를 꺼낸다. 맡긴 것이 없으면 undefined —
 * 부르는 쪽이 서버 기본 키로 넘어간다.
 *
 * ⚠️ 꺼낸 값은 여기서 생성 제공자에게만 넘기고 **응답에 절대 싣지 않는다.**
 * 맡아 둔 키를 돌려주는 길이 하나라도 생기면 그 길로 남의 키가 새어 나간다.
 */
async function storedApiKey(
  slot: ApiKeySlot,
  getUser: () => Promise<{ id: string } | undefined>,
): Promise<string | undefined> {
  if (!runtimeConfig.apiKeySecret) return undefined;
  const user = await getUser();
  if (!user) return undefined;
  const stored = await readApiKey(runtimeConfig.dataDirectory, runtimeConfig.apiKeySecret, user.id, slot);
  return stored?.apiKey;
}

type RouteDependencies = {
  readBody(request: IncomingMessage): Promise<unknown>;
  readBytes(request: IncomingMessage, maximumBytes: number): Promise<Buffer>;
  sendJson(response: ServerResponse, statusCode: number, body: unknown, extraHeaders?: Record<string, string>): void;
  getAuthenticatedUser(): Promise<{ id: string; role: "creator"; serverAiAccess?: boolean } | undefined>;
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
  const hasValidRegion = candidate.region === undefined || isSizedString(candidate.region, 160);
  // ⚠️ 담당자가 적어 넣는 사실. 프롬프트에 그대로 실려 가므로 길이를 막아 둔다.
  const hasValidKnownFacts = candidate.knownFacts === undefined || isSizedString(candidate.knownFacts, 2_000);
  return isSizedString(candidate.topic, 2_000)
    && [candidate.audience, candidate.tone, candidate.goal]
      .every((field) => isSizedString(field, 300))
    && hasValidRegion
    && hasValidKnownFacts
    && hasValidSourcePhoto;
}

/** 브라우저가 출처를 새겨 올려보내는 사진의 상한. 본문을 읽기 전에 헤더로 먼저 걸러 디스크를 지킨다. */
const maximumAttributedImageBytes = 8 * 1024 * 1024;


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
const allowedSourceImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maximumSourceImageBytes = 16 * 1024 * 1024;

function isAllowedSourceImage(value: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && allowedSourceImageHosts.has(url.hostname);
  } catch {
    return false;
  }
}

async function readUpstreamBytes(response: Response, maximumBytes: number): Promise<Buffer | undefined> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) return undefined;
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maximumBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), size);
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

/** 렌더 서비스가 만든 영상의 상한. 25초짜리가 5MB 안쪽이라 넉넉하다. */
const maximumRenderedVideoBytes = 64 * 1024 * 1024;
/**
 * 영상을 받아 올 수 있는 곳. 렌더 서비스가 알려준 주소만 받는다.
 *
 * ⚠️ `.amazonaws.com` 으로만 걸러서는 부족하다 — S3 버킷은 누구나 만들 수 있어
 * 그 조건이면 남의 버킷도 통과한다. 렌더 서비스가 쓰는 이름까지 함께 본다.
 */
function isRenderOutputUrl(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if (url.hostname.endsWith(".shotstack.io")) return true;
  return url.hostname.startsWith("shotstack-") && url.hostname.endsWith(".amazonaws.com");
}

/**
 * 같은 렌더를 두 번 받아 두지 않게 기억한다.
 * 상태 조회는 여러 번 오는데 그때마다 내려받으면 같은 영상이 디스크에 쌓인다.
 *
 * ⚠️ 서버가 오래 떠 있으면 이 표도 계속 자란다. 오래된 것부터 버려 상한을 둔다 —
 * 버려져도 다시 받아 둘 뿐이라 잃는 것이 없다.
 */
const storedRenders = new Map<string, string>();
const maximumRememberedRenders = 200;

/**
 * 렌더된 영상을 받아 우리 저장소에 둔다. 돌려주는 값은 우리 주소다.
 *
 * ⚠️ 렌더 서비스가 알려준 주소만 받는다. 그 호스트가 아니면 손대지 않는다 —
 * 서버가 아무 주소나 대신 내려받는 창구가 되면 안 된다.
 */
async function keepRenderedVideo(renderId: string, url: string): Promise<string | undefined> {
  const already = storedRenders.get(renderId);
  if (already) return already;
  try {
    const address = new URL(url);
    if (!isRenderOutputUrl(address)) return undefined;
    const response = await fetch(address, { redirect: "error", signal: AbortSignal.timeout(120_000) });
    if (!response.ok) return undefined;
    const length = Number(response.headers.get("content-length"));
    if (length > maximumRenderedVideoBytes) return undefined;
    const body = Buffer.from(await response.arrayBuffer());
    if (body.byteLength > maximumRenderedVideoBytes) return undefined;
    // 무엇을 받았는지는 헤더가 아니라 앞머리로 본다 — readJpegDataUrl 이 사진에 하는 것과 같다.
    // 엉뚱한 것을 mp4 로 저장해 두면 우리 주소로 남의 내용을 내보내게 된다.
    if (body.byteLength < 12 || body.subarray(4, 8).toString("latin1") !== "ftyp") return undefined;
    const stored = await saveGeneratedVideo(body);
    if (storedRenders.size >= maximumRememberedRenders) {
      storedRenders.delete(storedRenders.keys().next().value as string);
    }
    storedRenders.set(renderId, stored);
    return stored;
  } catch {
    return undefined;
  }
}

/** 설명을 찾아볼 장소 수. 장소마다 바깥 API 를 두 번 부르므로 늘어날수록 문구가 늦게 나온다. */
const MAX_OVERVIEW_PLACES = 3;

/** 설명 조회에 줄 시간. 넘기면 근거 없이 간다 — 문구 만들기를 붙잡아 두지 않는다. */
const OVERVIEW_BUDGET_MS = 6_000;

/**
 * 담은 장소의 공식 설명을 모은다.
 * 실패해도 조용히 넘긴다 — 키가 없거나 그 장소가 관광정보에 없을 수 있고,
 * 그때 문구 만들기까지 막으면 설명 하나 때문에 아무것도 못 만든다.
 */
async function placeOverviews(brief: ContentBrief): Promise<Array<{ title: string; overview: string }>> {
  const photo = brief.sourcePhoto;
  const seen = new Map<string, { title: string; location: string }>();
  if (photo) {
    for (const place of [{ title: photo.title, location: photo.location }, ...(photo.others ?? [])]) {
      if (place.title && !seen.has(place.title)) seen.set(place.title, place);
    }
  } else {
    /**
     * ⚠️⚠️ **사진 없이 주제만 적은 길이 그동안 비어 있었다.**
     * 여기서 곧장 `[]` 를 돌려주는 바람에, 손으로 친 주제는 근거가 **하나도 없이** AI 에게 갔다.
     * 그러면 AI 는 기억으로 채운다 — 「신창동유적지」를 적었더니 사실과 다른 글이 나온 자리다.
     * 사진을 담은 길에만 공식 설명이 붙어 있었으니, 정작 더 위험한 쪽이 무방비였다.
     *
     * ⚠️⚠️ **지역을 모르면 아예 안 찾는다.** 이름만으로 찾으면 엉뚱한 곳이 걸리고,
     *    그러면 AI 는 「공식 설명」이라는 딱지가 붙은 **남의 동네 이야기**를 사실로 받아쓴다.
     *    지금보다 나쁘다. 실측: 「무등산」으로 찾으면 **강남의 같은 이름 고깃집**이 1순위로 나온다.
     *    ⚠️ 담당자의 지자체를 넘기면 matchingPlace 가 주소로 거른다 — 두 토막 이상인데 한 토막도
     *       안 맞으면 아예 못 찾은 것으로 친다. 다른 지역 장소는 걸리는 대신 **버려진다.**
     * ⚠️ 장소가 아니면(「여름 밤바다 축제」) 못 찾고, 그때는 copy-schema 가
     *    「확인된 설명이 없다」고 못 박아 조심스럽게 쓰게 한다.
     */
    const topic = brief.topic.trim();
    const region = brief.region?.trim();
    if (topic && region) seen.set(topic, { title: topic, location: region });
  }
  if (seen.size === 0) return [];

  const lookups = Promise.all([...seen.values()].slice(0, MAX_OVERVIEW_PLACES).map(async (place) => {
    try {
      const detail = await fetchTourismPlace({ title: place.title, location: place.location });
      return detail?.overview ? { title: place.title, overview: detail.overview } : undefined;
    } catch {
      return undefined;
    }
  }));
  /**
   * ⚠️ 오래 기다리지 않는다. 설명은 **있으면 좋은 것**이지 없으면 못 만드는 것이 아니다.
   * 관광정보 API 는 실제로 며칠씩 응답이 없던 적이 있는데(연결은 되는데 0바이트),
   * 그때 이 조회가 끝나기를 기다리면 **문구 만들기 자체가 30초 넘게 멈춘다.**
   * 이제 주제만 적어도 이 길을 지나므로, 늦으면 근거 없이 가되 화면은 안 멈추게 한다.
   */
  // ⚠️ 두 약속의 원소 타입을 같게 적는다. 다르면 Promise.race 가 합집합 배열이 되어
  //    아래 `item is` 좁히기가 안 먹는다(tsconfig.server 에서만 잡히는 자리다).
  type Overview = { title: string; overview: string };
  const timeout = new Promise<(Overview | undefined)[]>((resolve) => {
    setTimeout(() => resolve([]), OVERVIEW_BUDGET_MS);
  });
  const found = await Promise.race([lookups, timeout]);
  return found.filter((item): item is Overview => item !== undefined);
}

/**
 * 무엇에 근거를 댔고 무엇을 못 댔는지.
 *
 * ⚠️ copy-schema 의 placeOverviewPromptLines 와 **같은 규칙으로 센다.** 둘이 어긋나면
 *    AI 에게는 「설명이 없다」고 해 놓고 화면에는 「확인됨」이라 뜨는 일이 생긴다.
 */
function copyGrounding(brief: ContentBrief): { grounded: string[]; missing: string[]; knownFacts: boolean } {
  const photo = brief.sourcePhoto;
  const asked = photo
    ? [...new Set([photo.title, ...(photo.others ?? []).map((item) => item.title)])].filter(Boolean)
    : [brief.topic.trim()].filter(Boolean);
  const found = (brief.placeOverviews ?? []).filter((place) => place.overview.trim());
  return {
    grounded: found.map((place) => place.title),
    missing: asked.filter((title) => !found.some((place) => place.title === title)),
    knownFacts: Boolean(brief.knownFacts?.trim()),
  };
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
    if (request.method === "GET" && requestUrl.pathname === "/api/content-studio/font/maplestory-light") {
      const font = await readCardNewsFont();
      if (!font) {
        dependencies.sendJson(response, 404, { message: "카드뉴스 글꼴 파일을 찾을 수 없습니다." });
        return true;
      }
      response.writeHead(200, {
        "Content-Type": "font/ttf",
        "Content-Length": font.byteLength,
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": allowedOrigin,
        "X-Content-Type-Options": "nosniff",
      });
      response.end(font);
      return true;
    }

    const mediaMatch = requestUrl.pathname.match(/^\/api\/content-studio\/media\/([^/]+)$/);
    if (request.method === "GET" && mediaMatch) {
      const media = await readGeneratedMedia(mediaMatch[1]);
      if (!media) {
        dependencies.sendJson(response, 404, { message: "생성된 파일을 찾을 수 없습니다." });
        return true;
      }
      response.writeHead(200, {
        "Content-Type": media.mediaType,
        // 바깥에서 받아 온 파일도 여기로 나간다. 브라우저가 형식을 짐작하게 두면
        // 내용에 따라 우리 주소에서 실행될 수 있다.
        "X-Content-Type-Options": "nosniff",
        "Content-Length": media.body.byteLength,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": allowedOrigin,
      });
      response.end(media.body);
      return true;
    }

    const requiresAuthentication = requiresContentStudioAuthentication(requestUrl.pathname);
    const authenticatedUser = requiresAuthentication
      ? await dependencies.getAuthenticatedUser()
      : undefined;
    if (requiresAuthentication) {
      if (!authenticatedUser) {
        dependencies.sendJson(response, 401, { message: "로그인이 필요합니다." });
        return true;
      }
      const retryAfter = consumeContentStudioRequest(authenticatedUser.id, requestUrl.pathname);
      if (retryAfter > 0) {
        dependencies.sendJson(response, 429, { message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, {
          "Retry-After": String(retryAfter),
        });
        return true;
      }
    }

    // 관광공사 이미지 서버가 CORS 헤더를 주지 않아 브라우저 캔버스가 원본을 읽지 못한다.
    // 크롭 미리보기와 채널별 내려받기를 위해, 허용된 호스트에 한해 서버가 대신 받아 같은 출처로 넘긴다.
    if (request.method === "GET" && requestUrl.pathname === "/api/content-studio/source-image") {
      const target = requestUrl.searchParams.get("url");
      if (!isAllowedSourceImage(target)) {
        dependencies.sendJson(response, 400, { message: "허용되지 않은 이미지 주소입니다." });
        return true;
      }
      const upstream = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(30_000) });
      if (!upstream.ok) {
        dependencies.sendJson(response, 502, { message: `원본 이미지를 가져오지 못했습니다. (${upstream.status})` });
        return true;
      }
      const mediaType = upstream.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() || "image/jpeg";
      if (!allowedSourceImageTypes.has(mediaType)) {
        dependencies.sendJson(response, 502, { message: "원본 주소가 이미지가 아닙니다." });
        return true;
      }
      const body = await readUpstreamBytes(upstream, maximumSourceImageBytes);
      if (!body) {
        dependencies.sendJson(response, 502, { message: "원본 이미지가 너무 큽니다." });
        return true;
      }
      response.writeHead(200, {
        "Content-Type": mediaType,
        "Content-Length": body.byteLength,
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": allowedOrigin,
        "X-Content-Type-Options": "nosniff",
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

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/short-form-upload") {
      const user = await dependencies.getAuthenticatedUser();
      if (!user) {
        dependencies.sendJson(response, 401, { message: "로그인이 필요합니다." });
        return true;
      }
      const contentLength = Number(request.headers["content-length"]);
      if (Number.isFinite(contentLength) && contentLength > MAXIMUM_SHORT_FORM_UPLOAD_BYTES) {
        dependencies.sendJson(response, 413, { message: "숏폼 파일은 64MB까지 업로드할 수 있습니다." });
        return true;
      }
      const contentType = request.headers["content-type"]?.split(";", 1)[0]?.trim().toLowerCase();
      if (contentType !== "video/mp4") {
        dependencies.sendJson(response, 415, { message: "MP4 형식의 숏폼 파일만 업로드할 수 있습니다." });
        return true;
      }
      const body = await dependencies.readBytes(request, MAXIMUM_SHORT_FORM_UPLOAD_BYTES);
      if (!isMp4Video(body)) {
        dependencies.sendJson(response, 400, { message: "올바른 MP4 숏폼 파일이 아닙니다." });
        return true;
      }
      dependencies.sendJson(response, 201, { url: await saveGeneratedVideo(body) });
      return true;
    }

    if (request.method === "GET" && requestUrl.pathname === "/api/content-studio/config") {
      const user = await dependencies.getAuthenticatedUser();
      dependencies.sendJson(response, 200, publicContentStudioConfig(config, canUseServerAi(user)));
      return true;
    }

    /**
     * 맡아 둔 AI API 키. 셋 다 로그인한 본인 것만 다룬다 —
     * 사용자를 몸통이나 주소가 아니라 **세션에서만** 알아낸다. 몸통에서 받으면 남의 것을 지목할 수 있다.
     */
    if (requestUrl.pathname === "/api/content-studio/keys") {
      const user = await dependencies.getAuthenticatedUser();
      if (!user) {
        dependencies.sendJson(response, 401, { message: "로그인이 필요합니다." });
        return true;
      }
      if (!runtimeConfig.apiKeySecret) {
        dependencies.sendJson(response, 503, {
          message: "서버에 API 키 보관이 설정되지 않았습니다. PROMHUB_API_KEY_SECRET 을 지정해 주세요.",
        });
        return true;
      }

      if (request.method === "GET") {
        // 키 자체는 실리지 않는다. 어느 슬롯에 무엇이 들어 있는지와 끝 네 자리뿐이다.
        dependencies.sendJson(response, 200, {
          keys: await readApiKeySummaries(runtimeConfig.dataDirectory, user.id),
        });
        return true;
      }

      if (request.method === "PUT") {
        const body = await dependencies.readBody(request);
        const candidate = body && typeof body === "object" ? body as Record<string, unknown> : {};
        const slot = candidate.slot;
        const apiKey = isNonEmptyString(candidate.apiKey) ? candidate.apiKey.trim() : undefined;
        const provider = isNonEmptyString(candidate.provider) ? candidate.provider.trim() : undefined;
        if (!isApiKeySlot(slot) || !apiKey || !provider) {
          dependencies.sendJson(response, 400, { message: "저장할 자리와 제공자, API 키를 모두 보내 주세요." });
          return true;
        }
        const summary = await saveApiKey(
          runtimeConfig.dataDirectory,
          runtimeConfig.apiKeySecret,
          user.id,
          slot,
          provider,
          apiKey,
        );
        dependencies.sendJson(response, 200, { key: summary });
        return true;
      }

      if (request.method === "DELETE") {
        const slot = requestUrl.searchParams.get("slot");
        if (!isApiKeySlot(slot)) {
          dependencies.sendJson(response, 400, { message: "지울 자리를 알려 주세요." });
          return true;
        }
        await deleteApiKey(runtimeConfig.dataDirectory, user.id, slot);
        dependencies.sendJson(response, 200, { ok: true });
        return true;
      }
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/models") {
      const input = await dependencies.readBody(request);
      const candidate = input && typeof input === "object" ? input as Record<string, unknown> : {};
      const slot: ApiKeySlot = candidate.scope === "cardNews" ? "cardNews" : "copy";
      /**
       * 키를 몸통에 실어 보내면 그것으로 본다 — 아직 안 맡긴 키를 「모델 확인」으로 시험하는 자리다.
       * 안 실어 보내면 맡겨 둔 키로 본다. 맡긴 키는 돌려주지 않으므로 화면이 들고 있을 수 없고,
       * 그래서 목록을 다시 받으려면 이 길이 있어야 한다.
       */
      const apiKey = isNonEmptyString(candidate.apiKey)
        ? candidate.apiKey.trim()
        : await storedApiKey(slot, dependencies.getAuthenticatedUser);
      if (!apiKey) {
        dependencies.sendJson(response, 400, { message: "API 키를 입력해 주세요." });
        return true;
      }
      const result = slot === "cardNews" ? await lookupCardNewsModels(apiKey) : await lookupCopyModels(apiKey);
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
        tone: input.tone,
        goal: input.goal,
        provider,
        ...(input.region ? { region: input.region } : {}),
        ...(input.knownFacts ? { knownFacts: input.knownFacts } : {}),
        ...(input.sourcePhoto ? { sourcePhoto: input.sourcePhoto } : {}),
      };
      // 담은 장소의 공식 설명을 함께 넘긴다. 없으면 AI 가 그 지역 일반론을 사실인 양 쓴다.
      // 한꺼번에 가져오고, 못 가져와도 문구 만들기는 그대로 간다 — 설명은 있으면 좋은 것이지 필수가 아니다.
      brief.placeOverviews = await placeOverviews(brief);
      const providerConfig = provider === "openai" ? config.openai : provider === "anthropic" ? config.anthropic : config.gemini;
      // 맡겨 둔 키 > 서버 기본 키. (userApiKey 는 아직 키를 안 맡긴 예전 화면에서만 온다.)
      const apiKey = userApiKey
        || await storedApiKey("copy", dependencies.getAuthenticatedUser)
        || serverApiKeyFor(authenticatedUser, providerConfig.apiKey);
      if (!apiKey) {
        dependencies.sendJson(response, 403, {
          message: "이 계정은 서버 AI를 사용할 수 없습니다. 마이페이지에서 개인 API 키를 등록해 주세요.",
        });
        return true;
      }
      const model = isNonEmptyString(candidate.model) ? candidate.model.trim() : providerConfig.model;
      const generated = provider === "openai"
        ? await generateCopyWithOpenAi(brief, apiKey, model)
        : provider === "anthropic"
          ? await generateCopyWithAnthropic(brief, apiKey, model)
          : await generateCopyWithGemini(brief, apiKey, model);
      /**
       * ⚠️ **근거가 있었는지를 화면에도 알린다.** 지금까지는 「확인된 설명이 없다」를
       *    AI 에게만 말하고 담당자는 몰랐다. 지자체 계정으로 나가는 글이라,
       *    지어냈을 수 있다는 사실은 사람이 알아야 한다.
       * ⚠️ 모델이 준 값이 아니라 **서버가 아는 사실**이다 — 모델에게 물으면 또 지어낸다.
       */
      dependencies.sendJson(response, 200, { ...generated, grounding: copyGrounding(brief) });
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
      // 맡겨 둔 키 > 서버 기본 키. (userApiKey 는 아직 키를 안 맡긴 예전 화면에서만 온다.)
      const ownKey = userApiKey || await storedApiKey("cardNews", dependencies.getAuthenticatedUser);
      if (!ownKey && !canUseServerAi(authenticatedUser)) {
        dependencies.sendJson(response, 403, {
          message: "이 계정은 서버 AI를 사용할 수 없습니다. 마이페이지에서 개인 API 키를 등록해 주세요.",
        });
        return true;
      }
      // 그림 AI 에는 언제나 영어를 보낸다. 화면에서 한국어로 고쳤으면 여기서 옮긴다.
      const prompt = await translatePromptToEnglish(
        input.prompt,
        serverApiKeyFor(authenticatedUser, config.gemini.apiKey),
        config.gemini.model,
      );
      const generated = provider === "openai"
        ? await generateCardNewsImagesWithOpenAi(prompt, ownKey || serverApiKeyFor(authenticatedUser, config.openaiImage.apiKey), requestedModel || config.openaiImage.model, input.count)
        : provider === "gemini"
          ? await generateCardNewsImagesWithGemini(prompt, ownKey || serverApiKeyFor(authenticatedUser, config.geminiImage.apiKey), requestedModel || config.geminiImage.model, input.count)
          : await generateCardNewsImages(prompt, ownKey || serverApiKeyFor(authenticatedUser, config.pollinations.apiKey), requestedModel || config.pollinations.model, input.count, Boolean(ownKey));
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
      // 맡겨 둔 키 > 서버 기본 키. (userApiKey 는 아직 키를 안 맡긴 예전 화면에서만 온다.)
      const apiKey = userApiKey
        || await storedApiKey("shortForm", async () => user)
        || serverApiKeyFor(user, config.shotstack.apiKey);
      if (!apiKey) {
        dependencies.sendJson(response, 403, {
          message: "이 계정은 서버 AI를 사용할 수 없습니다. 마이페이지에서 개인 API 키를 등록해 주세요.",
        });
        return true;
      }
      // 사진을 함께 보냈으면 주소를 알려주는 대신 렌더 쪽에 직접 올린다.
      // 그래야 우리 서버가 밖에서 닿지 않는 곳에 있어도 렌더가 사진을 받아볼 수 있다.
      // 한 장만 보내던 옛 모양(image)도 여기서 한 장짜리 목록으로 받아 같은 길을 타게 한다.
      const sent = Array.isArray(candidate.images) ? candidate.images
        : candidate.image !== undefined ? [candidate.image]
          : [];
      if (sent.length > MAX_IMAGES) {
        dependencies.sendJson(response, 400, { message: `영상에는 사진을 ${MAX_IMAGES}장까지 넣을 수 있습니다.` });
        return true;
      }
      const images = sent.map((value) => readJpegDataUrl(value))
        .filter((value): value is Buffer => value !== undefined);
      if (images.length !== sent.length) {
        dependencies.sendJson(response, 400, { message: "영상에 넣을 JPEG 사진이 올바르지 않습니다." });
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
          ingestRenderImage(value, "image/jpeg", apiKey, config.shotstack.environment)
        )))
        : fallbackUrls.slice(0, MAX_IMAGES);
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
      // 우리 키로 렌더 서비스를 부르고 파일까지 받아 두는 경로다. 영상을 만든 사람만 들어온다.
      const user = await dependencies.getAuthenticatedUser();
      if (!user) {
        dependencies.sendJson(response, 401, { message: "로그인이 필요합니다." });
        return true;
      }
      const render = await getShortFormVideoStatus(
        statusMatch[1],
        serverApiKeyFor(user, config.shotstack.apiKey),
        config.shotstack.environment,
      );
      // 다 만들어졌으면 받아서 우리가 갖고 있는다 — 렌더 쪽 주소는 하루쯤 뒤 사라진다.
      // 실패해도 렌더 자체는 성공한 것이라, 받아 오지 못하면 원래 주소를 그대로 돌려준다.
      const stored = render.status === "done" && render.url
        ? await keepRenderedVideo(statusMatch[1], render.url)
        : undefined;
      dependencies.sendJson(response, 200, stored ? { ...render, url: stored } : render);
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
