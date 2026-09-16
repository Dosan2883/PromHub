import type {
  CardNewsProvider,
  ContentBrief,
  GeneratedCopy,
  GeneratedImage,
  ModelLookupResult,
  PostImageSource,
  PublishResponse,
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

/** apiKey 를 안 넘기면 서버가 맡아 둔 그 계정의 키로 조회한다. */
export function lookupModels(scope: "copy" | "cardNews", apiKey?: string): Promise<ModelLookupResult> {
  return requestJson<ModelLookupResult>("/api/content-studio/models", {
    method: "POST",
    body: JSON.stringify({ scope, ...(apiKey ? { apiKey } : {}) }),
  });
}

/**
 * 계정마다 맡아 두는 AI API 키.
 *
 * ⚠️ 키 자체는 **받아 올 수 없다.** 서버가 돌려주지 않는다 — 어느 자리에 무엇이 들어 있는지와
 * 끝 네 자리만 온다. 그래서 화면은 「설정됨」만 보이고, 바꾸려면 새로 넣는다.
 */
/** 서버의 ApiKeySlot 과 같은 값이어야 한다(api-key-store.ts). 서로 import 하지 않고 각자 적는다. */
export type StoredApiKeySlot = "copy" | "cardNews" | "shortForm";

export type StoredApiKeySummary = {
  slot: StoredApiKeySlot;
  provider: string;
  hint: string;
  updatedAt: string;
};

export function fetchStoredApiKeys(): Promise<StoredApiKeySummary[]> {
  return requestJson<{ keys: StoredApiKeySummary[] }>("/api/content-studio/keys").then((payload) => payload.keys);
}

export function storeApiKeyOnServer(
  slot: StoredApiKeySlot,
  provider: string,
  apiKey: string,
): Promise<StoredApiKeySummary> {
  return requestJson<{ key: StoredApiKeySummary }>("/api/content-studio/keys", {
    method: "PUT",
    body: JSON.stringify({ slot, provider, apiKey }),
  }).then((payload) => payload.key);
}

export function deleteStoredApiKey(slot: StoredApiKeySlot): Promise<void> {
  return requestJson<{ ok: boolean }>(`/api/content-studio/keys?slot=${slot}`, { method: "DELETE" })
    .then(() => undefined);
}

/** 출처를 새긴 사본을 서버에 두고, 게시물이 원본 대신 그 주소를 가리키게 한다. */
export function storeAttributedImage(image: string): Promise<{ url: string }> {
  return requestJson<{ url: string }>("/api/content-studio/attributed-image", {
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

/** 완성된 MP4를 게시·임시저장에 계속 쓸 수 있는 서버 미디어 주소로 바꾼다. */
export async function uploadShortForm(file: File): Promise<{ url: string }> {
  const response = await fetch("/api/content-studio/short-form-upload", {
    method: "POST",
    credentials: "include",
    headers: { "Accept": "application/json", "Content-Type": "video/mp4" },
    body: file,
  });
  return readJsonResponse<{ url: string }>(response, "숏폼 파일을 업로드하지 못했습니다.");
}

/**
 * images를 함께 보내면 서버가 그 사진들을 렌더 쪽에 직접 올린다.
 * 렌더 서버가 우리 주소로 찾아올 필요가 없어져, 밖에서 닿지 않는 개발 환경에서도 그대로 동작한다.
 * imageUrl은 사진을 만들지 못했을 때를 위한 대비책으로 함께 보낸다.
 *
 * 사진은 목록으로 보낸다. 영상이 그만큼 길어지고 한 장씩 차례로 비친다 —
 * 자막은 쪼개지 않고 영상 내내 하나가 깔린다.
 */
export function queueVideo(
  input: { title: string; script: string; imageUrl: string; images?: string[] },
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
  generation?: {
    provider: "gemini" | "openai" | "anthropic";
    model: string;
    topic: string;
    cardNewsPrompt: string;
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

export function publishGeneratedPost(
  postId: string,
  channels: string[],
  assets: Record<string, string>,
): Promise<PublishResponse> {
  return requestJson<PublishResponse>(`/api/posts/${encodeURIComponent(postId)}/deployment`, {
    method: "PATCH",
    body: JSON.stringify({ channels, assets }),
  });
}
