import type {
  ContentBrief,
  GeneratedCopy,
  GeneratedImage,
  ModelAccessState,
  PostImageSource,
  RenderStatus,
  StudioConfig,
} from "./types";
import { readJsonResponse } from "../api-client/json-response";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Accept": "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  return readJsonResponse<T>(response, "요청을 처리하지 못했습니다.");
}

export function fetchStudioConfig(): Promise<StudioConfig> {
  return requestJson<StudioConfig>("/api/content-studio/config");
}

export function fetchModelAccess(): Promise<ModelAccessState> {
  return requestJson<ModelAccessState>("/api/model-access");
}

export function updateGeminiModel(model: string): Promise<ModelAccessState> {
  return requestJson<ModelAccessState>("/api/model-access/gemini-model", {
    method: "PUT",
    body: JSON.stringify({ model }),
  });
}

export function logoutModelAccess(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>("/api/model-access/logout", { method: "POST" });
}

export function generateCopy(brief: ContentBrief, apiKey?: string): Promise<GeneratedCopy> {
  return requestJson<GeneratedCopy>("/api/content-studio/copy", {
    method: "POST",
    body: JSON.stringify(apiKey ? { ...brief, apiKey } : brief),
  });
}

export function generateImages(prompt: string, count: number): Promise<GeneratedImage[]> {
  return requestJson<GeneratedImage[]>("/api/content-studio/card-news", {
    method: "POST",
    body: JSON.stringify({ prompt, count }),
  });
}

export function queueVideo(input: { title: string; script: string; imageUrl: string }): Promise<RenderStatus> {
  return requestJson<RenderStatus>("/api/content-studio/short-form", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchVideoStatus(renderId: string): Promise<RenderStatus> {
  return requestJson<RenderStatus>(`/api/content-studio/short-form/${encodeURIComponent(renderId)}`);
}

export function saveGeneratedPost(input: {
  title: string;
  content: string;
  author: string;
  generation: {
    provider: "gemini" | "openai" | "anthropic";
    model: string;
    topic: string;
    cardNewsPrompt: string;
    shortFormScript: string;
    hashtags: string[];
    sourcePhoto?: ContentBrief["sourcePhoto"];
  };
  media: {
    cardNewsImageUrl?: string;
    cardNewsImageUrls?: string[];
    shortFormVideoUrl?: string;
    shotstackRenderId?: string;
    imageSource?: PostImageSource;
  };
}): Promise<{ id: string }> {
  return requestJson<{ id: string }>("/api/posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
