import { ProviderError, providerErrorMessage } from "../provider-error.js";
import type { ContentBrief, GeneratedCopy } from "../types.js";
import { COPY_PROMPT_LINES, isGeneratedCopyPayload, sourcePhotoPromptLines } from "./copy-schema.js";

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
};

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
    ...sourcePhotoPromptLines(brief),
    `입력: ${JSON.stringify(brief)}`,
  ].join("\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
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
              shortFormScript: { type: "STRING" },
            },
            required: ["title", "content", "hashtags", "cardNewsPrompt", "shortFormScript"],
          },
        },
      }),
      signal: AbortSignal.timeout(60_000),
    },
  );

  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "Gemini"));
  }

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
    shortFormScript: generated.shortFormScript.trim(),
    provider: "gemini",
    model,
  };
}
