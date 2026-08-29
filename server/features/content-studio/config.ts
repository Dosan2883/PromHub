export type ContentStudioConfig = {
  gemini: {
    apiKey?: string;
    model: string;
  };
  openai: {
    apiKey?: string;
    model: string;
  };
  anthropic: {
    apiKey?: string;
    model: string;
  };
  pollinations: {
    apiKey?: string;
    model: string;
  };
  openaiImage: {
    apiKey?: string;
    model: string;
  };
  geminiImage: {
    apiKey?: string;
    model: string;
  };
  shotstack: {
    apiKey?: string;
    environment: "stage" | "v1";
    /**
     * 렌더 출력 규격. 브라우저가 이 규격으로 사진을 미리 잘라 보내야
     * 렌더가 다시 자르면서 출처 표기까지 깎아내지 않는다.
     * 두 곳에 따로 적어 두면 소리 없이 어긋나므로 여기 한 곳에서만 정한다.
     */
    output: { width: number; height: number };
  };
};

export async function loadContentStudioConfig(): Promise<ContentStudioConfig> {
  return {
    gemini: {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash",
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL?.trim() || "gpt-5",
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5",
    },
    pollinations: {
      apiKey: process.env.POLLINATIONS_API_KEY,
      model: process.env.POLLINATIONS_IMAGE_MODEL?.trim() || "flux",
    },
    openaiImage: {
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-1",
    },
    geminiImage: {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3-flash-image-preview",
    },
    shotstack: {
      apiKey: process.env.SHOTSTACK_API_KEY,
      environment: process.env.SHOTSTACK_ENVIRONMENT === "v1" ? "v1" : "stage",
      output: { width: 1080, height: 1920 },
    },
  };
}

export function publicContentStudioConfig(config: ContentStudioConfig): object {
  return {
    copywriting: [
      { id: "gemini", provider: "Gemini", model: config.gemini.model, ready: Boolean(config.gemini.apiKey) },
      { id: "openai", provider: "OpenAI", model: config.openai.model, ready: Boolean(config.openai.apiKey) },
      { id: "anthropic", provider: "Anthropic", model: config.anthropic.model, ready: Boolean(config.anthropic.apiKey) },
    ],
    cardNews: [
      // 무료 창구(image.pollinations.ai)를 쓰므로 키가 없어도 언제나 쓸 수 있다.
      { id: "pollinations", provider: "Pollinations.ai", model: config.pollinations.model, ready: true },
      { id: "openai", provider: "OpenAI", model: config.openaiImage.model, ready: Boolean(config.openaiImage.apiKey) },
      { id: "gemini", provider: "Gemini", model: config.geminiImage.model, ready: Boolean(config.geminiImage.apiKey) },
    ],
    shortForm: {
      provider: "Shotstack",
      environment: config.shotstack.environment,
      ready: Boolean(config.shotstack.apiKey),
      size: config.shotstack.output,
    },
  };
}
