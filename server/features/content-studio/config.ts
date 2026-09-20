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
  };
}

export function publicContentStudioConfig(config: ContentStudioConfig, allowServerAi: boolean): object {
  return {
    copywriting: [
      { id: "gemini", provider: "Gemini", model: config.gemini.model, ready: allowServerAi && Boolean(config.gemini.apiKey) },
      { id: "openai", provider: "OpenAI", model: config.openai.model, ready: allowServerAi && Boolean(config.openai.apiKey) },
      { id: "anthropic", provider: "Anthropic", model: config.anthropic.model, ready: allowServerAi && Boolean(config.anthropic.apiKey) },
    ],
    cardNews: [
      // 무료 창구도 서버가 대신 제공하는 AI이므로 명시적인 서버 AI 권한이 있어야 보인다.
      { id: "pollinations", provider: "Pollinations.ai", model: config.pollinations.model, ready: allowServerAi },
      { id: "openai", provider: "OpenAI", model: config.openaiImage.model, ready: allowServerAi && Boolean(config.openaiImage.apiKey) },
      { id: "gemini", provider: "Gemini", model: config.geminiImage.model, ready: allowServerAi && Boolean(config.geminiImage.apiKey) },
    ],
  };
}
