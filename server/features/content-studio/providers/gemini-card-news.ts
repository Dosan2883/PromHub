import { ProviderError, providerErrorMessage, withRetry } from "../provider-error.js";
import { saveGeneratedImage } from "../generated-media-store.js";
import { loadServerRuntimeConfig } from "../../deployment/runtime-config.js";

type GeminiImageResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
  }>;
};

const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

async function generateSingleCardNewsImage(
  prompt: string,
  apiKey: string,
  model: string,
): Promise<{ url: string; sourceUrl: string; provider: "gemini"; model: string }> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [{
            text: `${prompt}. Editorial card news artwork, clean square composition, premium social media design, no text, no letters, 1:1 aspect ratio`,
          }],
        }],
        // 이미지 모델도 텍스트를 함께 돌려주므로 두 형식을 모두 받는다.
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
      signal: AbortSignal.timeout(120_000),
    },
  );

  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "Gemini"));
  }

  const payload = await response.json() as GeminiImageResponse;
  const image = payload.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!image?.data) throw new ProviderError("Gemini가 이미지 데이터를 반환하지 않았습니다.");

  const mediaType = image.mimeType && supportedImageTypes.has(image.mimeType) ? image.mimeType : "image/png";
  const imageBytes = Buffer.from(image.data, "base64");
  const url = await saveGeneratedImage(imageBytes, mediaType);
  const sourceUrl = `${loadServerRuntimeConfig().allowedOrigin.replace(/\/$/, "")}${url}`;
  return { url, sourceUrl, provider: "gemini", model };
}

export async function generateCardNewsImagesWithGemini(
  prompt: string,
  apiKey: string | undefined,
  model: string,
  count: number,
): Promise<Array<{ url: string; sourceUrl: string; provider: "gemini"; model: string }>> {
  if (!apiKey) {
    throw new ProviderError("GEMINI_API_KEY가 설정되지 않았습니다.", 503);
  }
  return Promise.all(Array.from({ length: count }, () => withRetry(() => generateSingleCardNewsImage(prompt, apiKey, model))));
}
