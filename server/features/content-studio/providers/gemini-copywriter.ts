import { ProviderError, providerErrorMessage } from "../provider-error.js";
import type { ContentBrief, GeneratedCopy } from "../types.js";
import { COPY_AVOID_LINES, COPY_PROMPT_LINES, briefPromptLines, placeOverviewPromptLines, isGeneratedCopyPayload, shortFormPromptLine, sourcePhotoPromptLines } from "./copy-schema.js";

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
};

const MAX_REQUEST_ATTEMPTS = 3;
const MAX_INLINE_RETRY_DELAY_MS = 10_000;
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

function retryDelayFromHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

function retryDelayFromMessage(message: string): number | undefined {
  const match = message.match(/retry in\s+([\d.]+)s/i);
  if (!match) return undefined;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1_000 : undefined;
}

function retryDelay(response: Response, message: string, attempt: number): number {
  const requestedDelay = retryDelayFromHeader(response.headers.get("retry-after"))
    ?? retryDelayFromMessage(message);
  if (requestedDelay !== undefined) return requestedDelay;
  return (2 ** (attempt - 1)) * 1_000 + Math.floor(Math.random() * 250);
}

function geminiErrorMessage(status: number, message: string, delayMs: number, attemptsUsed: number): string {
  if (status === 429) {
    const retryGuide = delayMs > 0
      ? ` 약 ${Math.max(1, Math.ceil(delayMs / 1_000))}초 후 다시 시도해 주세요.`
      : " 잠시 후 다시 시도해 주세요.";
    return `Gemini API 사용량 한도를 초과했습니다.${retryGuide} Google AI Studio에서 사용량과 결제 상태를 확인할 수 있습니다.`;
  }
  if (status === 503) {
    const retryResult = attemptsUsed > 1 ? " 자동 재시도 후에도 응답하지 않았습니다." : "";
    const retryGuide = delayMs > MAX_INLINE_RETRY_DELAY_MS
      ? ` 약 ${Math.ceil(delayMs / 1_000)}초 후 다시 시도해 주세요.`
      : " 잠시 후 다시 시도해 주세요.";
    return `Gemini 서비스가 일시적으로 혼잡합니다.${retryResult}${retryGuide}`;
  }
  return message;
}

async function requestGemini(url: string, apiKey: string, body: string): Promise<Response> {
  for (let attempt = 1; attempt <= MAX_REQUEST_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      if (attempt < MAX_REQUEST_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, (2 ** (attempt - 1)) * 1_000));
        continue;
      }
      const detail = error instanceof Error ? ` ${error.message}` : "";
      throw new ProviderError(`Gemini API에 연결하지 못했습니다.${detail}`, 502);
    }

    if (response.ok) return response;

    const message = await providerErrorMessage(response, "Gemini");
    const delayMs = retryDelay(response, message, attempt);
    const canRetry = RETRYABLE_STATUS_CODES.has(response.status)
      && delayMs <= MAX_INLINE_RETRY_DELAY_MS
      && attempt < MAX_REQUEST_ATTEMPTS;
    if (canRetry) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      continue;
    }

    throw new ProviderError(geminiErrorMessage(response.status, message, delayMs, attempt), response.status);
  }

  throw new ProviderError("Gemini 요청을 완료하지 못했습니다.", 502);
}

export async function generateCopyWithGemini(
  brief: ContentBrief,
  apiKey: string | undefined,
  model: string,
): Promise<GeneratedCopy> {
  if (!apiKey) {
    throw new ProviderError("GEMINI_API_KEY가 설정되지 않았습니다.", 503);
  }

  const prompt = [
    ...COPY_PROMPT_LINES,
    ...COPY_AVOID_LINES,
    ...briefPromptLines(brief),
    shortFormPromptLine(brief),
    ...sourcePhotoPromptLines(brief),
    ...placeOverviewPromptLines(brief),
    `입력: ${JSON.stringify(brief)}`,
  ].join("\n");

  const response = await requestGemini(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    apiKey,
    JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            content: { type: "STRING" },
            hashtags: { type: "ARRAY", items: { type: "STRING" } },
            cardNewsPrompt: { type: "STRING" },
            cardNewsPromptKo: { type: "STRING" },
            shortFormScript: { type: "STRING" },
          },
          required: ["title", "content", "hashtags", "cardNewsPrompt", "cardNewsPromptKo", "shortFormScript"],
        },
      },
    }),
  );

  const payload = await response.json() as GeminiResponse;
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("");
  if (!text) throw new ProviderError("Gemini가 글을 반환하지 않았습니다.");

  let generated: unknown;
  try {
    generated = JSON.parse(text);
  } catch {
    throw new ProviderError("Gemini 응답을 글 데이터로 해석할 수 없습니다.");
  }

  if (!isGeneratedCopyPayload(generated)) {
    throw new ProviderError("Gemini 응답에 필요한 글 항목이 없습니다.");
  }

  return {
    title: generated.title.trim(),
    content: generated.content.trim(),
    hashtags: generated.hashtags.map((tag) => tag.trim()).filter(Boolean),
    cardNewsPrompt: generated.cardNewsPrompt.trim(),
    cardNewsPromptKo: generated.cardNewsPromptKo.trim(),
    shortFormScript: generated.shortFormScript.trim(),
    provider: "gemini",
    model,
  };
}
