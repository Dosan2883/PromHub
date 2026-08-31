import type {
  AudioGuidePage,
  Photo,
  PhotoPage,
  TourismDataConfig,
  TourismPhotoStatus,
  TourismPlaceResponse,
} from "./types";

const PHOTO_API_PATH = "/api/tourism-data/photos";
const AUDIO_API_PATH = "/api/tourism-data/audio-guides";
const CONFIG_API_PATH = "/api/tourism-data/config";
const PLACE_API_PATH = "/api/tourism-data/place";
const PHOTO_STATUS_API_PATH = "/api/tourism-data/photo-status";
const ITEMS_PER_PAGE = 12;

async function requestJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    headers: { Accept: "application/json" },
    signal,
  });
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(`관광 데이터 서버가 빈 응답을 반환했습니다. (${response.status})`);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error(`관광 데이터 서버가 JSON이 아닌 응답을 반환했습니다. (${response.status})`);
  }

  if (!response.ok) {
    const message = payload && typeof payload === "object" && "message" in payload
      ? (payload as { message?: unknown }).message
      : undefined;
    throw new Error(typeof message === "string" && message ? message : `관광 데이터를 불러오지 못했습니다. (${response.status})`);
  }
  return payload as T;
}

function queryString(page: number, options: { region?: string; keyword?: string }): string {
  const query = new URLSearchParams({ page: String(page), limit: String(ITEMS_PER_PAGE) });
  if (options.region) query.set("region", options.region);
  if (options.keyword) query.set("keyword", options.keyword);
  return query.toString();
}

export function fetchTourismDataConfig(signal?: AbortSignal): Promise<TourismDataConfig> {
  return requestJson<TourismDataConfig>(CONFIG_API_PATH, signal);
}

export function fetchPhotos(
  page: number,
  options: { region?: string; keyword?: string } = {},
  signal?: AbortSignal,
): Promise<PhotoPage> {
  return requestJson<PhotoPage>(`${PHOTO_API_PATH}?${queryString(page, options)}`, signal);
}

export function fetchAudioGuides(
  page: number,
  options: { region?: string; keyword?: string } = {},
  signal?: AbortSignal,
): Promise<AudioGuidePage> {
  return requestJson<AudioGuidePage>(`${AUDIO_API_PATH}?${queryString(page, options)}`, signal);
}

export function fetchTourismPlace(photo: Pick<Photo, "title" | "region">, signal?: AbortSignal): Promise<TourismPlaceResponse> {
  const query = new URLSearchParams({ title: photo.title, location: photo.region });
  return requestJson<TourismPlaceResponse>(`${PLACE_API_PATH}?${query}`, signal);
}

export function fetchTourismPhotoStatus(imageUrl: string, signal?: AbortSignal): Promise<TourismPhotoStatus> {
  const query = new URLSearchParams({ url: imageUrl });
  return requestJson<TourismPhotoStatus>(`${PHOTO_STATUS_API_PATH}?${query}`, signal);
}
