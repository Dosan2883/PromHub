/**
 * 그림 프롬프트를 영어로 옮긴다.
 *
 * 담당자는 한국어로 읽고 고치지만 그림 AI 는 영어를 더 잘 알아듣는다.
 * 고친 한국어를 그대로 보내면 그림이 흐려지고, 원래 영어를 보내면 고친 것이 무시된다.
 * 그래서 보내기 직전에 옮긴다.
 *
 * ⚠️ 옮기지 못해도 그림 만들기는 그대로 간다. 번역은 나으면 좋은 것이지 없으면 안 되는 것이 아니다.
 */

/** 한글이 없으면 이미 영어다. 부를 이유가 없다. */
function hasHangul(text: string): boolean {
  return /[\uac00-\ud7a3]/.test(text);
}

const TRANSLATE_LINES = [
  "다음 문장을 이미지 생성 AI 에 넣을 영어 프롬프트로 옮기세요.",
  "장면 묘사만 남기고 설명이나 인사말은 넣지 마세요.",
  "옮긴 영어 문장만 답하세요. 따옴표나 머리말을 붙이지 마세요.",
];

export async function translatePromptToEnglish(
  prompt: string,
  apiKey: string | undefined,
  model: string,
): Promise<string> {
  if (!apiKey || !hasHangul(prompt)) return prompt;
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: [...TRANSLATE_LINES, prompt].join("\n") }] }],
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!response.ok) return prompt;
    const payload = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }>;
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    const english = typeof text === "string" ? text.trim() : "";
    // 옮긴 결과에 한글이 남아 있으면 제대로 옮긴 것이 아니다. 그럴 바에는 원문을 보낸다.
    return english && !hasHangul(english) ? english : prompt;
  } catch {
    return prompt;
  }
}
