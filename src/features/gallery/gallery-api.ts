import type { Photo, PhotoPage } from "./types";

const PHOTO_API_PATH = "/api/photos";

/**
 * 한 페이지에 담는 사진 수. 정렬된 행에 2~4장이 들어가므로 6장이면 두세 행이 차고,
 * "더 보기"를 두 번 눌러 마지막 페이지까지 가 볼 수 있는 양이다.
 */
const PHOTOS_PER_PAGE = 6;

/** 목업 응답 지연. 스켈레톤이 실제로 보이는지 확인할 수 있을 만큼만 준다. */
const MOCK_DELAY_MS = 300;

/**
 * 백엔드 연동 전까지 목업으로 동작한다.
 * 관광공사 OpenAPI 연동이 끝나면 이 한 줄을 false로 바꾸면 실제 호출로 전환된다.
 */
const USE_MOCK: boolean = true;

/** 서버가 배열만 돌려주는 경우와 페이지 정보를 감싸 주는 경우를 모두 받는다. */
type PhotoListPayload =
  | Photo[]
  | {
      photos: Photo[];
      page?: number;
      totalPages?: number;
      totalItems?: number;
    };

/** 목업 시드. [id, 제목, 표시 지역, 지역 칩 그룹, 가로, 세로] */
type MockSeed = [string, string, string, string, number, number];

/**
 * 배치 검증용으로 비율을 일부러 섞었다 — 파노라마(21:9) / 가로(3:2·4:3) / 정사각 /
 * 세로(3:4) / 매우 긴 세로(9:16). 총 14장이라 6장씩 나누면 마지막 페이지가 2장만 남고,
 * 전부 이어 붙였을 때도 마지막 행이 가득 차지 않아 상한 처리가 실제로 걸린다.
 *
 * 이미지 주소는 일부러 비워 둔다. 이 화면은 한국관광공사 사진을 보여주는 자리라
 * 외부 스톡 사진이 뜨면 기능을 오해하게 되고, 출처 없는 사진이 제출물에 섞이며,
 * 시연 중 네트워크가 끊기면 빈 화면이 된다. 대신 gallery.ts가 비율 라벨이 붙은
 * 회색 자리표시를 그린다. 실제 API가 붙으면 imageUrl만 채워지면 된다.
 *
 * 제목·지역도 실제 지명 대신 목업임이 드러나는 값을 쓴다.
 * 충청·제주는 사진이 없어, 그 칩을 누르면 빈 상태를 그대로 확인할 수 있다.
 */
const MOCK_SEEDS: MockSeed[] = [
  ["photo-01", "표본 관광지 01", "서울 (표본)", "서울", 2100, 900],
  ["photo-02", "표본 관광지 02", "강원 (표본)", "강원", 1200, 1600],
  ["photo-03", "표본 관광지 03", "부산 (표본)", "부산", 1600, 1200],
  ["photo-04", "표본 관광지 04", "강원 (표본)", "강원", 1800, 1200],
  ["photo-05", "표본 관광지 05", "강원 (표본)", "강원", 1080, 1920],
  ["photo-06", "표본 관광지 06", "경상 (표본)", "경상", 1400, 1400],
  ["photo-07", "표본 관광지 07", "강원 (표본)", "강원", 2100, 900],
  ["photo-08", "표본 관광지 08", "전라 (표본)", "전라", 1200, 1600],
  ["photo-09", "표본 관광지 09", "강원 (표본)", "강원", 1800, 1200],
  ["photo-10", "표본 관광지 10", "경상 (표본)", "경상", 1400, 1400],
  ["photo-11", "표본 관광지 11", "강원 (표본)", "강원", 1600, 1200],
  ["photo-12", "표본 관광지 12", "경상 (표본)", "경상", 1200, 1600],
  ["photo-13", "표본 관광지 13", "서울 (표본)", "서울", 1400, 1400],
  ["photo-14", "표본 관광지 14", "전라 (표본)", "전라", 1600, 1200],
];

function mockPhoto(seed: MockSeed): Photo {
  const [id, title, region, , width, height] = seed;
  return { id, title, region, imageUrl: "", width, height };
}

function matchesQuery(seed: MockSeed, options: { region?: string; keyword?: string }): boolean {
  const [, title, region, group] = seed;
  if (options.region && options.region !== group) return false;
  if (options.keyword && !`${title} ${region}`.includes(options.keyword)) return false;
  return true;
}

/** 목업도 실제 요청처럼 중간에 끊을 수 있어야 칩을 빠르게 눌렀을 때 늦은 응답이 화면을 덮지 않는다. */
function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer = 0;
    const fail = (): void => reject(new DOMException("사진 요청이 취소되었습니다.", "AbortError"));
    const onAbort = (): void => {
      window.clearTimeout(timer);
      fail();
    };

    if (signal?.aborted) {
      fail();
      return;
    }

    timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function mockPayload(
  page: number,
  options: { region?: string; keyword?: string },
  signal?: AbortSignal,
): Promise<PhotoListPayload> {
  await delay(MOCK_DELAY_MS, signal);

  const matched = MOCK_SEEDS.filter((seed) => matchesQuery(seed, options));
  const start = (page - 1) * PHOTOS_PER_PAGE;

  return {
    photos: matched.slice(start, start + PHOTOS_PER_PAGE).map(mockPhoto),
    page,
    totalPages: Math.max(Math.ceil(matched.length / PHOTOS_PER_PAGE), 1),
    totalItems: matched.length,
  };
}

async function requestPayload(
  page: number,
  options: { region?: string; keyword?: string },
  signal?: AbortSignal,
): Promise<PhotoListPayload> {
  const query = new URLSearchParams({ page: String(page), limit: String(PHOTOS_PER_PAGE) });
  if (options.region) query.set("region", options.region);
  if (options.keyword) query.set("keyword", options.keyword);

  const response = await fetch(`${PHOTO_API_PATH}?${query.toString()}`, {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    throw new Error(`사진을 불러오지 못했습니다. (${response.status})`);
  }

  return (await response.json()) as PhotoListPayload;
}

export async function fetchPhotos(
  page: number,
  options: { region?: string; keyword?: string } = {},
  signal?: AbortSignal,
): Promise<PhotoPage> {
  const payload = USE_MOCK
    ? await mockPayload(page, options, signal)
    : await requestPayload(page, options, signal);

  if (Array.isArray(payload)) {
    return { photos: payload, page, totalPages: 1, totalItems: payload.length };
  }

  return {
    photos: payload.photos,
    page: payload.page ?? page,
    totalPages: payload.totalPages ?? 1,
    totalItems: payload.totalItems ?? payload.photos.length,
  };
}
