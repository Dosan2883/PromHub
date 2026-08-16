import { ProviderError, providerErrorMessage, withRetry } from "../provider-error.js";
import { saveGeneratedImage } from "../generated-media-store.js";
import { loadServerRuntimeConfig } from "../../deployment/runtime-config.js";

type OpenAiImageResponse = {
  data?: Array<{ b64_json?: string }>;
};

async function generateSingleCardNewsImage(
  prompt: string,
  apiKey: string | undefined,
  model: string,
): Promise<{ url: string; sourceUrl: string; provider: "openai"; model: string }> {
  if (!apiKey) {
    throw new ProviderError("OPENAI_API_KEY가 설정되지 않았습니다.", 503);
  }

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      prompt: `${prompt}. Editorial card news artwork, clean square composition, premium social media design, no text, no letters, 1:1 aspect ratio`,
      n: 1,
      size: "1024x1024",
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "OpenAI"));
  }

  const payload = await response.json() as OpenAiImageResponse;
  const b64Json = payload.data?.[0]?.b64_json;
  if (!b64Json) throw new ProviderError("OpenAI가 이미지 데이터를 반환하지 않았습니다.");

  const imageBytes = Buffer.from(b64Json, "base64");
  const url = await saveGeneratedImage(imageBytes, "image/png");
  const sourceUrl = `${loadServerRuntimeConfig().allowedOrigin.replace(/\/$/, "")}${url}`;
  return { url, sourceUrl, provider: "openai", model };
}

export async function generateCardNewsImagesWithOpenAi(
  prompt: string,
  apiKey: string | undefined,
  model: string,
  count: number,
): Promise<Array<{ url: string; sourceUrl: string; provider: "openai"; model: string }>> {
  if (!apiKey) {
    throw new ProviderError("OPENAI_API_KEY가 설정되지 않았습니다.", 503);
  }
  return Promise.all(Array.from({ length: count }, () => withRetry(() => generateSingleCardNewsImage(prompt, apiKey, model))));
}
