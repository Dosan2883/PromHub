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

/**
 * Pollinations 키는 sk_(비밀) 또는 pk_(공개) 로 시작한다.
 * OpenAI 의 sk- 와 구분자가 하이픈/밑줄로 갈리므로, 밑줄 쪽을 먼저 본다.
 */
function isPollinationsApiKey(apiKey: string): boolean {
  return apiKey.startsWith("sk_") || apiKey.startsWith("pk_");
}

function detectCopyProvider(apiKey: string): CopyProvider | undefined {
  if (apiKey.startsWith("sk-ant-")) return "anthropic";
  if (apiKey.startsWith("sk-")) return "openai";
  if (isGeminiApiKey(apiKey)) return "gemini";
  return undefined;
}

/**
 * 모르는 키를 Pollinations 로 떨어뜨리면 안 된다.
 * Pollinations 는 아무 키나 받아 주므로 「확인됨」이 뜨는데, 그러는 동안
 * 남의 서비스 키가 엉뚱한 사업자에게 그대로 전송된다.
 * 알아본 것만 받고 나머지는 돌려보낸다 — 문구 쪽(detectCopyProvider)과 같은 규칙이다.
 */
function detectCardNewsProvider(apiKey: string): CardNewsProvider {
  if (isGeminiApiKey(apiKey)) return "gemini";
  if (isPollinationsApiKey(apiKey)) return "pollinations";
  if (apiKey.startsWith("sk-ant-")) {
    throw new ProviderError("Anthropic 키로는 이미지를 만들 수 없습니다. Gemini·OpenAI·Pollinations 키를 넣어 주세요.", 400);
  }
  if (apiKey.startsWith("sk-")) return "openai";
  throw new ProviderError(
    "인식할 수 없는 API 키 형식입니다. "
    + "Gemini(AQ.… 또는 AIza…), OpenAI(sk-…), Pollinations(sk_… 또는 pk_…) 키인지 확인해 주세요.",
    400,
  );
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
 * 겹칠 때만 뒤에 구분을 붙이되, id 전체는 좁은 화면에서 잘리므로
 * 같은 이름끼리 공통된 앞부분을 뺀 나머지만 남긴다.
 */
const MAX_LABEL_SUFFIX = 18;

function withDistinctLabels(models: DetectedModel[]): DetectedModel[] {
  const byLabel = new Map<string, DetectedModel[]>();
  for (const model of models) {
    const group = byLabel.get(model.label);
    if (group) group.push(model);
    else byLabel.set(model.label, [model]);
  }

  return models.map((model) => {
    const group = byLabel.get(model.label);
    if (!group || group.length < 2) return model;
    const ids = group.map((item) => item.id);
    const trimmed = model.id.slice(commonPrefixLength(ids)) || model.id;
    // 공통 앞부분이 없으면 그대로 길어지므로, 좁은 화면에 맞게 뒤쪽만 남긴다.
    const suffix = trimmed.length > MAX_LABEL_SUFFIX ? `…${trimmed.slice(-MAX_LABEL_SUFFIX)}` : trimmed;
    return { ...model, label: `${model.label} · ${suffix}` };
  });
}

/** 여러 모델 id가 공유하는 앞부분 길이. 경계가 어중간하지 않도록 구분자에서 끊는다. */
function commonPrefixLength(ids: string[]): number {
  const [first, ...rest] = ids;
  let length = first.length;
  for (const id of rest) {
    let index = 0;
    while (index < length && index < id.length && first[index] === id[index]) index += 1;
    length = index;
  }
  const boundary = first.slice(0, length).lastIndexOf("-");
  return boundary > 0 ? boundary + 1 : 0;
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

/**
 * 이 목록은 키를 넣었을 때만 부른다 — 키가 없으면 무료 창구의 flux 하나로 고정이라 고를 것이 없다.
 * 그래서 여기 있는 모델은 전부 pollen을 소모한다. 잔액이 없으면 생성 단계에서 걸러진다.
 */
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
