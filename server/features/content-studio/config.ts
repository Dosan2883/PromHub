export type ContentStudioConfig = {
  gemini: {
    apiKey?: string;
    model: string;
  };
  pollinations: {
    apiKey?: string;
    model: string;
  };
  shotstack: {
    apiKey?: string;
    environment: "stage" | "v1";
  };
};

import { getSelectedGeminiModel } from "../model-access/gemini-model-store.js";

export async function loadContentStudioConfig(): Promise<ContentStudioConfig> {
  return {
    gemini: {
      apiKey: process.env.GEMINI_API_KEY,
      model: await getSelectedGeminiModel(),
    },
    pollinations: {
      apiKey: process.env.POLLINATIONS_API_KEY,
      model: process.env.POLLINATIONS_IMAGE_MODEL?.trim() || "flux",
    },
    shotstack: {
      apiKey: process.env.SHOTSTACK_API_KEY,
      environment: process.env.SHOTSTACK_ENVIRONMENT === "v1" ? "v1" : "stage",
    },
  };
}

export function publicContentStudioConfig(config: ContentStudioConfig): object {
  return {
    copywriting: {
      provider: "Gemini",
      model: config.gemini.model,
      ready: Boolean(config.gemini.apiKey),
    },
    cardNews: {
      provider: "Pollinations.ai",
      model: config.pollinations.model,
      ready: Boolean(config.pollinations.apiKey),
    },
    shortForm: {
      provider: "Shotstack",
      environment: config.shotstack.environment,
      ready: Boolean(config.shotstack.apiKey),
    },
  };
}
