import type { ContentBrief, GeneratedCopy, GeneratedImage, RenderStatus, StudioConfig } from "./types";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Accept": "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  const payload = await response.json() as T & { message?: string };
  if (!response.ok) {
    throw new Error(payload.message || `요청을 처리하지 못했습니다. (${response.status})`);
  }
  return payload;
}

export function fetchStudioConfig(): Promise<StudioConfig> {
  return requestJson<StudioConfig>("/api/content-studio/config");
}

export function generateCopy(brief: ContentBrief): Promise<GeneratedCopy> {
  return requestJson<GeneratedCopy>("/api/content-studio/copy", {
    method: "POST",
    body: JSON.stringify(brief),
  });
}

export function generateImage(prompt: string): Promise<GeneratedImage> {
  return requestJson<GeneratedImage>("/api/content-studio/card-news", {
    method: "POST",
    body: JSON.stringify({ prompt }),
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
    provider: "gemini";
    model: string;
    topic: string;
    cardNewsPrompt: string;
    shortFormScript: string;
    hashtags: string[];
  };
  media: {
    cardNewsImageUrl?: string;
    shortFormVideoUrl?: string;
    shotstackRenderId?: string;
  };
}): Promise<{ id: string }> {
  return requestJson<{ id: string }>("/api/posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
