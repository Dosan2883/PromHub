import type {
  CardNewsProvider,
  ContentBrief,
  GeneratedCopy,
  GeneratedImage,
  ModelLookupResult,
  PostImageSource,
  ProviderStatus,
  RenderStatus,
  StudioConfig,
} from "./types";
import { readJsonResponse } from "../api-client/json-response";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      "Accept": "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  return readJsonResponse<T>(response, "요청을 처리하지 못했습니다.");
}

type LegacyProviderStatus = { provider: string; model: string; ready: boolean };

/** 배열 대신 단일 객체로 응답하던 구버전 API 서버와 붙어도 깨지지 않도록, 항상 배열 형태로 맞춘다. */
function normalizeProviderList(
  value: ProviderStatus[] | LegacyProviderStatus | undefined,
  fallbackId: string,
): ProviderStatus[] {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  return [{ id: fallbackId, provider: value.provider, model: value.model, ready: value.ready }];
}

export async function fetchStudioConfig(): Promise<StudioConfig> {
  const raw = await requestJson<{
    copywriting: ProviderStatus[] | LegacyProviderStatus;
    cardNews: ProviderStatus[] | LegacyProviderStatus;
    shortForm: StudioConfig["shortForm"];
  }>("/api/content-studio/config");
  return {
    copywriting: normalizeProviderList(raw.copywriting, "gemini"),
    cardNews: normalizeProviderList(raw.cardNews, "pollinations"),
    shortForm: raw.shortForm,
  };
}

export function lookupModels(scope: "copy" | "cardNews", apiKey: string): Promise<ModelLookupResult> {
  return requestJson<ModelLookupResult>("/api/content-studio/models", {
    method: "POST",
    body: JSON.stringify({ scope, apiKey }),
  });
}

/**
 * 출처를 새긴 사본을 서버에 두고, 게시물이 원본 대신 그 주소를 가리키게 한다.
 * sourceUrl은 Shotstack처럼 밖에서 받아가는 쪽을 위한 절대 주소다.
 */
export function storeAttributedImage(image: string): Promise<{ url: string; sourceUrl: string }> {
  return requestJson<{ url: string; sourceUrl: string }>("/api/content-studio/attributed-image", {
    method: "POST",
    body: JSON.stringify({ image }),
  });
}

export function generateCopy(brief: ContentBrief, apiKey?: string, model?: string): Promise<GeneratedCopy> {
  return requestJson<GeneratedCopy>("/api/content-studio/copy", {
    method: "POST",
    body: JSON.stringify({ ...brief, ...(apiKey ? { apiKey } : {}), ...(model ? { model } : {}) }),
  });
}

export function generateImages(
  prompt: string,
  count: number,
  provider: CardNewsProvider,
  apiKey?: string,
  model?: string,
): Promise<GeneratedImage[]> {
  return requestJson<GeneratedImage[]>("/api/content-studio/card-news", {
    method: "POST",
    body: JSON.stringify({ prompt, count, provider, ...(apiKey ? { apiKey } : {}), ...(model ? { model } : {}) }),
  });
}

export function queueVideo(
  input: { title: string; script: string; imageUrl: string },
  apiKey?: string,
): Promise<RenderStatus> {
  return requestJson<RenderStatus>("/api/content-studio/short-form", {
    method: "POST",
    body: JSON.stringify(apiKey ? { ...input, apiKey } : input),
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

export function publishGeneratedPost(postId: string, channels: string[]): Promise<{ publishedAt: string }> {
  return requestJson<{ publishedAt: string }>(`/api/posts/${encodeURIComponent(postId)}/deployment`, {
    method: "PATCH",
    body: JSON.stringify({ channels }),
  });
}
