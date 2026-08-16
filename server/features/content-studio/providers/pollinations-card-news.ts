import { ProviderError, providerErrorMessage, withRetry } from "../provider-error.js";
import { saveGeneratedImage } from "../generated-media-store.js";

type PollinationsResponse = {
  data?: Array<{
    b64_json?: string;
    media_type?: string;
  }>;
};

type PollinationsUploadResponse = {
  url?: string;
};

const supportedImageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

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
    throw new ProviderError(await providerErrorMessage(response, "Pollinations.ai 미디어 업로드"));
  }

  const payload = await response.json() as PollinationsUploadResponse;
  if (!payload.url || !payload.url.startsWith("https://")) {
    throw new ProviderError("Pollinations.ai가 공개 이미지 URL을 반환하지 않았습니다.");
  }
  return payload.url;
}

async function generateSingleCardNewsImage(
  prompt: string,
  apiKey: string | undefined,
  model: string,
): Promise<{ url: string; sourceUrl: string; provider: "pollinations"; model: string }> {
  if (!apiKey) {
    throw new ProviderError("POLLINATIONS_API_KEY가 설정되지 않았습니다.", 503);
  }

  const response = await fetch("https://gen.pollinations.ai/v1/images/generations", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: `${prompt}. Editorial card news artwork, clean square composition, premium social media design, no text, no letters, 1:1 aspect ratio`,
      model,
      n: 1,
      size: "2048x2048",
      quality: "high",
      response_format: "b64_json",
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "Pollinations.ai"));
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
): Promise<Array<{ url: string; sourceUrl: string; provider: "pollinations"; model: string }>> {
  if (!apiKey) {
    throw new ProviderError("POLLINATIONS_API_KEY가 설정되지 않았습니다.", 503);
  }
  return Promise.all(Array.from({ length: count }, () => withRetry(() => generateSingleCardNewsImage(prompt, apiKey, model))));
}
