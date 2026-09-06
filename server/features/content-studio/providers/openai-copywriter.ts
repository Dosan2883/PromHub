import { ProviderError, providerFailure } from "../provider-error.js";
import type { ContentBrief, GeneratedCopy } from "../types.js";
import { COPY_AVOID_LINES, COPY_PROMPT_LINES, briefPromptLines, placeOverviewPromptLines, isGeneratedCopyPayload, shortFormPromptLine, sourcePhotoPromptLines } from "./copy-schema.js";

type OpenAiResponse = {
  choices?: Array<{ message?: { content?: string } }>;
};

export async function generateCopyWithOpenAi(
  brief: ContentBrief,
  apiKey: string | undefined,
  model: string,
): Promise<GeneratedCopy> {
  if (!apiKey) {
    throw new ProviderError("OPENAI_API_KEY가 설정되지 않았습니다.", 503);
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

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw await providerFailure(response, "OpenAI");
  }

  const payload = await response.json() as OpenAiResponse;
  const text = payload.choices?.[0]?.message?.content;
  if (!text) throw new ProviderError("OpenAI가 글을 반환하지 않았습니다.");

  let generated: unknown;
  try {
    generated = JSON.parse(text);
  } catch {
    throw new ProviderError("OpenAI 응답을 글 데이터로 해석할 수 없습니다.");
  }

  if (!isGeneratedCopyPayload(generated)) {
    throw new ProviderError("OpenAI 응답에 필요한 글 항목이 없습니다.");
  }

  return {
    title: generated.title.trim(),
    content: generated.content.trim(),
    hashtags: generated.hashtags.map((tag) => tag.trim()).filter(Boolean),
    cardNewsPrompt: generated.cardNewsPrompt.trim(),
    cardNewsPromptKo: generated.cardNewsPromptKo.trim(),
    shortFormScript: generated.shortFormScript.trim(),
    provider: "openai",
    model,
  };
}
