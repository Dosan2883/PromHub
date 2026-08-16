import { ProviderError, providerErrorMessage } from "../provider-error.js";
import type { CardNewsProvider, CopyProvider } from "../types.js";

export type DetectedModel = { id: string; label: string };
export type CopyModelLookupResult = { provider: CopyProvider; models: DetectedModel[] };
export type CardNewsModelLookupResult = { provider: CardNewsProvider; models: DetectedModel[] };

/**
 * Google AI Studio는 2026년 중반부터 auth key(AQ.…)를 발급한다.
 * 기존 standard key(AIza…)도 당분간 유효해 두 형식을 모두 받는다.
 */
function isGeminiApiKey(apiKey: string): boolean {
  return apiKey.startsWith("AIza") || apiKey.startsWith("AQ.");
}

function detectCopyProvider(apiKey: string): CopyProvider | undefined {
  if (apiKey.startsWith("sk-ant-")) return "anthropic";
  if (apiKey.startsWith("sk-")) return "openai";
  if (isGeminiApiKey(apiKey)) return "gemini";
  return undefined;
}

function detectCardNewsProvider(apiKey: string): CardNewsProvider {
  return apiKey.startsWith("sk-") ? "openai" : "pollinations";
}

async function listOpenAiModels(apiKey: string, filter: (id: string) => boolean): Promise<DetectedModel[]> {
  const response = await fetch("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new ProviderError(await providerErrorMessage(response, "OpenAI"));
  const payload = await response.json() as { data?: Array<{ id: string }> };
  return (payload.data ?? [])
    .map((model) => model.id)
    .filter(filter)
    .sort()
    .map((id) => ({ id, label: id }));
}

async function listAnthropicModels(apiKey: string): Promise<DetectedModel[]> {
  const response = await fetch("https://api.anthropic.com/v1/models", {
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new ProviderError(await providerErrorMessage(response, "Anthropic"));
  const payload = await response.json() as { data?: Array<{ id: string; display_name?: string }> };
  return (payload.data ?? []).map((model) => ({ id: model.id, label: model.display_name || model.id }));
}

async function listGeminiModels(apiKey: string): Promise<DetectedModel[]> {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
    headers: { "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new ProviderError(await providerErrorMessage(response, "Gemini"));
  const payload = await response.json() as {
    models?: Array<{ name: string; displayName?: string; supportedGenerationMethods?: string[] }>;
  };
  return (payload.models ?? [])
    .filter((model) => (model.supportedGenerationMethods ?? []).includes("generateContent"))
    .map((model) => {
      const id = model.name.replace(/^models\//, "");
      return { id, label: model.displayName || id };
    });
}

async function listPollinationsImageModels(): Promise<DetectedModel[]> {
  const response = await fetch("https://gen.pollinations.ai/v1/models", { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new ProviderError(await providerErrorMessage(response, "Pollinations.ai"));
  const payload = await response.json() as { data?: Array<{ id: string; output_modalities?: string[] }> };
  return (payload.data ?? [])
    .filter((model) => (model.output_modalities ?? []).includes("image"))
    .map((model) => ({ id: model.id, label: model.id }));
}

export async function lookupCopyModels(apiKey: string): Promise<CopyModelLookupResult> {
  const provider = detectCopyProvider(apiKey);
  if (!provider) {
    throw new ProviderError("인식할 수 없는 API 키 형식입니다. Gemini(AQ.… 또는 AIza…), OpenAI(sk-…), Anthropic(sk-ant-…) 키인지 확인해 주세요.", 400);
  }
  const models = provider === "openai"
    ? await listOpenAiModels(apiKey, (id) => id.startsWith("gpt-") && !/(audio|realtime|transcribe|tts|embedding|moderation|image|instruct)/.test(id))
    : provider === "anthropic"
      ? await listAnthropicModels(apiKey)
      : await listGeminiModels(apiKey);
  if (models.length === 0) throw new ProviderError("이 키로 사용할 수 있는 문구 생성 모델을 찾지 못했습니다.");
  return { provider, models };
}

export async function lookupCardNewsModels(apiKey: string): Promise<CardNewsModelLookupResult> {
  const provider = detectCardNewsProvider(apiKey);
  const models = provider === "openai"
    ? await listOpenAiModels(apiKey, (id) => id.startsWith("dall-e") || id.startsWith("gpt-image"))
    : await listPollinationsImageModels();
  if (models.length === 0) throw new ProviderError("이 키로 사용할 수 있는 이미지 생성 모델을 찾지 못했습니다.");
  return { provider, models };
}
