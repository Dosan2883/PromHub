import { ProviderError, providerFailure } from "../provider-error.js";
import type { ContentBrief, GeneratedCopy } from "../types.js";
import { COPY_AVOID_LINES, COPY_PROMPT_LINES, briefPromptLines, placeOverviewPromptLines, isGeneratedCopyPayload, shortFormPromptLine, sourcePhotoPromptLines } from "./copy-schema.js";

type AnthropicResponse = {
  content?: Array<{ type?: string; text?: string }>;
};

export async function generateCopyWithAnthropic(
  brief: ContentBrief,
  apiKey: string | undefined,
  model: string,
): Promise<GeneratedCopy> {
  if (!apiKey) {
    throw new ProviderError("ANTHROPIC_API_KEY가 설정되지 않았습니다.", 503);
  }

  const prompt = [
    ...COPY_PROMPT_LINES,
    ...COPY_AVOID_LINES,
    ...briefPromptLines(brief),
    shortFormPromptLine(brief),
    ...sourcePhotoPromptLines(brief),
    ...placeOverviewPromptLines(brief),
    "다른 설명 없이 다음 키를 가진 JSON 객체만 반환하세요: title, content, hashtags(문자열 배열), cardNewsPrompt, cardNewsPromptKo, shortFormScript.",
    `입력: ${JSON.stringify(brief)}`,
  ].join("\n");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2_048,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw await providerFailure(response, "Anthropic");
  }

  const payload = await response.json() as AnthropicResponse;
  const text = payload.content?.filter((block) => block.type === "text").map((block) => block.text ?? "").join("");
  if (!text) throw new ProviderError("Claude가 글을 반환하지 않았습니다.");

  let generated: unknown;
  try {
    generated = JSON.parse(text);
  } catch {
    throw new ProviderError("Claude 응답을 글 데이터로 해석할 수 없습니다.");
  }

  if (!isGeneratedCopyPayload(generated)) {
    throw new ProviderError("Claude 응답에 필요한 글 항목이 없습니다.");
  }

  return {
    title: generated.title.trim(),
    content: generated.content.trim(),
    hashtags: generated.hashtags.map((tag) => tag.trim()).filter(Boolean),
    cardNewsPrompt: generated.cardNewsPrompt.trim(),
    cardNewsPromptKo: generated.cardNewsPromptKo.trim(),
    shortFormScript: generated.shortFormScript.trim(),
    provider: "anthropic",
    model,
  };
}
