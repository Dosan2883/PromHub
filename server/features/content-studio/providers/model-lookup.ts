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
  if (isGeminiApiKey(apiKey)) return "gemini";
  if (apiKey.startsWith("sk-ant-")) {
    throw new ProviderError("Anthropic 키로는 이미지를 만들 수 없습니다. Gemini·OpenAI·Pollinations 키를 넣어 주세요.", 400);
  }
  if (apiKey.startsWith("sk-")) return "openai";
  return "pollinations";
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

/**
 * 문구를 쓰지 못하는 OpenAI 모델. 채팅 계열(gpt-…)과 추론 계열(o1·o3…)만 남기고
 * 음성·이미지·임베딩처럼 용도가 다른 것들은 이름으로 걸러낸다.
 */
const nonCopyOpenAiModel = /(audio|realtime|transcribe|tts|embedding|moderation|image|instruct|search|codex|dall-e|whisper|sora)/i;

function isCopyOpenAiModel(id: string): boolean {
  const isChatOrReasoning = id.startsWith("gpt-") || /^o\d/.test(id);
  return isChatOrReasoning && !nonCopyOpenAiModel.test(id);
}

/** 문구를 쓰지 못하거나 스튜디오에서 고를 이유가 없는 Anthropic 모델. */
const nonCopyAnthropicModel = /(embedding|voice|audio)/i;

async function listAnthropicModels(apiKey: string): Promise<DetectedModel[]> {
  const response = await fetch("https://api.anthropic.com/v1/models", {
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new ProviderError(await providerErrorMessage(response, "Anthropic"));
  const payload = await response.json() as { data?: Array<{ id: string; display_name?: string }> };
  return (payload.data ?? [])
    .filter((model) => !nonCopyAnthropicModel.test(model.id))
    .map((model) => ({ id: model.id, label: model.display_name || model.id }));
}

/**
 * generateContent를 지원해도 이미지·음성·임베딩 전용이라 문구를 쓰지 못하는 모델이 섞여 온다.
 * 목록이 길어지면 고르기 어려워, 이름에서 용도가 드러나는 것들은 제외한다.
 */
const nonCopyGeminiModel = new RegExp([
  // 다른 형식을 만드는 모델
  "image", "imagen", "tts", "audio", "live", "veo", "lyria", "nano-banana",
  // 문구가 아닌 다른 일을 하는 모델
  "embedding", "aqa", "robotics", "computer-use", "deep-research", "customtools",
  // 별도 제품군
  "gemma", "learnlm", "antigravity",
].join("|"), "i");

/**
 * 카드뉴스에 쓸 수 있는 Gemini 이미지 모델.
 * imagen·lyria처럼 generateContent가 아닌 별도 엔드포인트를 쓰는 것들은 제외한다.
 */
const geminiImageModel = /(image|nano-banana)/i;
const nonGenerateContentImageModel = /(imagen|lyria|veo)/i;

async function listGeminiCatalog(apiKey: string): Promise<DetectedModel[]> {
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

/**
 * Gemini는 서로 다른 모델에 같은 displayName을 붙이기도 한다("Nano Banana Pro"가 셋).
 * 그대로 두면 목록에서 어느 것을 고르는지 알 수 없어, 겹칠 때만 모델 id를 덧붙인다.
 */
function withDistinctLabels(models: DetectedModel[]): DetectedModel[] {
  const labelCounts = new Map<string, number>();
  for (const model of models) labelCounts.set(model.label, (labelCounts.get(model.label) ?? 0) + 1);
  return models.map((model) => (
    (labelCounts.get(model.label) ?? 0) > 1 ? { ...model, label: `${model.label} (${model.id})` } : model
  ));
}

async function listGeminiModels(apiKey: string): Promise<DetectedModel[]> {
  const catalog = await listGeminiCatalog(apiKey);
  return withDistinctLabels(catalog.filter((model) => !nonCopyGeminiModel.test(model.id)));
}

async function listGeminiImageModels(apiKey: string): Promise<DetectedModel[]> {
  const catalog = await listGeminiCatalog(apiKey);
  return withDistinctLabels(
    catalog.filter((model) => geminiImageModel.test(model.id) && !nonGenerateContentImageModel.test(model.id)),
  );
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
    ? await listOpenAiModels(apiKey, isCopyOpenAiModel)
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
    : provider === "gemini"
      ? await listGeminiImageModels(apiKey)
      : await listPollinationsImageModels();
  if (models.length === 0) throw new ProviderError("이 키로 사용할 수 있는 이미지 생성 모델을 찾지 못했습니다.");
  return { provider, models };
}
