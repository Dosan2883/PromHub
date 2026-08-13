import type { IncomingMessage, ServerResponse } from "node:http";
import {
  fetchAudioGuides,
  fetchTourismPhotos,
  TourismDataError,
} from "./tourism-data-provider.js";

type RouteDependencies = {
  sendJson(response: ServerResponse, statusCode: number, body: unknown): void;
};

function positiveInteger(value: string | null, fallback: number, maximum: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback;
}

function optionalText(value: string | null, maximumLength: number): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized.slice(0, maximumLength) : undefined;
}

export async function handleTourismDataRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  dependencies: RouteDependencies,
): Promise<boolean> {
  if (!requestUrl.pathname.startsWith("/api/tourism-data")) return false;

  try {
    if (request.method === "GET" && requestUrl.pathname === "/api/tourism-data/config") {
      dependencies.sendJson(response, 200, {
        photo: {
          provider: "한국관광공사 관광사진 정보_GW",
          ready: Boolean(process.env.TOURISM_PHOTO_API_KEY?.trim()),
        },
        audio: {
          provider: "한국관광공사 관광지 오디오 가이드정보_GW",
          ready: Boolean(process.env.TOURISM_AUDIO_API_KEY?.trim()),
        },
      });
      return true;
    }

    const page = positiveInteger(requestUrl.searchParams.get("page"), 1, 10_000);
    const limit = positiveInteger(requestUrl.searchParams.get("limit"), 12, 100);
    const region = optionalText(requestUrl.searchParams.get("region"), 40);
    const keyword = optionalText(requestUrl.searchParams.get("keyword"), 100);

    if (request.method === "GET" && requestUrl.pathname === "/api/tourism-data/photos") {
      const result = await fetchTourismPhotos({ page, limit, region, keyword });
      dependencies.sendJson(response, 200, {
        photos: result.items,
        page: result.page,
        totalPages: result.totalPages,
        totalItems: result.totalItems,
      });
      return true;
    }

    if (request.method === "GET" && requestUrl.pathname === "/api/tourism-data/audio-guides") {
      const result = await fetchAudioGuides({ page, limit, region, keyword });
      dependencies.sendJson(response, 200, {
        audioGuides: result.items,
        page: result.page,
        totalPages: result.totalPages,
        totalItems: result.totalItems,
      });
      return true;
    }

    dependencies.sendJson(response, 404, { message: "관광 데이터 API를 찾을 수 없습니다." });
    return true;
  } catch (error) {
    if (error instanceof TourismDataError) {
      dependencies.sendJson(response, error.statusCode, { message: error.message });
      return true;
    }
    throw error;
  }
}
