import {
  fetchAudioGuides,
  fetchPhotos,
  fetchTourismDataConfig,
  fetchTourismPhotoStatus,
  fetchTourismPlace,
} from "./gallery-api";
import type {
  AudioGuide,
  GalleryAuthDetail,
  Photo,
  StudioPhotoSelection,
  TourismDataConfig,
  TourismPlaceDetail,
} from "./types";
import { GALLERY_REGIONS } from "./region-data";

/** 지역 필터를 걸지 않는 값. 이 칩이 눌린 동안에는 region 파라미터를 아예 보내지 않는다. */
const ALL_REGIONS = "전체";

/** 시/도를 고른 뒤 그 안에서 다시 「전체」를 뜻하는 값. 시/군/구를 좁히지 않고 시/도만 보낸다. */
const ALL_DISTRICTS = "";

/**
 * 계정 가입에 쓰는 시/도 이름(server/features/auth/region-data.ts) → 이 화면의 지역 칩 레이블.
 * 두 목록은 서로 다른 이름을 쓴다("전북특별자치도" ↔ "전북") — region-data.ts 머리말 참고.
 */
const HOME_REGION_LABEL: Record<string, string> = {
  "서울특별시": "서울",
  "부산광역시": "부산",
  "대구광역시": "대구",
  "인천광역시": "인천",
  "대전광역시": "대전",
  "울산광역시": "울산",
  "세종특별자치시": "세종",
  "경기도": "경기",
  "강원특별자치도": "강원",
  "충청북도": "충북",
  "충청남도": "충남",
  "전북특별자치도": "전북",
  "전남광주통합특별시": "전남·광주",
  "경상북도": "경북",
  "경상남도": "경남",
  "제주특별자치도": "제주",
};

/**
 * 가입할 때 고른 소속 지자체를 이 화면의 지역·시군구 필터로 옮긴다.
 * 일치하는 시/도가 없으면(목록에 없는 값) undefined — 필터를 「전체」로 둔다.
 */
function homeRegionFilter(province?: string, district?: string): { region: string; district: string } | undefined {
  const label = province ? HOME_REGION_LABEL[province] : undefined;
  const entry = label ? GALLERY_REGIONS.find((item) => item.label === label) : undefined;
  if (!entry) return undefined;
  const districtNames = [...entry.districts, ...(entry.merged?.flatMap((part) => part.districts) ?? [])];
  return { region: entry.label, district: district && districtNames.includes(district) ? district : ALL_DISTRICTS };
}

/**
 * 상세 모달의 홍보물 버튼 문구. 홈 히어로와 같은 이유로 상태를 이름에 담는다 —
 * 누르면 모달이 닫히고 화면이 바뀌므로, 로그인이 필요한 줄 모르고 누르면
 * 보던 사진을 놓치고 로그인 화면에 떨어진다. 고른 사진 자체는 그대로 넘어간다.
 */
const STUDIO_CTA_LABEL = {
  creator: "이 사진으로 홍보물 만들기",
  guest: "로그인하고 이 사진으로 만들기",
  /** 스튜디오에 이미 담은 사진이 있을 때. 새로 시작하는 것이 아니라 더하는 것이라 말이 달라야 한다. */
  add: "이 사진을 추가하기",
} as const;

/** 모달은 열릴 때마다 새로 그려지므로 값 하나만 들고 있으면 된다. mountGallery가 갱신한다. */
let isCreator = false;

/**
 * 스튜디오에서 「사진 더 담기」로 넘어왔는지. 그렇다면 담은 것을 갈아 끼우지 않고 더한다.
 * 스튜디오가 이 화면을 직접 부를 수 없으므로 오가는 신호로만 알린다 — 기능 간 직접 import 금지.
 */
let addingToStudio = false;

/**
 * 이미 홍보물에 들어 있는 사진의 주소.
 * 이것들은 「담김」으로 잠근다 — 다시 담아도 스튜디오가 걸러내므로 누를 수 있게 두면 헛손질이 된다.
 */
let studioPhotoUrls = new Set<string>();

/** 이 신호로 들어온 걸음인지. 바로 뒤따라오는 navigate 가 이 표를 보고 잠금을 지킬지 정한다. */
let arrivedFromStudio = false;

window.addEventListener("promhub:studio-wants-more-photos", (event) => {
  const detail = (event as CustomEvent<{ urls?: unknown }>).detail;
  addingToStudio = true;
  arrivedFromStudio = true;
  studioPhotoUrls = new Set(
    Array.isArray(detail?.urls) ? detail.urls.filter((url): url is string => typeof url === "string") : [],
  );
});

/** 더하는 걸음이 끝났다. 잠금과 개수는 그 걸음 동안만 뜻이 있다. */
function forgetStudioPhotos(): void {
  addingToStudio = false;
  arrivedFromStudio = false;
  studioPhotoUrls = new Set();
}

/**
 * 스튜디오를 거치지 않고 관광 데이터에 들어오면 잠금을 푼다.
 * 안 풀면 지난번에 담았던 것이 계속 「담김」으로 잠겨, 새로 만들 때 그 사진을 못 담는다.
 * ⚠️ 스튜디오는 이 신호를 먼저 보내고 navigate 를 보내므로 그 걸음은 표로 가려낸다.
 */
window.addEventListener("promhub:navigate", (event) => {
  const screen = (event as CustomEvent<{ screen?: unknown }>).detail?.screen;
  if (screen !== "gallery") return;
  if (arrivedFromStudio) {
    arrivedFromStudio = false;
    return;
  }
  forgetStudioPhotos();
});

/**
 * 한 번에 담을 수 있는 사진 수. 카드뉴스 이미지 수 상한(10장)과 맞춘다 —
 * 사진첩에서 12장을 담아 놓고 스튜디오에서 10장까지만 쓸 수 있으면 담은 의미가 없다.
 */
const MAX_STUDIO_PHOTOS = 10;

/** 상세 모달이 담기 단추를 그리는 데 필요한 값. 모달은 사진첩 상태를 직접 보지 않는다. */
/** inStudio 는 이미 홍보물에 들어 있는 장수다. 단추가 「홍보물에 들어갈 총 장수」를 보이려면 함께 세야 한다. */
type PickState = { picked: boolean; count: number; firstTitle?: string; inStudio?: number };

const ROW_GAP = 20;

/**
 * 목표 행 높이. 한 행이 가득 차는 비율 합 = (컨테이너폭 - gap 합) / 이 값이다.
 * 폭이 좁아지면 기준도 같이 줄어 한 행 장수가 저절로 줄어든다 — 1488px에서 2~4장, 744px에서 1~2장.
 */
const TARGET_ROW_HEIGHT = 260;

/**
 * 행 높이 상한 배수. 이 배치는 높이의 하한만 보장한다 — 끊긴 행은 언제나 목표 이상이다.
 * 위쪽은 막혀 있지 않아서, 사진 한 장이 혼자 남은 행은 폭 전체를 차지해 높이가 폭에 맞먹게 커진다
 * (744px 폭에 정사각 한 장이면 744px). 시안에서 가장 높은 행이 목표의 1.33배라 1.5배를 상한으로 둔다.
 */
const MAX_ROW_HEIGHT_FACTOR = 1.5;

/** 이 뷰포트 폭 이하는 CSS가 1열로 쌓으므로 행 계산을 하지 않는다. styles.css의 520px 미디어 쿼리와 짝이다. */
const SINGLE_COLUMN_MAX_WIDTH = 520;

/** 검색어를 글자마다 보내지 않고 잠깐 모았다가 보낸다. */
const SEARCH_DEBOUNCE_MS = 300;

/** 크기를 모르는 사진의 임시 비율. 이미지가 읽히면 실제 값으로 대체된다. */
const FALLBACK_RATIO = 3 / 2;

/** 자리표시에 적을 비율 이름. 흔한 규격은 이름 그대로 쓰고, 없으면 기약분수로 적는다. */
const RATIO_LABELS: Array<[number, string]> = [
  [21 / 9, "21:9"],
  [16 / 9, "16:9"],
  [3 / 2, "3:2"],
  [4 / 3, "4:3"],
  [1, "1:1"],
  [3 / 4, "3:4"],
  [2 / 3, "2:3"],
  [9 / 16, "9:16"],
];

/** 상세 모달의 규격 칩. "원본"은 목표 비율이 없어 크롭 가이드를 그리지 않는다. */
const CROP_TARGETS: Array<{ key: string; ratio?: number }> = [
  { key: "원본" },
  { key: "1:1", ratio: 1 },
  { key: "9:16", ratio: 9 / 16 },
  { key: "16:7", ratio: 16 / 7 },
];

const ORIGINAL_CROP = CROP_TARGETS[0].key;

/** 손실률이 이 값을 넘으면 칩의 숫자를 강조한다. */
const HEAVY_LOSS = 0.5;

/** 로딩 스켈레톤. 회색 사각형 하나가 아니라 실제 행 배치를 닮게 높이와 비율을 달리한다. */
const SKELETON_ROWS: Array<{ height: number; ratios: number[] }> = [
  { height: 246, ratios: [2.333, 0.75, 1.333] },
  { height: 212, ratios: [1, 1.5, 0.5625, 1.333] },
  { height: 268, ratios: [1.5, 1, 0.75] },
];

const NAVER_MAP_SCRIPT_ID = "promhub-naver-map-sdk";
const NAVER_MAP_CALLBACK = "__promhubNaverMapsReady";
const NAVER_MAP_LOAD_TIMEOUT_MS = 10_000;

type NaverMapsApi = {
  LatLng: new (latitude: number, longitude: number) => unknown;
  Map: new (element: HTMLElement, options: { center: unknown; zoom: number; zoomControl: boolean }) => unknown;
  Marker: new (options: { position: unknown; map: unknown; title: string }) => unknown;
};

declare global {
  interface Window {
    naver?: { maps?: NaverMapsApi | null };
    navermap_authFailure?: () => void;
    __promhubNaverMapsReady?: () => void;
  }
}

let naverMapsPromise: Promise<NaverMapsApi> | undefined;

type GalleryRow = {
  photos: Photo[];
  /** 계산된 행 높이. 1열 구간에서는 행 계산을 하지 않아 비어 있다. */
  height?: number;
  /** 마지막에 남아 가득 차지 않은 행. 남는 가로 공간을 채우지 않는다. */
  partial: boolean;
};

type LoadMode = "replace" | "append";
type DataMode = "photo" | "audio";

/** 센터 크롭으로 남는 영역. 네 값 모두 원본 대비 % 단위다. */
type CropRect = { left: number; top: number; width: number; height: number };

// escapeHtml / safeMediaUrl은 기능 간 import 금지 규칙에 따라 여기에 다시 선언한다.
function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function safeMediaUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    const isSameOrigin = url.origin === window.location.origin;
    return url.protocol === "https:" || isSameOrigin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function naverMapSearchUrl(place: TourismPlaceDetail): string {
  const query = [place.title, place.address].filter(Boolean).join(" ");
  return `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
}

function readyNaverMaps(): NaverMapsApi | undefined {
  const maps = window.naver?.maps;
  if (
    !maps
    || typeof maps.LatLng !== "function"
    || typeof maps.Map !== "function"
    || typeof maps.Marker !== "function"
  ) return undefined;
  return maps;
}

function loadNaverMaps(ncpKeyId: string): Promise<NaverMapsApi> {
  const loaded = readyNaverMaps();
  if (loaded) return Promise.resolve(loaded);
  if (naverMapsPromise) return naverMapsPromise;

  const loading = new Promise<NaverMapsApi>((resolve, reject) => {
    let settled = false;
    const previousAuthFailure = window.navermap_authFailure;
    let pollId = 0;
    let timeoutId = 0;

    const cleanup = (): void => {
      window.clearInterval(pollId);
      window.clearTimeout(timeoutId);
      if (window.__promhubNaverMapsReady === onReady) delete window.__promhubNaverMapsReady;
      if (window.navermap_authFailure === onAuthFailure) {
        if (previousAuthFailure) window.navermap_authFailure = previousAuthFailure;
        else delete window.navermap_authFailure;
      }
    };
    const succeedWhenReady = (): boolean => {
      if (settled) return true;
      const maps = readyNaverMaps();
      if (!maps) return false;
      settled = true;
      cleanup();
      resolve(maps);
      return true;
    };
    const fail = (message: string): void => {
      if (settled) return;
      settled = true;
      cleanup();
      document.getElementById(NAVER_MAP_SCRIPT_ID)?.remove();
      reject(new Error(message));
    };
    const onReady = (): void => {
      succeedWhenReady();
    };
    const onAuthFailure = (): void => {
      try {
        previousAuthFailure?.();
      } finally {
        fail("네이버 지도 인증에 실패했습니다. Dynamic Map 선택과 Web 서비스 URL 등록을 확인해 주세요.");
      }
    };

    window.__promhubNaverMapsReady = onReady;
    window.navermap_authFailure = onAuthFailure;
    const existing = document.querySelector<HTMLScriptElement>(`#${NAVER_MAP_SCRIPT_ID}`);
    if (existing) {
      existing.addEventListener("load", succeedWhenReady, { once: true });
      existing.addEventListener("error", () => fail("네이버 지도 SDK를 불러오지 못했습니다."), { once: true });
    } else {
      const script = document.createElement("script");
      const url = new URL("https://oapi.map.naver.com/openapi/v3/maps.js");
      url.searchParams.set("ncpKeyId", ncpKeyId);
      url.searchParams.set("callback", NAVER_MAP_CALLBACK);
      script.id = NAVER_MAP_SCRIPT_ID;
      script.src = url.href;
      script.async = true;
      script.addEventListener("error", () => fail("네이버 지도 SDK를 불러오지 못했습니다."), { once: true });
      document.head.append(script);
    }

    pollId = window.setInterval(succeedWhenReady, 50);
    timeoutId = window.setTimeout(
      () => fail("네이버 지도 SDK 초기화 시간이 초과되었습니다. Web 서비스 URL과 키를 확인해 주세요."),
      NAVER_MAP_LOAD_TIMEOUT_MS,
    );
  });
  naverMapsPromise = loading.catch((error: unknown) => {
    naverMapsPromise = undefined;
    throw error;
  });
  return naverMapsPromise;
}

function photoRatio(photo: Photo): number {
  if (photo.width && photo.height) return photo.width / photo.height;
  return FALLBACK_RATIO;
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

function ratioLabel(photo: Photo): string {
  const ratio = photoRatio(photo);
  const known = RATIO_LABELS.find(([value]) => Math.abs(value - ratio) / ratio < 0.02);
  if (known) return known[1];
  if (!photo.width || !photo.height) return `${ratio.toFixed(2)} : 1`;
  const divisor = greatestCommonDivisor(photo.width, photo.height);
  return `${photo.width / divisor}:${photo.height / divisor}`;
}

/**
 * 센터 크롭으로 남는 영역.
 * 원본이 목표보다 가로로 길면 좌우를, 세로로 길면 위아래를 잘라낸다.
 * (원본 워터마크는 사진마다 있을 수도 없을 수도 있고 이 크롭에 잘리기도 해서,
 * 출처는 content-studio.ts가 내려받는 그림과 본문 양쪽에 따로 남긴다.)
 */
function cropRect(sourceRatio: number, targetRatio: number): CropRect {
  if (sourceRatio > targetRatio) {
    const width = (targetRatio / sourceRatio) * 100;
    return { left: (100 - width) / 2, top: 0, width, height: 100 };
  }
  const height = (sourceRatio / targetRatio) * 100;
  return { left: 0, top: (100 - height) / 2, width: 100, height };
}

/** 잘려나가는 비율. 어느 쪽을 자르든 작은 비율 / 큰 비율로 같은 식이 된다. */
function cropLoss(sourceRatio: number, targetRatio: number): number {
  return 1 - Math.min(sourceRatio, targetRatio) / Math.max(sourceRatio, targetRatio);
}

/**
 * 규격 미리보기에 붙는 안내.
 * 홍보물로 넘어가는 것은 원본 주소뿐이라 여기서 고른 규격은 따라가지 않는다.
 * 9:16을 맞춰 두면 숏폼도 그대로 나올 것으로 오해하기 쉬워 먼저 알린다.
 */
const PREVIEW_ONLY_NOTE = "규격은 눈으로 보기 위한 것으로, 홍보물 만들기에서 채널마다 다시 정합니다.";
/** 잘리는 규격에서만 덧붙이는 안내. 원본 로고가 사라지는 대신 내려받는 그림에 출처가 새겨진다. */
const ATTRIBUTION_NOTE = "잘려나가는 원본 로고 대신, 내려받는 그림에 출처가 새로 표기됩니다.";

/**
 * 관광공사 API가 원본 크기를 안 줄 때를 위한 보정 경로.
 * width / height가 이미 있으면 즉시 끝나므로 1단계 목업에서는 아무 일도 하지 않는다.
 */
async function fillMissingSizes(photos: Photo[]): Promise<void> {
  const pending = photos.filter((photo) => !photo.width || !photo.height);
  if (pending.length === 0) return;

  await Promise.all(pending.map((photo) => new Promise<void>((resolve) => {
    const url = safeMediaUrl(photo.imageUrl);
    if (!url) {
      resolve();
      return;
    }
    const probe = new Image();
    probe.addEventListener("load", () => {
      if (probe.naturalWidth && probe.naturalHeight) {
        photo.width = probe.naturalWidth;
        photo.height = probe.naturalHeight;
      }
      resolve();
    });
    // 한 장이 실패해도 나머지 배치는 진행한다. 비율은 FALLBACK_RATIO로 채워진다.
    probe.addEventListener("error", () => resolve());
    probe.src = url;
  })));
}

/**
 * 정렬된 행(justified rows) 배치.
 * 사진을 순서대로 넣으며 비율을 누적하다가, 한 행이 가득 차는 비율 합을 넘으면 거기서 끊는다.
 * 넘긴 사진은 그 행에 넣지 않고 다음 행의 첫 장이 된다 — 이렇게 해야 시안의 행 구성·높이와 일치한다.
 * 행 높이는 (컨테이너폭 - gap 합) / 그 행의 비율 합이다.
 */
function buildRows(photos: Photo[], containerWidth: number, gap: number): GalleryRow[] {
  const rows: GalleryRow[] = [];
  const ceiling = TARGET_ROW_HEIGHT * MAX_ROW_HEIGHT_FACTOR;
  let current: Photo[] = [];
  let sum = 0;

  /** 사진 count장이 한 행에 들어갈 때 gap을 뺀 실제 사용 폭. */
  const usableWidth = (count: number): number => containerWidth - gap * Math.max(count - 1, 0);

  const closeRow = (cap: number): void => {
    const natural = usableWidth(current.length) / sum;
    const height = Math.min(natural, cap);
    // 상한에 걸린 행만 가로를 못 채운다. 늘리는 대신 왼쪽에 붙이고 오른쪽을 비운다.
    rows.push({ photos: current, height, partial: height < natural - 0.5 });
    current = [];
    sum = 0;
  };

  for (const photo of photos) {
    const ratio = photoRatio(photo);
    // 빈 행일 때는 기준을 넘겨도 넣는다. 파노라마 한 장이 기준보다 넓어도 행은 만들어져야 한다.
    if (current.length > 0 && sum + ratio > usableWidth(current.length + 1) / TARGET_ROW_HEIGHT) {
      closeRow(ceiling);
    }
    current.push(photo);
    sum += ratio;
  }

  if (current.length > 0) {
    // 마지막 행은 남은 장수가 적어 비율 합이 작다. 세로 사진 한 장만 남으면 높이가 수천 px이 되므로
    // 앞 행들의 평균 높이(앞 행이 없으면 목표 높이)까지만 허용한다.
    const cap = rows.length > 0
      ? rows.reduce((total, row) => total + (row.height ?? 0), 0) / rows.length
      : TARGET_ROW_HEIGHT;
    closeRow(Math.min(cap, ceiling));
  }

  return rows;
}

function layoutRows(photos: Photo[], containerWidth: number): GalleryRow[] {
  // 1열 구간은 CSS가 원본 비율 그대로 쌓으므로 행 계산 자체를 하지 않는다.
  // 그 CSS는 뷰포트 폭으로 켜지므로 여기서도 같은 값을 봐야 한다. 컨테이너 폭으로 재면
  // 좌우 여백만큼 먼저 기준을 밑돌아, CSS는 아직 여러 열인데 계산은 1열로 넘겨 한 행에 다 눌린다.
  if (window.innerWidth <= SINGLE_COLUMN_MAX_WIDTH) return [{ photos, partial: false }];
  return buildRows(photos, containerWidth, ROW_GAP);
}

/**
 * 그리드 오버레이는 관광지명 한 줄만 얹는다.
 * 지역·촬영자는 관광공사 사진 우하단의 워터마크 자리까지 뻗어 로고와 겹쳤다.
 * 두 값은 photo에 그대로 남아 있으므로, 사진 상세 모달을 만들 때 거기서 보여주면 된다.
 */
function photoFrame(photo: Photo, ratioSum: number): string {
  const ratio = photoRatio(photo);
  const imageUrl = safeMediaUrl(photo.imageUrl);
  // 카드를 덮는 빈 <button>이 상세 열기를 맡는다. <figure>에 role="button"을 씌우면
  // 삽화 묶음을 버튼이라고 우기는 셈이고, 나중에 카드 안에 버튼을 하나라도 넣으면 중첩이 된다.
  // <figcaption>은 <figure>의 첫째나 막내여야 유효해서 버튼 뒤(막내)에 두고,
  // 대신 캡션이 클릭을 먹지 않도록 CSS에서 pointer-events를 끈다.
  return `
          <figure class="gallery-photo" data-photo-card-id="${escapeHtml(photo.id)}" style="--photo-ratio: ${ratio.toFixed(4)}; --photo-grow: ${(ratio / ratioSum).toFixed(4)};">
            ${imageUrl
    ? `<img class="gallery-photo__image" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
    : '<span class="gallery-photo__placeholder" data-kind="error" role="alert">이미지 주소를 확인할 수 없습니다.</span>'}
            <button
              class="gallery-photo__hit"
              type="button"
              data-photo-id="${escapeHtml(photo.id)}"
              aria-label="${escapeHtml(photo.title)} 상세 보기"></button>
            <button
              class="gallery-photo__pick"
              type="button"
              data-pick="${escapeHtml(photo.id)}"
              data-pick-url="${escapeHtml(safeMediaUrl(photo.imageUrl) ?? "")}"
              data-picked="false"
              aria-pressed="false"
              aria-label="${escapeHtml(photo.title)} 담기">담기</button>
            <figcaption class="gallery-photo__caption">
              <span class="gallery-photo__title">${escapeHtml(photo.title)}</span>
            </figcaption>
          </figure>`;
}

function galleryRow(row: GalleryRow): string {
  const ratioSum = row.photos.reduce((total, photo) => total + photoRatio(photo), 0);
  const style = row.height ? ` style="--row-height: ${Math.round(row.height)}px;"` : "";
  return `
        <div class="gallery-row"${row.partial ? ' data-partial="true"' : ""}${style}>${row.photos
    .map((photo) => photoFrame(photo, ratioSum))
    .join("")}
        </div>`;
}

function skeletonState(mode: DataMode): string {
  return `
      <div class="gallery-skeleton" role="status" aria-live="polite">
        <span class="gallery-skeleton__label">${mode === "photo" ? "관광사진" : "오디오 가이드"}를 불러오는 중…</span>
        ${mode === "photo" ? SKELETON_ROWS.map((row) => {
    const ratioSum = row.ratios.reduce((total, ratio) => total + ratio, 0);
    return `
        <div class="gallery-row" style="--row-height: ${row.height}px;">${row.ratios
      .map((ratio) => `
          <span class="gallery-photo gallery-photo--skeleton" style="--photo-ratio: ${ratio}; --photo-grow: ${(ratio / ratioSum).toFixed(4)};"></span>`)
      .join("")}
        </div>`;
  }).join("") : Array.from({ length: 4 }, () => '<span class="gallery-audio-card gallery-audio-card--skeleton"></span>').join("")}
      </div>`;
}

function emptyState(region: string, keyword: string, mode: DataMode): string {
  const conditions = [region === ALL_REGIONS ? "" : `'${region}'`, keyword ? `'${keyword}'` : ""].filter(Boolean);
  const hint = conditions.length > 0
    ? `${conditions.join(" · ")} 조건에 맞는 ${mode === "photo" ? "사진을" : "오디오 가이드를"} 찾지 못했습니다. 검색어를 지우거나 다른 지역을 선택해 보세요.`
    : `불러올 ${mode === "photo" ? "사진" : "오디오 가이드"}가 아직 없습니다. 잠시 뒤 다시 확인해 주세요.`;

  return `
      <div class="gallery-empty" role="status">
        <p class="gallery-empty__title">검색 결과가 없습니다</p>
        <p class="gallery-empty__hint">${escapeHtml(hint)}</p>
        <button class="refresh-button" type="button" data-action="reset">필터 초기화</button>
      </div>`;
}

function errorState(error: unknown, mode: DataMode): string {
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  return `
      <div class="gallery-error" role="alert">
        <p class="gallery-error__label">CONNECTION ERROR</p>
        <p class="gallery-error__title">${mode === "photo" ? "사진을" : "오디오 가이드를"} 불러올 수 없습니다</p>
        <p class="gallery-error__message">${escapeHtml(message)}</p>
        <button class="refresh-button" type="button" data-action="retry">다시 시도</button>
      </div>`;
}

function audioGuideCard(guide: AudioGuide): string {
  const audioUrl = safeMediaUrl(guide.audioUrl);
  const imageUrl = safeMediaUrl(guide.imageUrl);
  return `
        <article class="gallery-audio-card">
          <div class="gallery-audio-card__visual">
            ${imageUrl
    ? `<img class="gallery-audio-card__image" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
    : '<span class="gallery-audio-card__mark" aria-hidden="true">ODII</span>'}
          </div>
          <div class="gallery-audio-card__body">
            <p class="gallery-audio-card__place">${escapeHtml(guide.title)}</p>
            <h2 class="gallery-audio-card__title">${escapeHtml(guide.audioTitle)}</h2>
            <p class="gallery-audio-card__meta">${escapeHtml(guide.playTime || "재생 시간 미제공")} · ${escapeHtml(guide.language.toUpperCase())}</p>
            ${audioUrl
    ? `<audio class="gallery-audio-card__player" controls preload="none" src="${escapeHtml(audioUrl)}">오디오 재생을 지원하지 않는 브라우저입니다.</audio>`
    : '<p class="gallery-audio-card__unavailable" role="status">재생 가능한 음원 주소가 없습니다.</p>'}
            ${guide.script
    ? `<details class="gallery-audio-card__script"><summary>해설 대본 보기</summary><p>${escapeHtml(guide.script)}</p></details>`
    : ""}
          </div>
        </article>`;
}

function audioGuideList(guides: AudioGuide[]): string {
  return `<div class="gallery-audio-list">${guides.map(audioGuideCard).join("")}</div>`;
}

function providerState(config: TourismDataConfig | undefined): string {
  const photoReady = config?.photo.ready ?? false;
  const audioReady = config?.audio.ready ?? false;
  const placeReady = config?.place?.ready ?? false;
  const mapReady = config?.map?.ready ?? false;
  return `
        <div class="gallery-providers" aria-label="한국관광공사 API 연결 상태">
          <span class="gallery-provider" data-ready="${photoReady}">관광사진 ${photoReady ? "연결됨" : "키 필요"}</span>
          <span class="gallery-provider" data-ready="${audioReady}">오디오 가이드 ${audioReady ? "연결됨" : "키 필요"}</span>
          <span class="gallery-provider" data-ready="${placeReady}">관광지 상세 ${placeReady ? "연결됨" : "키 필요"}</span>
          <span class="gallery-provider" data-ready="${mapReady}">네이버 지도 ${mapReady ? "연결됨" : "키 필요"}</span>
        </div>`;
}

function placeDetailsMarkup(place: TourismPlaceDetail): string {
  const homepageUrl = safeMediaUrl(place.homepageUrl);
  const facts = place.facts.slice(0, 6).map((fact) => `
              <div class="photo-place__fact">
                <dt>${escapeHtml(fact.label)}</dt>
                <dd>${escapeHtml(fact.value)}</dd>
              </div>`).join("");
  return `
            <div class="photo-place__result">
              <h4 class="photo-place__name">${escapeHtml(place.title)}</h4>
              ${place.address ? `<p class="photo-place__address">${escapeHtml(place.address)}</p>` : ""}
              ${place.overview
    ? `<p class="photo-place__overview">${escapeHtml(place.overview)}</p>`
    : '<p class="photo-place__overview" data-empty="true">한국관광공사에 등록된 소개 문구가 없습니다.</p>'}
              ${facts ? `<dl class="photo-place__facts">${facts}</dl>` : ""}
              <div class="photo-place__links">
                ${place.telephone ? `<a href="tel:${escapeHtml(place.telephone.replace(/[^\d+]/g, ""))}">${escapeHtml(place.telephone)}</a>` : ""}
                ${homepageUrl ? `<a href="${escapeHtml(homepageUrl)}" target="_blank" rel="noopener noreferrer">공식 홈페이지</a>` : ""}
              </div>
              <p class="photo-place__source">한국관광공사 국문 관광정보</p>
            </div>`;
}

function placeEmptyMarkup(): string {
  return `
            <div class="photo-place__message" role="status">
              <strong>연결된 관광지 정보가 없습니다</strong>
              <span>사진 제목과 촬영 위치가 관광정보의 관광지명·주소와 일치할 때 상세 내용을 표시합니다.</span>
            </div>`;
}

function placeErrorMarkup(error: unknown): string {
  const message = error instanceof Error ? error.message : "관광지 정보를 불러오지 못했습니다.";
  return `
            <div class="photo-place__message" data-kind="error" role="alert">
              <strong>관광지 정보를 불러오지 못했습니다</strong>
              <span>${escapeHtml(message)}</span>
              <button type="button" data-action="place-retry">다시 시도</button>
            </div>`;
}

async function renderNaverMap(
  root: HTMLElement,
  place: TourismPlaceDetail,
  ncpKeyId: string | undefined,
): Promise<void> {
  const externalUrl = naverMapSearchUrl(place);
  const hasCoordinates = place.latitude !== undefined && place.longitude !== undefined;
  if (!hasCoordinates) {
    root.innerHTML = `
      <div class="photo-map__empty" role="status">
        <span>표시할 좌표가 없습니다.</span>
        <a href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer">네이버 지도에서 검색</a>
      </div>`;
    return;
  }

  root.innerHTML = `
    <div class="photo-map__head">
      <div>
        <p class="photo-map__eyebrow">NAVER MAP</p>
        <h4 class="photo-map__title">위치</h4>
      </div>
      <a href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer">큰 지도 보기</a>
    </div>
    <div class="photo-map__canvas" data-map-state="${ncpKeyId ? "loading" : "empty"}" aria-label="${escapeHtml(place.title)} 위치 지도">
      <p class="photo-map__status" role="status" aria-live="polite">${ncpKeyId ? "네이버 지도를 불러오는 중…" : "네이버 지도 키를 설정하면 지도가 이곳에 표시됩니다."}</p>
    </div>`;
  if (!ncpKeyId) return;

  const canvas = root.querySelector<HTMLElement>(".photo-map__canvas");
  if (!canvas) return;
  try {
    const maps = await loadNaverMaps(ncpKeyId);
    if (!canvas.isConnected) return;
    canvas.textContent = "";
    const center = new maps.LatLng(place.latitude as number, place.longitude as number);
    const map = new maps.Map(canvas, { center, zoom: 16, zoomControl: true });
    new maps.Marker({ position: center, map, title: place.title });
    canvas.dataset.mapState = "ready";
  } catch (error) {
    canvas.dataset.mapState = "error";
    canvas.innerHTML = `<p class="photo-map__status" role="alert">${escapeHtml(error instanceof Error ? error.message : "네이버 지도를 표시하지 못했습니다.")}</p>`;
  }
}

function cropChip(photo: Photo, target: { key: string; ratio?: number }): string {
  const selected = target.key === ORIGINAL_CROP;
  // 손실률은 계산값이다. 0%거나 "원본"이면 숫자를 아예 렌더하지 않는다.
  const loss = target.ratio === undefined ? 0 : cropLoss(photoRatio(photo), target.ratio);
  const percent = Math.round(loss * 100);
  return `
                <button
                  class="crop-chip"
                  type="button"
                  data-crop="${escapeHtml(target.key)}"
                  data-active="${selected}"
                  data-heavy="${loss >= HEAVY_LOSS}"
                  aria-pressed="${selected}">
                  <span class="crop-chip__label">${escapeHtml(target.key)}</span>
                  ${percent > 0 ? `<span class="crop-chip__loss">−${percent}%</span>` : ""}
                </button>`;
}

/** 상세에서 여러 장을 담을 수 있다는 걸 알리는 문구. 담은 수를 상한과 함께 보여야 여유가 얼마인지 전달된다. */
/** 이미 홍보물에 들어 있는 사진인지. 주소는 양쪽 모두 safeMediaUrl 을 거친 절대 주소다. */
function alreadyInStudio(photo: Photo): boolean {
  const url = safeMediaUrl(photo.imageUrl);
  return Boolean(url) && studioPhotoUrls.has(url as string);
}

/**
 * 분수는 「홍보물에 들어갈 총 장수 / 상한」이다.
 * 스튜디오에 이미 있는 것과 지금 담은 것을 함께 세야 상한에 얼마나 남았는지가 보인다.
 */
function pickLabel(pick: PickState, locked = false): string {
  if (locked) return "담김";
  const total = (pick.inStudio ?? 0) + pick.count;
  if (pick.picked) return `담김 ${total}/${MAX_STUDIO_PHOTOS}`;
  return total === 0 ? "여러 장 담기" : `담기 ${total}/${MAX_STUDIO_PHOTOS}`;
}

/**
 * 담은 것이 있으면 주된 단추가 담은 것을 데려간다.
 * 담아 놓고도 모달 안에서는 지금 사진 한 장만 보낼 수 있으면, 담은 의미를 알 수 없다.
 */
function ctaLabel(creator: boolean, pick: PickState, adding = false, locked = false): string {
  // 이미 홍보물에 있는 사진이고 따로 담은 것도 없으면 눌러도 할 일이 없다.
  if (locked && pick.count === 0) return "이미 담긴 사진입니다";
  if (pick.count === 0) {
    if (!creator) return STUDIO_CTA_LABEL.guest;
    return adding ? STUDIO_CTA_LABEL.add : STUDIO_CTA_LABEL.creator;
  }
  if (!creator) return `로그인하고 담은 ${pick.count}장으로 만들기`;
  return adding
    ? `담은 ${pick.count}장 추가하기`
    : `담은 ${pick.count}장으로 홍보물 만들기`;
}

function photoDialogMarkup(
  photo: Photo,
  creator: boolean,
  pick: PickState = { picked: false, count: 0 },
  adding = false,
  locked = false,
): string {
  const ratio = photoRatio(photo);
  const imageUrl = safeMediaUrl(photo.imageUrl);
  // 값이 없는 조각은 줄째로 빼서 "· " 같은 구분자만 남지 않게 한다.
  const meta = [photo.region, photo.photographer ? `촬영 ${photo.photographer}` : ""].filter(Boolean).join(" · ");
  const resolution = photo.width && photo.height ? `${photo.width} × ${photo.height}` : "";

  return `
      <div class="photo-dialog__card">
        <header class="photo-dialog__head">
          <div class="photo-dialog__id">
            <h2 class="photo-dialog__title">${escapeHtml(photo.title)}</h2>
            ${meta ? `<p class="photo-dialog__meta">${escapeHtml(meta)}</p>` : ""}
          </div>
          <button class="photo-dialog__close" type="button" aria-label="닫기">×</button>
        </header>
        <div class="photo-dialog__content">
          <div class="photo-dialog__visual">
            <div class="photo-dialog__stage">
              <div class="photo-dialog__frame" style="--photo-ratio: ${ratio.toFixed(4)};" data-state="${imageUrl ? "loading" : "empty"}">
                ${imageUrl
    ? `<img class="photo-dialog__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(photo.title)}" />`
    : ""}
                <span class="photo-dialog__fallback" aria-hidden="true">${escapeHtml(ratioLabel(photo))}</span>
                <span class="photo-dialog__crop" hidden></span>
              </div>
            </div>
            ${imageUrl && resolution ? `<p class="photo-dialog__loading" role="status">원본 불러오는 중 · ${escapeHtml(resolution)}</p>` : ""}
          </div>
          <aside class="photo-place" aria-labelledby="photo-place-title">
            <div class="photo-place__head">
              <p class="photo-place__eyebrow">TOURISM DATA</p>
              <h3 class="photo-place__title" id="photo-place-title">관광지 정보</h3>
            </div>
            <div class="photo-place__state" role="status" aria-live="polite">
              <div class="photo-place__skeleton" aria-label="관광지 정보를 불러오는 중">
                <span></span><span></span><span></span><span></span>
              </div>
            </div>
            <section class="photo-map" aria-label="관광지 위치">
              <div class="photo-map__empty" role="status">관광지 정보를 확인한 뒤 지도를 표시합니다.</div>
            </section>
          </aside>
        </div>
        <div class="photo-dialog__band" data-visible="false">
          <p class="photo-dialog__band-text"></p>
        </div>
        <div class="photo-dialog__foot">
          <div class="crop-chips" role="group" aria-label="규격 선택">${CROP_TARGETS.map((target) => cropChip(photo, target)).join("")}
          </div>
          <div class="photo-dialog__source">
            ${pick.firstTitle ? `<span class="photo-dialog__lead">첫 장 「${escapeHtml(pick.firstTitle)}」이 대표</span>` : ""}
            ${resolution ? `<span class="photo-dialog__resolution">${escapeHtml(resolution)}</span>` : ""}
            <span class="photo-dialog__provider">한국관광공사</span>
          </div>
          <div class="photo-dialog__cta-group">
            <button
              class="photo-dialog__pick"
              type="button"
              data-action="pick"
              data-picked="${locked || pick.picked}"
              aria-pressed="${locked || pick.picked}"
              ${locked ? "disabled" : ""}>${escapeHtml(pickLabel(pick, locked))}</button>
            <button
              class="photo-dialog__cta"
              type="button"
              data-action="studio"
              ${locked && pick.count === 0 ? "disabled" : ""}>${escapeHtml(ctaLabel(creator, pick, adding, locked))}</button>
          </div>
        </div>
      </div>`;
}

/**
 * 사진 상세 모달.
 * <dialog>는 document.body에 붙어 gallery-root 바깥이므로, 안쪽 클릭은 여기서 따로 받는다.
 * 그리드 쪽 클릭은 mountGallery의 root 리스너가 맡는다.
 */
function openPhotoDialog(
  photo: Photo,
  pick: PickState,
  onPick: () => PickState,
  sendBasket: () => void,
  config?: TourismDataConfig,
): void {
  let picked = pick;
  let placeController: AbortController | undefined;
  const dialog = document.createElement("dialog");
  dialog.className = "photo-dialog";
  dialog.innerHTML = photoDialogMarkup(photo, isCreator, pick, addingToStudio, alreadyInStudio(photo));

  const frame = dialog.querySelector<HTMLElement>(".photo-dialog__frame");
  const crop = dialog.querySelector<HTMLElement>(".photo-dialog__crop");
  const band = dialog.querySelector<HTMLElement>(".photo-dialog__band");
  const bandText = dialog.querySelector<HTMLElement>(".photo-dialog__band-text");
  const image = dialog.querySelector<HTMLImageElement>(".photo-dialog__image");
  const placeState = dialog.querySelector<HTMLElement>(".photo-place__state");
  const mapRoot = dialog.querySelector<HTMLElement>(".photo-map");

  const loadPlace = async (): Promise<void> => {
    if (!placeState || !mapRoot) return;
    placeController?.abort();
    placeController = new AbortController();
    placeState.innerHTML = `
      <div class="photo-place__skeleton" role="status" aria-live="polite" aria-label="관광지 정보를 불러오는 중">
        <span></span><span></span><span></span><span></span>
      </div>`;
    mapRoot.innerHTML = '<div class="photo-map__empty" role="status">관광지 정보를 확인한 뒤 지도를 표시합니다.</div>';
    try {
      const { place } = await fetchTourismPlace(photo, placeController.signal);
      if (placeController.signal.aborted || !dialog.isConnected) return;
      if (!place) {
        placeState.innerHTML = placeEmptyMarkup();
        mapRoot.innerHTML = '<div class="photo-map__empty" role="status">연결된 관광지 좌표가 없습니다.</div>';
        return;
      }
      placeState.innerHTML = placeDetailsMarkup(place);
      await renderNaverMap(mapRoot, place, config?.map?.ncpKeyId);
    } catch (error) {
      if (placeController.signal.aborted || !dialog.isConnected) return;
      placeState.innerHTML = placeErrorMarkup(error);
      mapRoot.innerHTML = '<div class="photo-map__empty" role="status">관광지 정보를 불러오면 지도를 표시합니다.</div>';
    }
  };

  const selectCrop = (key: string): void => {
    const target = CROP_TARGETS.find((item) => item.key === key);
    if (!target || !crop || !band || !bandText) return;

    for (const chip of dialog.querySelectorAll<HTMLElement>(".crop-chip")) {
      const active = chip.dataset.crop === key;
      chip.dataset.active = String(active);
      chip.setAttribute("aria-pressed", String(active));
    }

    if (target.ratio === undefined) {
      crop.hidden = true;
      band.dataset.visible = "false";
      return;
    }

    const rect = cropRect(photoRatio(photo), target.ratio);
    // 여기서 고른 규격은 홍보물로 넘어가지 않는다. 붙여 보내는 것은 원본 주소뿐이라
    // 실제 크롭은 채널마다 스튜디오에서 다시 정해진다. 그대로 나올 것으로 오해하기 쉬운 자리다.
    const notes = [PREVIEW_ONLY_NOTE];
    // 센터 크롭은 원본 우하단을 남기지 못하므로, 조금이라도 잘리면 로고도 함께 사라진다.
    if (cropLoss(photoRatio(photo), target.ratio) > 0) notes.push(ATTRIBUTION_NOTE);
    bandText.textContent = notes.join(" ");
    band.dataset.visible = "true";
    crop.style.setProperty("--crop-left", `${rect.left.toFixed(2)}%`);
    crop.style.setProperty("--crop-top", `${rect.top.toFixed(2)}%`);
    crop.style.setProperty("--crop-width", `${rect.width.toFixed(2)}%`);
    crop.style.setProperty("--crop-height", `${rect.height.toFixed(2)}%`);
    crop.hidden = false;
  };

  dialog.addEventListener("click", (event) => {
    // 바깥 영역 클릭. ::backdrop을 눌러도 target은 dialog 자신이다.
    if (event.target === dialog) {
      dialog.close();
      return;
    }
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest(".photo-dialog__close")) {
      dialog.close();
      return;
    }

    if (target.closest('button[data-action="place-retry"]')) {
      void loadPlace();
      return;
    }

    const key = target.closest<HTMLElement>("button[data-crop]")?.dataset.crop;
    if (key) {
      selectCrop(key);
      return;
    }

    // 담기는 모달을 닫지 않는다. 담아 두고 계속 둘러보는 것이 이 단추의 목적이다.
    const pickButton = target.closest<HTMLButtonElement>('button[data-action="pick"]');
    if (pickButton) {
      // 잠긴 단추는 브라우저가 클릭을 안 보내지만, 담기 자체를 막아 두어야 확실하다.
      if (pickButton.disabled) return;
      picked = onPick();
      pickButton.dataset.picked = String(picked.picked);
      pickButton.setAttribute("aria-pressed", String(picked.picked));
      pickButton.textContent = pickLabel(picked);
      // 담은 수가 바뀌면 주된 단추가 데려갈 대상도, 대표가 어느 장인지도 바뀐다.
      const cta = dialog.querySelector<HTMLButtonElement>(".photo-dialog__cta");
      if (cta) {
        const locked = alreadyInStudio(photo);
        cta.textContent = ctaLabel(isCreator, picked, addingToStudio, locked);
        cta.disabled = locked && picked.count === 0;
      }
      const lead = dialog.querySelector<HTMLElement>(".photo-dialog__lead");
      if (lead) lead.textContent = picked.firstTitle ? `첫 장 「${picked.firstTitle}」이 대표` : "";
      return;
    }

    if (target.closest('button[data-action="studio"]')) {
      // 담은 것이 있으면 담은 것을 데려간다. 지금 사진 한 장만 보내면 담은 것이 버려진다.
      if (picked.count > 0) {
        dialog.close();
        sendBasket();
        return;
      }
      const imageUrl = safeMediaUrl(photo.imageUrl);
      dialog.close();
      if (!imageUrl) {
        window.dispatchEvent(new CustomEvent("promhub:notice", {
          detail: { message: "이 사진의 원본 주소를 확인할 수 없어 홍보물에 첨부하지 못했습니다." },
        }));
        return;
      }

      const detail: StudioPhotoSelection = {
        title: photo.title,
        region: photo.region,
        imageUrl,
        provider: "한국관광공사 관광사진 API",
      };
      window.dispatchEvent(new CustomEvent("promhub:studio-photo-selected", { detail: { ...detail, append: addingToStudio } }));
      forgetStudioPhotos();
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "studio" } }));
    }
  });

  dialog.addEventListener("close", () => {
    placeController?.abort();
    dialog.remove();
  });
  document.body.append(dialog);

  if (frame && image) {
    const settle = (state: "ready" | "error"): void => { frame.dataset.state = state; };
    image.addEventListener("load", () => settle("ready"));
    // 실패해도 빈 화면 대신 비율 자리표시가 남는다.
    image.addEventListener("error", () => settle("error"));
    // 그리드에서 이미 받아 둔 이미지는 캐시에서 즉시 완료된다.
    if (image.complete && image.naturalWidth > 0) settle("ready");
  }

  dialog.showModal();
  void loadPlace();
}

function shell(): string {
  return `
    <section class="gallery" aria-labelledby="gallery-title">
      <header class="gallery__head">
        <div>
          <p class="gallery__eyebrow">KTO OPEN API</p>
          <h1 class="gallery__title" id="gallery-title">관광 데이터</h1>
        </div>
        <form class="gallery-search" role="search">
          <span class="gallery-search__mark" aria-hidden="true">Q</span>
          <input
            class="gallery-search__input"
            type="search"
            name="keyword"
            autocomplete="off"
            placeholder="관광지나 지역으로 검색"
            aria-label="관광 데이터 검색" />
          <span class="gallery-search__hint" aria-hidden="true">SEARCH</span>
        </form>
      </header>
      <div class="gallery__source">
        <div class="gallery-tabs" role="tablist" aria-label="관광 데이터 종류">
          <button class="gallery-tab" type="button" role="tab" data-mode="photo" data-active="true" aria-selected="true">관광사진</button>
          <button class="gallery-tab" type="button" role="tab" data-mode="audio" data-active="false" aria-selected="false">오디오 가이드</button>
        </div>
        <div class="gallery__provider-state">${providerState(undefined)}</div>
      </div>
      <div class="gallery__filters">
        <div class="gallery-chips" role="group" aria-label="시/도 선택">
          <button class="gallery-chip" type="button" data-region="${escapeHtml(ALL_REGIONS)}" data-active="true" aria-pressed="true">${escapeHtml(ALL_REGIONS)}</button>${GALLERY_REGIONS.map((region) => `
          <button class="gallery-chip" type="button" data-region="${escapeHtml(region.label)}" data-active="false" aria-pressed="false">${escapeHtml(region.label)}</button>`).join("")}
        </div>
        <!-- 개수는 모든 필터가 적용된 결과라, 시/도·시/군/구 줄을 모두 지난 뒤에 둔다. -->
        <div class="gallery-chips gallery-chips--district" role="group" aria-label="시/군/구 선택" hidden></div>
        <p class="gallery__count" hidden></p>
      </div>
      <div class="gallery__body"></div>
      <div class="gallery-basket" hidden role="status">
        <span class="gallery-basket__count"></span>
        <span class="gallery-basket__hint"></span>
        <button class="gallery-basket__clear" type="button" data-basket="clear">비우기</button>
        <button class="gallery-basket__go" type="button" data-basket="go"></button>
      </div>
      <div class="gallery__foot" hidden>
        <span class="gallery__progress" role="status"></span>
        <button class="gallery__more" type="button" data-action="more">사진 더 불러오기</button>
      </div>
    </section>`;
}

export function mountGallery(root: HTMLElement): void {
  root.innerHTML = shell();

  // auth feature를 직접 import하지 않는다 — 판정에 필요한 값은 이 이벤트가 이미 싣고 온다.
  // 모달은 열 때마다 새로 그려지므로 이미 열린 것을 고칠 필요가 없다.
  /**
   * 스튜디오에서 「사진 더 담기」로 넘어오면 이미 담긴 것을 잠가야 한다.
   * 이 화면은 들어올 때 다시 그리지 않으므로, 신호를 받은 자리에서 단추만 새로 맞춘다.
   * ⚠️ 위쪽 같은 이름의 listener 가 먼저 등록되어 studioPhotoUrls 를 채운 뒤에 이것이 돈다.
   */
  window.addEventListener("promhub:studio-wants-more-photos", () => { syncBasket(); });

  window.addEventListener("promhub:auth-changed", (event) => {
    const { user } = (event as CustomEvent<GalleryAuthDetail>).detail ?? {};
    isCreator = user?.role === "creator";
    // 담기 띠의 단추 문구가 로그인 여부에 따라 달라진다.
    syncBasket();

    /**
     * 로그인한 사람이 바뀔 때만 소속 지자체를 시작 지역으로 다시 건다.
     * 같은 사람에게 이 신호가 여러 번 와도(부팅·소셜 로그인 복귀) 그 사이에 고른 필터는 그대로 둔다.
     * ⚠️ 반대로 다른 계정으로 들어오면 반드시 갈아 끼운다 — 앞 계정의 지자체 사진이
     *    새로 들어온 사람에게 먼저 보이던 것이 이 분기가 없어서였다.
     */
    const identity = user?.id ?? null;
    if (identity === homeRegionIdentity) return;
    homeRegionIdentity = identity;

    const home = homeRegionFilter(user?.province, user?.district);
    const nextRegion = home?.region ?? ALL_REGIONS;
    const nextDistrict = home?.district ?? ALL_DISTRICTS;
    if (nextRegion === region && nextDistrict === district && !keyword) return;
    region = nextRegion;
    district = nextDistrict;
    // 앞 계정이 넣어둔 검색어가 남으면 새 지자체 사진이 그 말에 걸려 거의 나오지 않는다.
    keyword = "";
    if (search) search.value = "";
    renderDistrictChips();
    syncChips();
    void load("replace");
  });

  const body = root.querySelector<HTMLElement>(".gallery__body");
  const foot = root.querySelector<HTMLElement>(".gallery__foot");
  const progress = root.querySelector<HTMLElement>(".gallery__progress");
  const more = root.querySelector<HTMLButtonElement>(".gallery__more");
  const count = root.querySelector<HTMLElement>(".gallery__count");
  const search = root.querySelector<HTMLInputElement>(".gallery-search__input");
  const providerStateRoot = root.querySelector<HTMLElement>(".gallery__provider-state");
  if (!body || !foot || !progress || !more || !count || !search || !providerStateRoot) return;

  let photos: Photo[] = [];
  let audioGuides: AudioGuide[] = [];
  let dataMode: DataMode = "photo";
  let region = ALL_REGIONS;
  /** 고른 시/군/구. 시/도를 바꾸면 비운다 — 지난 시/도의 시/군/구가 남으면 없는 조합이 만들어진다. */
  let district = ALL_DISTRICTS;
  /**
   * 소속 지자체를 마지막으로 적용한 사람. 로그아웃 상태는 null, 아직 모르는 상태는 undefined다.
   * 같은 사람이면 필터를 건드리지 않고, 사람이 바뀌면 새 소속으로 갈아 끼우는 기준이 된다.
   */
  let homeRegionIdentity: string | null | undefined;
  let keyword = "";
  let page = 1;
  let totalPages = 1;
  let totalItems = 0;
  let tourismConfig: TourismDataConfig | undefined;
  let controller: AbortController | undefined;
  let searchTimer = 0;
  /** 그리드를 그릴 때 쓴 컨테이너 폭. 폭이 그대로면 앞쪽 행을 다시 그리지 않아도 된다. */
  let renderedWidth = 0;
  /**
   * 방금 불러온 쪽을 붙이기 직전의 장수.
   * 원본이 사라진 사진을 걷어낸 뒤 이 값 그대로면, 그 쪽에서 건진 것이 하나도 없다는 뜻이다.
   */
  let photosBeforeLastPage = 0;
  /** 목록에는 있었지만 원본이 사라져 걷어낸 장수. 왜 적게 보이는지 알리는 데 쓴다. */
  let missingPhotoCount = 0;

  /** 담은 사진. 넣은 순서가 곧 컷 순서이고 첫 장이 대표가 되므로 Map으로 순서를 지킨다. */
  const basket = new Map<string, StudioPhotoSelection>();
  const checkingPhotoIds = new Set<string>();
  const basketBar = root.querySelector<HTMLElement>(".gallery-basket");
  const basketCount = root.querySelector<HTMLElement>(".gallery-basket__count");
  const basketHint = root.querySelector<HTMLElement>(".gallery-basket__hint");
  const basketGo = root.querySelector<HTMLButtonElement>(".gallery-basket__go");
  const basketClear = root.querySelector<HTMLElement>(".gallery-basket__clear");

  const syncBasket = (): void => {
    // 카드는 "더 보기"로 다시 그려지므로, 담긴 표시는 그릴 때마다 상태에서 되살린다.
    for (const button of root.querySelectorAll<HTMLButtonElement>("button[data-pick]")) {
      // 이미 홍보물에 들어 있으면 담김으로 잠근다. 다시 담아도 스튜디오가 걸러내므로 헛손질이 된다.
      const locked = studioPhotoUrls.has(button.dataset.pickUrl ?? "");
      const picked = locked || basket.has(button.dataset.pick ?? "");
      button.disabled = locked;
      button.dataset.picked = String(picked);
      button.setAttribute("aria-pressed", String(picked));
      button.textContent = picked ? "담김" : "담기";
      const title = button.getAttribute("aria-label")?.replace(/ (담기|이미 담김)$/, "") ?? "";
      button.setAttribute("aria-label", `${title} ${locked ? "이미 담김" : "담기"}`);
    }
    if (!basketBar || !basketCount || !basketGo) return;
    // 더 담으러 온 걸음이면 하나도 안 담아도 띠를 띄운다 — 담지 않고 돌아갈 길이 여기뿐이다.
    basketBar.hidden = basket.size === 0 && !addingToStudio;
    const leavingEmpty = addingToStudio && basket.size === 0;
    if (basketClear) basketClear.hidden = leavingEmpty;
    // 홍보물에 이미 들어 있는 것까지 세어야 상한에 얼마나 남았는지가 맞는다.
    basketCount.textContent = `담김 ${studioPhotoUrls.size + basket.size}/${MAX_STUDIO_PHOTOS}`;
    // 어느 사진이 대표인지 이름으로 알린다. 여기서 알아야 순서를 고칠 수 있고,
    // 스튜디오로 넘어간 뒤에는 담는 순서 말고 대표를 바꿀 방법이 없다.
    if (basketHint) {
      const [first] = basket.values();
      // 더하는 중이면 대표는 이미 홍보물에 있는 첫 장이다. 여기 첫 장은 뒤에 붙을 뿐이다.
      basketHint.textContent = leavingEmpty ? "홍보물에 사진을 더 담는 중입니다. 담을 것을 고르거나 그냥 돌아가세요."
        : !first ? ""
          : studioPhotoUrls.size > 0
            ? `담은 ${basket.size}장이 지금 홍보물 뒤에 붙습니다.`
            : `첫 장 「${first.title}」이 대표입니다. 카드뉴스는 담은 것을 모두 씁니다.`;
    }
    basketGo.textContent = leavingEmpty
      ? "담지 않고 돌아가기"
      : ctaLabel(isCreator, { picked: false, count: basket.size, inStudio: studioPhotoUrls.size }, addingToStudio);
  };

  const togglePick = (photoId: string): void => {
    if (basket.delete(photoId)) {
      syncBasket();
      return;
    }
    // 이미 홍보물에 들어 있는 것까지 세야 한다. 바구니만 세면 상한을 넘겨 담긴다.
    if (studioPhotoUrls.size + basket.size >= MAX_STUDIO_PHOTOS) {
      const room = MAX_STUDIO_PHOTOS - studioPhotoUrls.size;
      window.dispatchEvent(new CustomEvent("promhub:notice", {
        detail: {
          message: studioPhotoUrls.size > 0
            ? `홍보물에 이미 ${studioPhotoUrls.size}장이 있어 ${Math.max(room, 0)}장까지 더 담을 수 있습니다.`
            : `사진은 한 번에 ${MAX_STUDIO_PHOTOS}장까지 담을 수 있습니다.`,
        },
      }));
      return;
    }
    const photo = photos.find((item) => item.id === photoId);
    const imageUrl = photo && safeMediaUrl(photo.imageUrl);
    if (!photo || !imageUrl) {
      window.dispatchEvent(new CustomEvent("promhub:notice", {
        detail: { message: "이 사진의 원본 주소를 확인할 수 없어 담지 못했습니다." },
      }));
      return;
    }
    basket.set(photoId, {
      title: photo.title,
      region: photo.region,
      imageUrl,
      provider: "한국관광공사 관광사진 API",
    });
    syncBasket();
  };

  const sendBasketToStudio = (): void => {
    if (basket.size === 0) return;
    const picked = [...basket.values()];
    window.dispatchEvent(new CustomEvent("promhub:studio-photo-selected", { detail: { photos: picked, append: addingToStudio } }));
    forgetStudioPhotos();
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "studio" } }));
    basket.clear();
    syncBasket();
  };

  const selectedRegion = (): (typeof GALLERY_REGIONS)[number] | undefined =>
    GALLERY_REGIONS.find((entry) => entry.label === region);

  /**
   * 고른 시/도의 시/군/구 하나하나에 「이 칩을 누르면 무엇으로 찾을지」를 함께 매단다.
   *
   * 시/도 이름을 앞에 붙이는 이유: 붙이지 않으면 여러 시/도에 같은 이름이 있는
   * 구(중구·동구·서구 …)가 뒤섞인다 — 「중구」만 보내면 서울·부산·대구·인천 것이 한꺼번에 나온다.
   *
   * 합쳐진 지역(merged)은 시/군/구마다 붙일 이름이 다르다. 화면에는 한 지역이지만
   * 관광공사 자료에는 합치기 전 이름으로 남아 있어서다. 이름순으로 섞어 한 지역처럼 보이게 한다.
   */
  const districtEntries = (): Array<{ name: string; query: string }> => {
    const entry = selectedRegion();
    if (!entry) return [];
    return [
      ...entry.districts.map((name) => ({ name, query: `${entry.query} ${name}` })),
      ...(entry.merged ?? []).flatMap((part) =>
        part.districts.map((name) => ({ name, query: `${part.query} ${name}` }))),
    ].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  };

  /**
   * 합쳐진 지역의 「○○ 전체」 칩. 시/군/구 목록에 섞지 않고 앞에 세운다 —
   * 이름순으로 섞으면 광산구와 광양시 사이에 끼어 시/군/구 중 하나처럼 보인다.
   */
  const mergedAllEntries = (): Array<{ name: string; query: string }> =>
    (selectedRegion()?.merged ?? []).map((part) => ({ name: `${part.label} 전체`, query: part.query }));

  /** 검색어로 보낼 지역 이름. 시/군/구를 골랐으면 그 칩이 들고 있는 이름을 그대로 쓴다. */
  const regionQuery = (): string | undefined => {
    const entry = selectedRegion();
    if (!entry) return undefined;
    if (!district) return entry.query;
    const chosen = [...mergedAllEntries(), ...districtEntries()].find((item) => item.name === district);
    return chosen?.query ?? entry.query;
  };

  /** 안내 문구에 쓸 이름. 검색어(regionQuery)와 달리 사람이 읽는 짧은 이름을 쓴다. */
  const regionLabel = (): string => (district ? `${region} ${district}` : region);

  const query = (): { region?: string; keyword?: string } => ({
    region: regionQuery(),
    keyword: keyword || undefined,
  });

  const districtChips = root.querySelector<HTMLElement>(".gallery-chips--district");

  /**
   * 고른 시/도의 시/군/구 칩을 그린다. 시/도를 고르지 않았거나(전체)
   * 나눌 시/군/구가 없는 곳(세종)은 줄째로 감춘다 — 빈 줄만 남으면 자리만 차지한다.
   */
  const renderDistrictChips = (): void => {
    if (!districtChips) return;
    const entry = selectedRegion();
    const entries = districtEntries();
    if (!entry || entries.length === 0) {
      districtChips.hidden = true;
      districtChips.innerHTML = "";
      return;
    }
    districtChips.hidden = false;
    districtChips.innerHTML = `
          <button class="gallery-chip" type="button" data-district="${escapeHtml(ALL_DISTRICTS)}">${escapeHtml(entry.label)} 전체</button>${[...mergedAllEntries(), ...entries].map((item) => `
          <button class="gallery-chip" type="button" data-district="${escapeHtml(item.name)}">${escapeHtml(item.name)}</button>`).join("")}`;
  };

  const syncChips = (): void => {
    // 시/군/구 줄도 같은 gallery-chips 클래스를 쓰므로 그 줄은 빼고 고른다.
    for (const chip of root.querySelectorAll<HTMLElement>(".gallery-chips:not(.gallery-chips--district) > .gallery-chip")) {
      const active = chip.dataset.region === region;
      chip.dataset.active = String(active);
      chip.setAttribute("aria-pressed", String(active));
    }
    for (const chip of root.querySelectorAll<HTMLElement>(".gallery-chips--district > .gallery-chip")) {
      const active = (chip.dataset.district ?? "") === district;
      chip.dataset.active = String(active);
      chip.setAttribute("aria-pressed", String(active));
    }
  };

  const syncTabs = (): void => {
    for (const tab of root.querySelectorAll<HTMLElement>(".gallery-tab")) {
      const active = tab.dataset.mode === dataMode;
      tab.dataset.active = String(active);
      tab.setAttribute("aria-selected", String(active));
    }
  };

  const renderBody = (mode: LoadMode): void => {
    const itemCount = dataMode === "photo" ? photos.length : audioGuides.length;
    if (itemCount === 0) {
      body.innerHTML = emptyState(regionLabel(), keyword, dataMode);
      renderedWidth = 0;
      return;
    }

    if (dataMode === "audio") {
      body.innerHTML = audioGuideList(audioGuides);
      renderedWidth = body.clientWidth;
      return;
    }

    const width = body.clientWidth;
    const rows = layoutRows(photos, width);
    const grid = body.querySelector<HTMLElement>(".gallery-grid");

    // 행 나누기는 앞에서부터 훑는 방식이라, 사진이 뒤에 붙어도 마지막 행을 뺀 앞쪽은 그대로다.
    // 그래서 더 보기는 이미 그려진 행을 두고 마지막 행부터만 다시 그린다.
    if (mode === "append" && grid && grid.childElementCount > 0 && width === renderedWidth) {
      const keep = grid.childElementCount - 1;
      grid.lastElementChild?.remove();
      grid.insertAdjacentHTML("beforeend", rows.slice(keep).map(galleryRow).join(""));
    } else {
      body.innerHTML = `<div class="gallery-grid">${rows.map(galleryRow).join("")}</div>`;
    }

    renderedWidth = width;
    // 카드는 새로 그려질 때 담기 단추가 초기 상태로 나오므로 담긴 표시를 다시 입힌다.
    syncBasket();
  };

  const renderFoot = (message?: string): void => {
    more.disabled = false;
    more.textContent = message ? "다시 시도" : `${dataMode === "photo" ? "사진" : "오디오"} 더 불러오기`;
    more.hidden = !message && page >= totalPages;
    const loaded = dataMode === "photo" ? photos.length : audioGuides.length;
    /**
     * 걷어낸 것이 있으면 「몇 장이 남았는지」가 아니라 「왜 적은지」를 말한다.
     *
     * 관광공사가 사진 파일을 내렸는데 목록에는 그대로 남겨 두는 일이 있다. 그러면 목록 수는
     * 뜻을 잃는다 — 71장이라고 하지만 63장은 열리지 않는다. 그 상태에서 「8 OF 71」 이라고만 하면
     * 나머지 63장이 아직 안 불러온 것처럼 읽혀서, 더 눌러도 나오지 않는 이유를 알 수 없다.
     * 걷어낼 것이 없으면 원래대로 남은 수를 알린다 — 더 불러올 것이 얼마인지가 그때는 쓸모 있다.
     */
    const dropped = dataMode === "photo" ? missingPhotoCount : 0;
    progress.textContent = message ?? (dropped > 0
      ? `사진 ${loaded}장 · 원본이 없어진 ${dropped}장은 뺐습니다`
      : `${loaded} OF ${totalItems}`);
    progress.dataset.error = message ? "true" : "false";
    foot.hidden = loaded === 0;

    count.hidden = loaded === 0;
    count.innerHTML = `${dataMode === "photo" ? "사진" : "오디오"} <strong>${totalItems.toLocaleString("ko-KR")}</strong>${dataMode === "photo" ? "장" : "개"}`;
  };

  const load = async (mode: LoadMode): Promise<void> => {
    // 칩을 빠르게 연달아 누르면 늦게 온 응답이 화면을 덮을 수 있어 이전 요청을 끊는다.
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    const target = mode === "append" ? page + 1 : 1;

    if (mode === "replace") {
      photos = [];
      audioGuides = [];
      missingPhotoCount = 0;
      body.innerHTML = skeletonState(dataMode);
      foot.hidden = true;
      count.hidden = true;
    } else {
      // 이미 그려진 그리드는 그대로 두고 버튼만 로딩 상태로 바꾼다.
      more.disabled = true;
      more.textContent = "불러오는 중…";
    }

    try {
      if (dataMode === "photo") {
        const photoPage = await fetchPhotos(target, query(), signal);
        await fillMissingSizes(photoPage.photos);
        if (signal.aborted) return;
        photosBeforeLastPage = mode === "append" ? photos.length : 0;
        photos = mode === "append" ? [...photos, ...photoPage.photos] : photoPage.photos;
        page = photoPage.page;
        totalPages = photoPage.totalPages;
        totalItems = photoPage.totalItems;
      } else {
        const audioPage = await fetchAudioGuides(target, query(), signal);
        if (signal.aborted) return;
        audioGuides = mode === "append" ? [...audioGuides, ...audioPage.audioGuides] : audioPage.audioGuides;
        page = audioPage.page;
        totalPages = audioPage.totalPages;
        totalItems = audioPage.totalItems;
      }
      renderBody(mode);
      renderFoot();
    } catch (error) {
      if (signal.aborted) return;
      // 더 보기가 실패했을 때 이미 본 사진까지 지우면 손해다. 그리드는 두고 버튼 쪽에만 알린다.
      if (mode === "append") {
        renderFoot(error instanceof Error ? error.message : "사진을 더 불러오지 못했습니다.");
        return;
      }
      body.innerHTML = errorState(error, dataMode);
      foot.hidden = true;
      count.hidden = true;
    }
  };

  const photoCards = (photoId: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(".gallery-photo")]
    .filter((card) => card.dataset.photoCardId === photoId);

  const showPhotoFailure = (photoId: string, message: string): void => {
    for (const card of photoCards(photoId)) {
      card.dataset.photoState = "error";
      const placeholder = card.querySelector<HTMLElement>(".gallery-photo__placeholder");
      if (!placeholder) continue;
      placeholder.dataset.kind = "error";
      placeholder.setAttribute("role", "alert");
      placeholder.textContent = message;
    }
  };

  const hideMissingPhoto = (photoId: string): void => {
    photos = photos.filter((photo) => photo.id !== photoId);
    missingPhotoCount += 1;
    basket.delete(photoId);
    for (const card of photoCards(photoId)) {
      const row = card.closest<HTMLElement>(".gallery-row");
      card.remove();
      if (row && !row.querySelector(".gallery-photo")) row.remove();
    }
    syncBasket();
    renderFoot();

    // 방금 불러온 쪽에서 한 장이라도 건졌으면 화면에 보탤 것이 있으니 그대로 둔다.
    //
    // ⚠️ 예전에는 「화면에 한 장도 안 남았을 때」만 이어서 불러왔다. 그러면 앞쪽에서 한 장이라도
    // 건진 뒤로는 영영 걸리지 않아, 「더 불러오기」를 눌러도 새로 온 것이 전부 사라진 사진이면
    // 아무 일도 일어나지 않았다. 관광공사 목록에는 있는데 원본이 없는 사진이 지역에 따라 아주 많다
    // (광주 서구는 71장 중 63장이 그렇다). 그래서 「이번 쪽에서 건진 것」으로 따진다.
    if (photos.length > photosBeforeLastPage) return;

    if (page < totalPages) {
      // 한 장도 없을 때만 그리드를 비운다. 앞쪽에서 건진 것이 있으면 그대로 두고 뒤에 잇는다.
      if (photos.length === 0) {
        body.innerHTML = skeletonState("photo");
        renderedWidth = 0;
      }
      void load("append");
      return;
    }
    if (photos.length === 0) renderBody("replace");
  };

  /**
   * 브라우저의 image error에는 HTTP 상태가 없으므로 서버가 관광공사 원본 상태만 확인한다.
   * 404는 목록에서 제거하고, 그 밖의 실패는 카드 자리에 안내한다.
   * error는 버블링하지 않아 캡처 단계에서 받는다.
   */
  root.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.classList.contains("gallery-photo__image")) return;
    const card = image.closest<HTMLElement>(".gallery-photo");
    const photoId = card?.dataset.photoCardId;
    const imageUrl = safeMediaUrl(image.currentSrc || image.src);
    if (!card || !photoId || !imageUrl) return;

    const placeholder = document.createElement("span");
    placeholder.className = "gallery-photo__placeholder";
    placeholder.dataset.kind = "checking";
    placeholder.setAttribute("role", "status");
    placeholder.textContent = "이미지 상태를 확인하는 중…";
    image.replaceWith(placeholder);
    if (checkingPhotoIds.has(photoId)) return;
    checkingPhotoIds.add(photoId);

    void fetchTourismPhotoStatus(imageUrl)
      .then((result) => {
        if (!root.isConnected || photoCards(photoId).length === 0) return;
        if (result.status === "missing" && result.statusCode === 404) {
          hideMissingPhoto(photoId);
          return;
        }
        const suffix = result.status === "error" && result.statusCode
          ? ` (${result.statusCode})`
          : "";
        showPhotoFailure(photoId, `이미지를 불러오지 못했습니다${suffix}.`);
      })
      .catch(() => {
        if (root.isConnected && photoCards(photoId).length > 0) {
          showPhotoFailure(photoId, "이미지를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        }
      })
      .finally(() => checkingPhotoIds.delete(photoId));
  }, true);

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    // <html>에도 data-screen이 붙어 있어 selector를 button으로 좁힌다. 안 그러면 모든 클릭이 여기서 끝난다.
    const screen = target.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
      return;
    }

    const nextRegion = target.closest<HTMLElement>("button[data-region]")?.dataset.region;
    if (nextRegion) {
      if (nextRegion === region) return;
      region = nextRegion;
      // 시/도가 바뀌면 지난 시/군/구는 그 안에 없다. 함께 비우지 않으면 없는 조합이 만들어진다.
      district = ALL_DISTRICTS;
      renderDistrictChips();
      syncChips();
      void load("replace");
      return;
    }

    const districtButton = target.closest<HTMLElement>("button[data-district]");
    if (districtButton) {
      const nextDistrict = districtButton.dataset.district ?? ALL_DISTRICTS;
      if (nextDistrict === district) return;
      district = nextDistrict;
      syncChips();
      void load("replace");
      return;
    }

    const nextMode = target.closest<HTMLElement>("button[data-mode]")?.dataset.mode;
    if ((nextMode === "photo" || nextMode === "audio") && nextMode !== dataMode) {
      dataMode = nextMode;
      syncTabs();
      void load("replace");
      return;
    }

    // 담기는 사진 분기보다 앞에 둔다. 담기 단추가 카드 안에 있어 뒤에 두면 상세가 먼저 열린다.
    const pickId = target.closest<HTMLElement>("button[data-pick]")?.dataset.pick;
    if (pickId) {
      togglePick(pickId);
      return;
    }

    const basketAction = target.closest<HTMLElement>("button[data-basket]")?.dataset.basket;
    if (basketAction === "clear") {
      basket.clear();
      syncBasket();
      return;
    }
    if (basketAction === "go") {
      // 하나도 안 담았으면 보낼 것이 없다. 잠금만 풀고 만들던 자리로 되돌아간다.
      if (addingToStudio && basket.size === 0) {
        forgetStudioPhotos();
        syncBasket();
        window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "studio" } }));
        return;
      }
      sendBasketToStudio();
      return;
    }

    const action = target.closest<HTMLElement>("button[data-action]")?.dataset.action;
    if (action === "more") {
      void load("append");
      return;
    }
    if (action === "retry") {
      void load("replace");
      return;
    }
    if (action === "reset") {
      region = ALL_REGIONS;
      district = ALL_DISTRICTS;
      keyword = "";
      search.value = "";
      renderDistrictChips();
      syncChips();
      void load("replace");
      return;
    }

    // 사진 클릭은 맨 뒤에 둔다. 위의 버튼 분기가 먼저 걸러져 칩·탭이 오탐되지 않는다.
    // "더 보기"로 쌓인 photos 전체에서 찾으므로 2페이지 이후 사진도 올바로 열린다.
    const photoId = target.closest<HTMLElement>("[data-photo-id]")?.dataset.photoId;
    if (photoId) {
      const photo = photos.find((item) => item.id === photoId);
      if (photo) {
        const pickState = (): PickState => ({
          picked: basket.has(photo.id),
          count: basket.size,
          firstTitle: [...basket.values()][0]?.title,
          inStudio: studioPhotoUrls.size,
        });
        openPhotoDialog(photo, pickState(), () => {
          togglePick(photo.id);
          return pickState();
        }, sendBasketToStudio, tourismConfig);
      }
    }
  });

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("gallery-search__input")) return;
    keyword = target.value.trim();
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void load("replace"), SEARCH_DEBOUNCE_MS);
  });

  root.addEventListener("submit", (event) => {
    event.preventDefault();
    window.clearTimeout(searchTimer);
    keyword = search.value.trim();
    void load("replace");
  });

  // 폭이 바뀌면 행 높이를 다시 계산해야 한다. 사진은 그대로라 다시 불러오지는 않는다.
  new ResizeObserver(() => {
    if (dataMode !== "photo" || photos.length === 0 || body.clientWidth === renderedWidth) return;
    renderBody("replace");
  }).observe(body);

  void fetchTourismDataConfig()
    .then((config) => {
      tourismConfig = config;
      providerStateRoot.innerHTML = providerState(config);
    })
    .catch(() => { providerStateRoot.innerHTML = providerState(undefined); });
  void load("replace");
}
