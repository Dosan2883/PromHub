import { ProviderError, providerErrorMessage, providerFailure, rateLimitMessage, upstreamStatus, withRetry } from "../provider-error.js";
import { saveGeneratedImage } from "../generated-media-store.js";
import { loadServerRuntimeConfig } from "../../deployment/runtime-config.js";

/**
 * Pollinations에는 창구가 둘이고, 키가 있느냐로 갈라 쓴다.
 *
 * - 키 있음 → `gen.pollinations.ai/v1/images/generations`
 *   OpenAI 호환. 모델을 고를 수 있고 2048px까지 나오지만 pollen(선불 크레딧)을 쓴다.
 *   flux도 예외가 아니어서 잔액이 0이면 아무것도 만들 수 없다.
 * - 키 없음 → `image.pollinations.ai/prompt/…`
 *   인증이 없고 flux를 무제한 무료로 준다. 대신 flux 하나뿐이고 1024px이다.
 *
 * 지자체 담당자에게 결제 수단을 등록하라고 할 수는 없으니 키 없이도 되어야 하고,
 * 크레딧을 가진 사람은 더 좋은 모델을 쓸 수 있어야 한다. 그래서 둘 다 둔다.
 */
const PAID_ENDPOINT = "https://gen.pollinations.ai/v1/images/generations";
const FREE_ENDPOINT = "https://image.pollinations.ai/prompt";

/**
 * 무료 창구는 model 값을 받아도 실제로는 flux 하나로만 그린다.
 * (flux·turbo·zimage로 각각 요청해도 같은 이미지가 돌아오고, nanobanana·kontext는 유료 안내와 함께 거절된다.)
 * 그래서 무엇을 골랐든 실제로 그린 모델을 돌려준다.
 */
const FREE_MODEL = "flux";

const STYLE_SUFFIX = "Editorial card news artwork, clean square composition, premium social media design, no text, no letters, 1:1 aspect ratio";

type PollinationsResponse = {
  data?: Array<{
    b64_json?: string;
    media_type?: string;
  }>;
};

type PollinationsUploadResponse = {
  url?: string;
};

type GeneratedImage = { url: string; sourceUrl: string; provider: "pollinations"; model: string };

const supportedImageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

function ownOrigin(path: string): string {
  return `${loadServerRuntimeConfig().allowedOrigin.replace(/\/$/, "")}${path}`;
}

// ── 키 없음: 무료 창구 ────────────────────────────────────────────────

function buildFreeImageUrl(prompt: string, seed: number): string {
  const query = new URLSearchParams({
    model: FREE_MODEL,
    width: "1024",
    height: "1024",
    // 같은 문구로 여러 장을 만들 때 씨앗이 같으면 같은 그림이 돌아온다.
    seed: String(seed),
    nologo: "true",
  });
  return `${FREE_ENDPOINT}/${encodeURIComponent(prompt)}?${query.toString()}`;
}

async function generateFreeImage(prompt: string): Promise<GeneratedImage> {
  const seed = Math.floor(Math.random() * 1_000_000);
  const response = await fetch(buildFreeImageUrl(`${prompt}. ${STYLE_SUFFIX}`, seed), {
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    throw await providerFailure(response, "Pollinations.ai");
  }

  const mediaType = (response.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!supportedImageTypes.has(mediaType)) {
    throw new ProviderError(`Pollinations.ai가 이미지 대신 ${mediaType || "알 수 없는 형식"}을 반환했습니다.`);
  }

  const imageBytes = Buffer.from(await response.arrayBuffer());
  if (imageBytes.byteLength === 0) {
    throw new ProviderError("Pollinations.ai가 빈 이미지를 반환했습니다.");
  }

  const url = await saveGeneratedImage(imageBytes, mediaType);
  return { url, sourceUrl: ownOrigin(url), provider: "pollinations", model: FREE_MODEL };
}

// ── 키 있음: 유료 창구 ────────────────────────────────────────────────

async function uploadPublicImage(
  base64Image: string,
  mediaType: string,
  apiKey: string,
): Promise<string> {
  const extension = supportedImageTypes.get(mediaType);
  if (!extension) {
    throw new ProviderError(`Pollinations.ai가 지원하지 않는 이미지 형식(${mediaType})을 반환했습니다.`);
  }

  const imageBytes = Buffer.from(base64Image, "base64");
  if (imageBytes.byteLength === 0 || imageBytes.byteLength > 25 * 1024 * 1024) {
    throw new ProviderError("Pollinations.ai 이미지 데이터의 크기가 올바르지 않습니다.");
  }

  const form = new FormData();
  form.append("file", new Blob([imageBytes], { type: mediaType }), `card-news.${extension}`);

  const response = await fetch("https://media.pollinations.ai/upload", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw await providerFailure(response, "Pollinations.ai 미디어 업로드");
  }

  const payload = await response.json() as PollinationsUploadResponse;
  if (!payload.url || !payload.url.startsWith("https://")) {
    throw new ProviderError("Pollinations.ai가 공개 이미지 URL을 반환하지 않았습니다.");
  }
  return payload.url;
}

async function generatePaidImage(
  prompt: string,
  apiKey: string,
  model: string,
  keyFromUser: boolean,
): Promise<GeneratedImage> {
  const response = await fetch(PAID_ENDPOINT, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: `${prompt}. ${STYLE_SUFFIX}`,
      model,
      n: 1,
      size: "2048x2048",
      quality: "high",
      response_format: "b64_json",
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const message = await providerErrorMessage(response, "Pollinations.ai");
    // 잔액 부족은 키가 잘못된 것이 아니라 크레딧이 없는 것이다. 키를 붙들고 고치려 들지 않도록 길을 알려준다.
    // 서버에 키가 설정된 환경에서는 칸을 비워도 서버 키가 대신 쓰이므로, 그때는 다른 길을 안내한다.
    if (/insufficient balance/i.test(message)) {
      throw new ProviderError(
        `${message} — Pollinations 크레딧(pollen)이 부족합니다. `
        + (keyFromUser
          ? "API 키 칸을 비우면 flux 모델로 무료 생성할 수 있습니다."
          : "크레딧을 채우거나, 서버의 POLLINATIONS_API_KEY를 지우면 무료 창구로 동작합니다."),
        402,
      );
    }
    // 여기는 본문을 먼저 읽어 잔액 부족인지 보느라 providerFailure 를 못 쓴다.
    // 한도 안내만 같은 말로 맞춘다 — 창구가 달라도 담당자가 보는 말은 같아야 한다.
    if (response.status === 429) throw new ProviderError(rateLimitMessage("Pollinations.ai"), 429);
    throw new ProviderError(message, upstreamStatus(response.status));
  }

  const payload = await response.json() as PollinationsResponse;
  const image = payload.data?.[0];
  if (!image?.b64_json) throw new ProviderError("Pollinations.ai가 이미지 데이터를 반환하지 않았습니다.");
  const mediaType = image.media_type || "image/png";
  const imageBytes = Buffer.from(image.b64_json, "base64");
  const [url, sourceUrl] = await Promise.all([
    saveGeneratedImage(imageBytes, mediaType),
    uploadPublicImage(image.b64_json, mediaType, apiKey),
  ]);
  return { url, sourceUrl, provider: "pollinations", model };
}

export async function generateCardNewsImages(
  prompt: string,
  apiKey: string | undefined,
  model: string,
  count: number,
  keyFromUser = true,
): Promise<GeneratedImage[]> {
  if (apiKey) {
    return Promise.all(Array.from(
      { length: count },
      () => withRetry(() => generatePaidImage(prompt, apiKey, model, keyFromUser)),
    ));
  }

  // 무료 창구는 IP당 한 번에 한 건만 받는다("Queue full for IP … max: 1").
  // 여러 장을 한꺼번에 보내면 첫 장 말고는 전부 거절당하므로 순서대로 만든다.
  const images: GeneratedImage[] = [];
  for (let index = 0; index < count; index += 1) {
    images.push(await withRetry(() => generateFreeImage(prompt)));
  }
  return images;
}
