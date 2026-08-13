import type { AudioGuide, TourismDataPage, TourismPhoto } from "./types.js";

const PHOTO_API_BASE = "https://apis.data.go.kr/B551011/PhotoGalleryService1";
const AUDIO_API_BASE = "https://apis.data.go.kr/B551011/Odii";

type TourApiEnvelope = {
  response?: TourApiResponse;
  header?: TourApiHeader;
  body?: TourApiBody;
};

type TourApiResponse = {
  header?: TourApiHeader;
  body?: TourApiBody;
};

type TourApiHeader = {
  resultCode?: string;
  resultMsg?: string;
};

type TourApiBody = {
  pageNo?: number | string;
  totalCount?: number | string;
  items?: { item?: unknown } | string;
};

type PhotoApiItem = {
  galContentId?: unknown;
  galTitle?: unknown;
  galWebImageUrl?: unknown;
  galPhotographyLocation?: unknown;
  galPhotographer?: unknown;
};

type AudioApiItem = {
  tid?: unknown;
  stid?: unknown;
  stlid?: unknown;
  title?: unknown;
  audioTitle?: unknown;
  script?: unknown;
  playTime?: unknown;
  audioUrl?: unknown;
  imageUrl?: unknown;
  langCode?: unknown;
};

export class TourismDataError extends Error {
  constructor(message: string, readonly statusCode: number = 502) {
    super(message);
  }
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function numberValue(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function itemArray(value: unknown): Record<string, unknown>[] {
  const items = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
  return items.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
}

function normalizedServiceKey(value: string): string {
  try {
    return decodeURIComponent(value.trim());
  } catch {
    return value.trim();
  }
}

function secureMediaUrl(value: unknown): string | undefined {
  const candidate = text(value);
  if (!candidate) return undefined;
  try {
    const url = new URL(candidate);
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function xmlErrorMessage(body: string): string | undefined {
  const match = body.match(/<(?:resultMsg|returnAuthMsg|errMsg)>(?:<!\[CDATA\[)?([^<\]]+)/i);
  return match?.[1]?.trim();
}

async function requestTourApi(
  baseUrl: string,
  endpoint: string,
  apiKey: string | undefined,
  parameters: Record<string, string | number | undefined>,
  providerName: string,
): Promise<{ body: TourApiBody; header: TourApiHeader }> {
  if (!apiKey?.trim()) {
    throw new TourismDataError(`${providerName} API 키가 설정되지 않았습니다.`, 503);
  }

  const url = new URL(`${baseUrl}/${endpoint}`);
  url.searchParams.set("serviceKey", normalizedServiceKey(apiKey));
  url.searchParams.set("MobileOS", "ETC");
  url.searchParams.set("MobileApp", "PromHub");
  url.searchParams.set("_type", "json");
  for (const [name, value] of Object.entries(parameters)) {
    if (value !== undefined && String(value).trim()) url.searchParams.set(name, String(value));
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";
    throw new TourismDataError(`${providerName} API에 연결하지 못했습니다.${detail}`);
  }

  const responseText = await response.text();
  if (!response.ok) {
    throw new TourismDataError(
      xmlErrorMessage(responseText) || `${providerName} API 요청에 실패했습니다. (${response.status})`,
    );
  }

  let envelope: TourApiEnvelope;
  try {
    envelope = JSON.parse(responseText) as TourApiEnvelope;
  } catch {
    throw new TourismDataError(
      xmlErrorMessage(responseText) || `${providerName} API가 JSON 응답을 반환하지 않았습니다.`,
    );
  }

  const apiResponse = envelope.response ?? envelope;
  const header = apiResponse.header ?? {};
  const code = text(header.resultCode);
  if (code && code !== "0000" && code !== "00") {
    throw new TourismDataError(header.resultMsg?.trim() || `${providerName} API 오류 (${code})`);
  }
  if (!apiResponse.body) {
    throw new TourismDataError(`${providerName} API 응답에 데이터 본문이 없습니다.`);
  }

  return { body: apiResponse.body, header };
}

function pageResult<T>(body: TourApiBody, limit: number, mappedItems: T[]): TourismDataPage<T> {
  const page = Math.max(1, numberValue(body.pageNo, 1));
  const totalItems = numberValue(body.totalCount, mappedItems.length);
  return {
    items: mappedItems,
    page,
    totalPages: Math.max(1, Math.ceil(totalItems / limit)),
    totalItems,
  };
}

function searchKeyword(region: string | undefined, keyword: string | undefined): string | undefined {
  const terms = [region, keyword].map((term) => term?.trim()).filter(Boolean);
  return terms.length > 0 ? terms.join(" ") : undefined;
}

export async function fetchTourismPhotos(input: {
  page: number;
  limit: number;
  region?: string;
  keyword?: string;
}): Promise<TourismDataPage<TourismPhoto>> {
  const keyword = searchKeyword(input.region, input.keyword);
  const endpoint = keyword ? "gallerySearchList1" : "galleryList1";
  const { body } = await requestTourApi(
    PHOTO_API_BASE,
    endpoint,
    process.env.TOURISM_PHOTO_API_KEY,
    {
      pageNo: input.page,
      numOfRows: input.limit,
      keyword,
      arrange: "A",
    },
    "한국관광공사 관광사진",
  );

  const photos = itemArray(typeof body.items === "object" ? body.items.item : undefined)
    .map((raw): TourismPhoto | undefined => {
      const item = raw as PhotoApiItem;
      const id = text(item.galContentId);
      const title = text(item.galTitle);
      const imageUrl = secureMediaUrl(item.galWebImageUrl);
      if (!id || !title || !imageUrl) return undefined;
      const photographer = text(item.galPhotographer);
      return {
        id,
        title,
        region: text(item.galPhotographyLocation) || "대한민국",
        imageUrl,
        ...(photographer ? { photographer } : {}),
      };
    })
    .filter((photo): photo is TourismPhoto => Boolean(photo));

  return pageResult(body, input.limit, photos);
}

export async function fetchAudioGuides(input: {
  page: number;
  limit: number;
  region?: string;
  keyword?: string;
}): Promise<TourismDataPage<AudioGuide>> {
  const keyword = searchKeyword(input.region, input.keyword);
  const endpoint = keyword ? "storySearchList" : "storyBasedList";
  const { body } = await requestTourApi(
    AUDIO_API_BASE,
    endpoint,
    process.env.TOURISM_AUDIO_API_KEY,
    {
      pageNo: input.page,
      numOfRows: input.limit,
      langCode: "ko",
      keyword,
    },
    "한국관광공사 오디오 가이드",
  );

  const audioGuides = itemArray(typeof body.items === "object" ? body.items.item : undefined)
    .map((raw): AudioGuide | undefined => {
      const item = raw as AudioApiItem;
      const id = text(item.stlid) || text(item.stid);
      const attractionId = text(item.tid);
      const title = text(item.title);
      const audioTitle = text(item.audioTitle);
      const audioUrl = secureMediaUrl(item.audioUrl);
      if (!id || !title || !audioTitle || !audioUrl) return undefined;
      const playTime = text(item.playTime);
      const imageUrl = secureMediaUrl(item.imageUrl);
      return {
        id,
        attractionId,
        title,
        audioTitle,
        script: text(item.script),
        audioUrl,
        language: text(item.langCode) || "ko",
        ...(playTime ? { playTime } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      };
    })
    .filter((guide): guide is AudioGuide => Boolean(guide));

  return pageResult(body, input.limit, audioGuides);
}
