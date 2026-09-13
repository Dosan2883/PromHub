import {
  deleteStoredApiKey,
  fetchStoredApiKeys,
  fetchStudioConfig,
  fetchVideoStatus,
  generateCopy,
  generateImages,
  lookupModels,
  publishGeneratedPost,
  queueVideo,
  saveGeneratedPost,
  storeApiKeyOnServer,
  storeAttributedImage,
  type StoredApiKeySlot,
} from "./content-studio-api";
// 담당자의 지자체를 문구 브리프에 실어 보낸다 — 서버가 장소 이름을 찾을 범위로 쓴다.
import { getCurrentUser } from "../auth/auth-state";
import { createFabricCardNewsEditor } from "./fabric-card-news-editor";
import {
  cropPositionFactor,
  cropRect,
  type CardNewsCropAnchor,
  type CardNewsCropPosition,
} from "./card-news-crop";
// 고른 모델의 저장·무효화는 공용 모듈이 맡는다 — 작업 홈도 같은 규칙을 써야 하기
// 때문이다. feature 간 직접 import 금지의 예외이고 AGENTS.md 에 적어 뒀다.
import { dropKeyScopedModel, loadStoredModel, pickStoredModel, storeModel } from "../model-catalog/model-store";
import type { ModelSlot, StoredModel } from "../model-catalog/types";
import { videoReadiness } from "./video-readiness";
import { loadStudioDraft, removeStudioDraft, saveStudioDraft } from "./content-studio-draft-store";
import type {
  CardNewsProvider,
  ContentBrief,
  GeneratedCopy,
  PostImageSource,
  PublishResult,
  ProviderStatus,
  RenderStatus,
  StudioConfig,
  StudioDraftSnapshot,
  StudioPhotoSelection,
} from "./types";

/** 화면 상단 4단계 표시. 각 단계의 상태는 draft / imageUrl / video 유무에서 파생된다. */
/**
 * ⚠️ 셋째 칸은 「검수」였다. 검수는 품질 검사를 뜻해 규격에 맞는지 재는 말인데,
 *    그 자리에서 하는 일은 나온 글을 읽고 고치는 것이라 「검토」로 바꿨다.
 * ⚠️ 홈 화면의 제작 흐름과 랜딩 요약에는 아직 「검수」가 남아 있다(home.ts · landing.ts).
 *    그쪽은 시안이 문구를 못박은 자리라 함께 바꾸려면 시안부터 손봐야 한다.
 */
const STEP_NAMES = ["주제 입력", "생성", "검토", "배포"];

/**
 * 문구 생성 제공자의 표시명. 모델명은 이 아래에 따로 나오므로 여기는 회사명을 쓴다.
 * 피드의 출처 배지(post-feed.ts의 COPY_PROVIDER_LABELS)와 같은 값이어야 한다.
 * 기능 간 직접 import를 하지 않는 규칙이라 각자 두되 값만 맞춘다.
 */
const PROVIDER_LABELS: Record<ContentBrief["provider"], string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

const CARD_PROVIDER_LABELS: Record<CardNewsProvider, string> = {
  pollinations: "Pollinations.ai",
  openai: "OpenAI",
  gemini: "Gemini",
};

type StepState = "done" | "current" | "pending";

/** 진행 중인 작업. 스텝과 상태 배지를 함께 움직이기 위한 UI 전용 값이다. */
type BusyKind = "" | "copy" | "image" | "video";

/** 숏폼 폴링 주기와 최대 횟수. 경과 시간 표시가 이 값에서 파생되므로 함께 관리한다. */
const RENDER_POLL_INTERVAL_MS = 4_000;
const RENDER_MAX_POLLS = 45;

/** 우측 패널이 보여 줄 단계. 저장이 끝나면 publish로 넘어간다. */
type Phase = "empty" | "review" | "publish";

type ChannelAsset = "feed" | "image" | "video";

/** 크롭으로 잘려 나가는 축. none이면 위치 조정이 의미가 없어 UI를 감춘다. */
type CropAxis = "none" | "horizontal" | "vertical";

type CropAnchor = CardNewsCropAnchor;
type CropPosition = CardNewsCropPosition;

type Channel = {
  id: string;
  name: string;
  note: string;
  asset: ChannelAsset;
  /** auto는 자체 피드, social은 연결 계정 API 게시, manual은 파일을 받아 직접 올리는 채널. */
  mode: "auto" | "social" | "manual";
  /** 목표 규격. 자체 피드는 원본 그대로라 규격이 없다. */
  size?: { width: number; height: number };
  defaultSelected: boolean;
};

const CHANNELS: Channel[] = [
  {
    id: "promhub",
    name: "자체 피드",
    note: "PromHub 홍보물 피드에 원본 규격 그대로 올라갑니다",
    asset: "feed",
    mode: "auto",
    defaultSelected: true,
  },
  {
    id: "instagram-feed",
    name: "인스타그램 피드",
    note: "연결한 전문 계정에 이미지 + 문구 게시",
    asset: "image",
    mode: "social",
    size: { width: 1080, height: 1080 },
    defaultSelected: true,
  },
  {
    id: "instagram-story",
    name: "인스타그램 스토리",
    note: "연결한 비즈니스 계정에 세로 이미지 게시",
    asset: "image",
    mode: "social",
    size: { width: 1080, height: 1920 },
    defaultSelected: true,
  },
  {
    id: "shortform",
    name: "유튜브 쇼츠",
    note: "연결한 YouTube 채널에 완성본 MP4 게시",
    asset: "video",
    mode: "social",
    size: { width: 1080, height: 1920 },
    defaultSelected: true,
  },
  {
    id: "facebook",
    name: "페이스북",
    note: "연결한 페이지에 가로 이미지 + 본문 게시",
    asset: "image",
    mode: "social",
    size: { width: 1200, height: 630 },
    defaultSelected: true,
  },
  {
    id: "kakao",
    name: "카카오톡 채널",
    note: "정사각 이미지 + 짧은 문구",
    asset: "image",
    mode: "manual",
    size: { width: 800, height: 800 },
    defaultSelected: false,
  },
  {
    id: "youtube",
    name: "유튜브 커뮤니티",
    note: "정사각 이미지 + 문구",
    asset: "image",
    mode: "manual",
    size: { width: 1080, height: 1080 },
    defaultSelected: false,
  },
  {
    id: "x",
    name: "X · 트위터",
    note: "연결한 계정에 본문 자동 게시 · 이미지는 제외",
    asset: "image",
    mode: "social",
    size: { width: 1600, height: 900 },
    defaultSelected: true,
  },
];

const CROP_LABELS: Record<CropAxis, string> = {
  none: "CROP · 원본과 동일",
  horizontal: "CROP · 좌우 잘림",
  vertical: "CROP · 위아래 잘림",
};

/**
 * 「세로 규격이라」처럼 틀 모양으로 설명하면 잘리는 방향을 반대로 읽는다 —
 * 세로로 긴 틀에서 잘려 나가는 것은 좌우인데, 읽는 사람은 위아래로 받아들인다.
 * 무슨 일이 일어나는지만 적고, 바로 아래 단추(좌·가운데·우)와 같은 방향을 가리키게 한다.
 */
const CROP_NOTES: Record<CropAxis, string> = {
  none: "원본 비율과 같아 크롭 없이 그대로 씁니다.",
  horizontal: "원본의 좌우를 잘라 규격에 맞춥니다.",
  vertical: "원본의 위아래를 잘라 규격에 맞춥니다.",
};

const ANCHOR_LABELS: Record<CropAxis, Record<CropAnchor, string>> = {
  none: { start: "", center: "", end: "" },
  horizontal: { start: "좌", center: "가운데", end: "우" },
  vertical: { start: "위", center: "가운데", end: "아래" },
};

const ANCHORS: CropAnchor[] = ["start", "center", "end"];
/** 이 배율을 넘으면 확대 저장으로 보고 경고한다. */
const UPSCALE_THRESHOLD = 1.1;

function upscaleWarning(factor: number): string {
  return `원본보다 약 ${Math.round((factor - 1) * 100)}% 확대 저장됩니다. 화질이 다소 떨어질 수 있습니다.`;
}
const VIDEO_CROP_NOTE = "영상은 렌더링 규격 그대로 내려받습니다.";
const FEED_CROP_NOTE = "크롭 없음 · API 게시";

/**
 * 출처를 새길 자리. 어느 모서리에 붙일지와 글자 크기를 함께 정한다.
 * 숏폼은 자막이 가운데 아래를 넓게 덮으므로 그 아래 왼쪽에 작게 둔다.
 */
export type AttributionPlacement = {
  corner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** 캔버스 너비 대비 글자 크기. */
  scale?: number;
  /** 모서리에서 띄울 여백. 캔버스 크기 대비 비율이며, 없으면 글자 크기에 맞춘 좁은 여백을 쓴다. */
  inset?: number;
};

const DEFAULT_ATTRIBUTION: AttributionPlacement = { corner: "bottom-right" };
/**
 * 숏폼용 자리. 렌더가 확대하며 가장자리를 먹으므로 모서리에서 안쪽으로 들인다.
 * 확대량은 공식 문서에 없어 zoomInSlow가 1.1배라는 것도 확실하지 않다.
 * 마지막 프레임까지 출처가 남아야 하므로, 문서에 나온 가장 센 확대(1.3배)에서도
 * 살아남는 값으로 둔다. 1.3배면 가로세로 각 11.5%가 잘린다.
 */
const SHORT_FORM_ATTRIBUTION: AttributionPlacement = { corner: "top-right", inset: 0.14 };

/**
 * 영상 한 편에 넣을 수 있는 사진 수. 서버도 같은 수로 막는다.
 * 더 넣으면 한 장이 스치는 시간이 짧아져 어디를 봤는지 남지 않는다.
 */
const MAX_VIDEO_CUTS = 5;

/**
 * 한 홍보물에 담을 수 있는 관광 사진 수. 사진첩의 상한(gallery.ts 의 MAX_STUDIO_PHOTOS)과 같다.
 * 여기서 더 담을 수 있게 되면서 이 쪽에서도 세어야 한다 — 사진첩만 막으면 더하기로 넘길 수 있다.
 */
const MAX_STUDIO_PHOTOS = 10;

/** 사진 한 장이 화면에 머무는 시간과 영상 길이의 바닥. 서버의 계산과 같아야 안내가 맞다. */
const VIDEO_SECONDS_PER_CUT = 5;
const VIDEO_MINIMUM_SECONDS = 15;

/**
 * 크롭은 원본 우하단을 잘라내기도 해서 관광공사 워터마크가 남는다는 보장이 없다.
 * 본문 끝의 출처는 이미지만 따로 퍼갈 때 함께 가지 않으므로, 내려받는 그림에도 출처를 새긴다.
 */
function drawSourceAttribution(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  placement: AttributionPlacement = DEFAULT_ATTRIBUTION,
): void {
  const label = "한국관광공사";
  const fontSize = Math.max(10, Math.round(canvas.width * (placement.scale ?? 0.035)));
  const paddingX = Math.round(fontSize * 0.6);
  const paddingY = Math.round(fontSize * 0.45);
  const marginX = placement.inset ? Math.round(canvas.width * placement.inset) : Math.round(fontSize * 0.6);
  const marginY = placement.inset ? Math.round(canvas.height * placement.inset) : Math.round(fontSize * 0.6);
  context.font = `600 ${fontSize}px sans-serif`;
  const boxWidth = context.measureText(label).width + paddingX * 2;
  const boxHeight = fontSize + paddingY * 2;
  const x = placement.corner.endsWith("left") ? marginX : canvas.width - boxWidth - marginX;
  const y = placement.corner.startsWith("top") ? marginY : canvas.height - boxHeight - marginY;
  context.fillStyle = "rgba(0, 0, 0, 0.55)";
  context.fillRect(x, y, boxWidth, boxHeight);
  context.fillStyle = "#ffffff";
  context.textBaseline = "middle";
  context.fillText(label, x + paddingX, y + boxHeight / 2);
}

function drawCrop(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  target: { width: number; height: number },
  position: CropPosition,
  withAttribution: boolean,
  placement: AttributionPlacement = DEFAULT_ATTRIBUTION,
): void {
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d");
  if (!context) return;
  const rect = cropRect({ width: image.naturalWidth, height: image.naturalHeight }, target, position);
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, target.width, target.height);
  if (withAttribution) drawSourceAttribution(context, canvas, placement);
}

/** 미리보기 캔버스는 화면 크기에 맞춰 줄여 그린다. */
function previewSize(size: { width: number; height: number }): { width: number; height: number } {
  const scale = Math.min(1, 420 / Math.max(size.width, size.height));
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

function triggerDownload(url: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noreferrer";
  document.body.append(link);
  link.click();
  link.remove();
}

/** Shotstack이 돌려주는 status 값을 진행 단계로 옮긴 목록. */
const RENDER_STAGES = [
  { id: "queued", name: "대기열 등록" },
  { id: "fetching", name: "소스 수집" },
  { id: "rendering", name: "장면 렌더링" },
  { id: "saving", name: "파일 저장" },
];

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function fieldValue(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

/**
 * 이미지 출처 문구. 검수 캡션과 배포 요약이 같은 문장을 쓰도록 한 곳에서만 만든다.
 * "API 원본 사진"으로 시작하면 provider 값("한국관광공사 관광사진 API") 뒤에서 API가 겹친다.
 * provider는 gallery가 보내고 서버 저장에도 쓰이는 값이라 건드리지 않고 접두어만 줄였다.
 */
function imageSourceLabel(source: PostImageSource): string {
  return source.kind === "tourism-api"
    ? `원본 사진 · ${source.provider}${source.location ? ` · ${source.location}` : ""}`
    : `AI 생성 이미지 · ${source.provider}`;
}

/**
 * 「확실한 정보」에 받을 글자 수.
 *
 * ⚠️ 서버가 프롬프트에 넣을 때 자르는 길이와 **같아야 한다** —
 *    `server/features/content-studio/providers/copy-schema.ts` 의 `OVERVIEW_LIMIT`.
 *    여기가 더 크면 넘친 만큼이 **말없이 잘려**, 담당자는 적어 넣은 줄 아는 사실이 AI 에게 안 간다
 *    (실측: 국가유산청 설명문을 붙여 넣으면 500자를 쉽게 넘긴다).
 * ⚠️ 기능 간 직접 import 를 하지 않는 규칙이라 두 벌로 둔다 —
 *    갈라지는 것은 `scripts/verify/labels.ts` 6절이 막는다(40절의 「검사로 세우는 것」).
 */
const KNOWN_FACTS_LIMIT = 500;

/**
 * 워터마크는 내려받는 그림·SNS 자산·숏폼에 모두 새겨 나가지만, 글에도 한 줄 남긴다.
 * 캔버스가 막혀 원본을 그대로 내려받는 길이 있고, 사진과 글을 각자 올리는 채널에서는
 * 캡션에 출처가 있어야 어느 쪽으로 쓰이든 표기가 따라간다.
 *
 * ⚠️ 자료 출처(「확실한 정보」를 어디서 가져왔는지)도 같은 자리에 붙인다. 국가유산청처럼
 *    공공기관이 낸 설명문은 공공누리 제1유형이 많고 **출처 표시가 이용 조건**이다.
 * ⚠️ 사진 출처와 **줄을 나눈다.** 둘은 다른 것이고, 사진 없이 글만 만드는 길이 있다.
 */
/**
 * 담은 사진의 출처 문구. 제공자 이름과 촬영지를 잇는다.
 *
 * ⚠️ **본문에 붙일 때와 출처 칸에 미리 보여줄 때가 같은 문구여야 한다.** 두 벌로 적으면
 *    담당자가 칸에서 본 것과 글에 실제로 붙는 것이 어긋난다 — 그래서 여기 한 벌만 둔다.
 */
function photoSourceText(sources: (PostImageSource | undefined)[]): string {
  // 담은 사진이 여러 곳이면 모두 적는다. 첫 곳만 적으면 글에 나온 다른 곳의 출처가 빠진다.
  // 같은 곳을 여러 장 담는 일이 흔하므로 겹치는 지역은 한 번만 적는다.
  const tourism = sources.filter((item) => item?.kind === "tourism-api");
  const provider = tourism[0]?.provider;
  if (!provider) return "";
  const places = [...new Set(tourism.map((item) => item?.location).filter((value): value is string => Boolean(value)))];
  // 지역명 자체에 쉼표가 들어 있는 자료가 있다("… 순천시 낙안면, 낙안읍성").
  // 쉼표로 이으면 그 쉼표와 섞여 한 곳이 두 곳처럼 읽히므로 가운뎃점으로 나눈다.
  return `${provider}${places.length ? ` · ${places.join(" · ")}` : ""}`;
}

function withSourceAttribution(
  text: string,
  sources: (PostImageSource | undefined)[],
  factSource?: string,
): string {
  const lines: string[] = [];
  const photo = photoSourceText(sources);
  if (photo) lines.push(`(사진 출처: ${photo})`);
  // ⚠️ 담당자가 적은 그대로 붙인다. 주소인지 기관 이름인지 가리지 않는다 —
  //    「국가유산청」만 적는 것도, 주소까지 붙이는 것도 모두 옳은 표기다.
  const fact = factSource?.trim();
  if (fact) lines.push(`(자료 출처: ${fact})`);
  return lines.length ? `${text}\n\n${lines.join("\n")}` : text;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "요청 중 알 수 없는 오류가 발생했습니다.";
}

/**
 * 서버가 준 미디어 주소를 화면에 걸기 전에 검증한다.
 * feature 간 직접 import를 하지 않는 규칙이라 post-feed의 같은 함수와 별개로 둔다.
 */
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

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function setStatus(element: HTMLElement, message: string, kind: "info" | "success" | "error" = "info"): void {
  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = false;
}

/** 「외 N장」. 한 장이면 붙이지 않아 기존 1장 경로의 문구가 그대로 남는다. */
function withExtraCount(text: string, total: number): string {
  return total > 1 ? `${text} 외 ${total - 1}장` : text;
}

/** 카드뉴스 상태줄 문구. 지역이 여럿이면 「외 N곳」으로 줄인다. */
function photoSourceLabel(photos: StudioPhotoSelection[]): string {
  const first = photos[0];
  if (!first) return "";
  const regions = new Set(photos.map((photo) => photo.region).filter(Boolean));
  const region = regions.size > 1 ? `${first.region} 외 ${regions.size - 1}곳` : first.region;
  const count = photos.length > 1 ? ` ${photos.length}장` : "";
  return region ? `${first.provider} 원본 사진${count} · ${region}` : `${first.provider} 원본 사진${count}`;
}

function isCopyProvider(value: string): value is ContentBrief["provider"] {
  return value === "gemini" || value === "openai" || value === "anthropic";
}

function isCardNewsProvider(value: string): value is CardNewsProvider {
  return value === "pollinations" || value === "openai" || value === "gemini";
}


/**
 * 계정에 맡겨 둔 키가 있는 자리. 화면이 「설정됨」을 그리고, 목록을 다시 받을 때
 * 「키 없이 조회해도 되는가」를 이걸로 정한다.
 *
 * ⚠️ 키 자체는 담지 않는다 — 서버가 돌려주지 않으므로 담을 수도 없다.
 * 담을 수 있게 만들지도 말 것. 그 순간 키가 다시 브라우저로 내려온다.
 */
const storedKeySlots = new Map<StoredApiKeySlot, { provider: string; hint: string }>();

/**
 * 맡긴 키가 바뀌었다고 알린다 — 마이페이지의 「AI 키」 탭이 받아 다시 읽는다.
 *
 * ⚠️ **양쪽이 같은 자리를 고친다.** 저쪽에서 바꾸면 이 화면이 받고, 이 화면에서 바꾸면
 *    저쪽이 받는다. `source` 를 실어 **제가 보낸 것은 안 받는다** — 안 그러면 바꿀 때마다
 *    쓸데없이 한 번 더 받아 온다.
 * ⚠️ 모듈 수준에 둔다. 키를 맡기는 자리가 mount 안팎에 걸쳐 있다(runModelLookup 은 밖이다).
 */
function announceKeyChange(): void {
  window.dispatchEvent(new CustomEvent("promhub:api-keys-changed", { detail: { source: "studio" } }));
}


/**
 * 브라우저에 남아 있던 옛 키를 전부 지운다.
 *
 * ⚠️ API 키는 이제 세 자리 모두 계정마다 서버가 맡는다(api-key-store.ts). 예전에는 여기 두었는데,
 * 그러면 키가 **계정이 아니라 브라우저**에 붙어 한 컴퓨터를 나눠 쓰면 계정을 바꿔도
 * 앞사람 키가 그대로 남았다. 옮긴 뒤에도 남겨 두면 그 문제가 그대로라 지운다.
 *
 * ⚠️ 이름을 하나씩 짚지 않고 앞머리로 훑는다 — 숏폼은 제공자마다 이름이 갈려
 * (`promhub:shortFormApiKey:shotstack`) 짚어서 지우면 안 쓰는 제공자 것이 남는다.
 */
function forgetBrowserApiKeys(): void {
  try {
    const stale = Object.keys(window.localStorage)
      .filter((name) => /^promhub:(copy|cardNews|shortForm)ApiKey:/.test(name));
    for (const name of stale) window.localStorage.removeItem(name);
  } catch {
    // 저장소가 막혀 있으면 애초에 남은 것도 없다.
  }
}

/**
 * 저장값을 목록에서 고른다. **없으면 고르지 않는다** — 목록은 서버가 줄 때마다 달라지고,
 * `select.value = 없는값` 은 조용히 빈 문자열이 된다. 못 고르면 저장값을 버린다.
 *
 * ⚠️ 판정은 `model-catalog` 가 한다. 여기 남은 것은 `<select>` 를 아는 부분뿐이다 —
 * 옵션에서 값을 꺼내 넘기고, 판정이 끝난 값을 대입한다. 25절 「계산은 공유, 표현은 분리」.
 */
function applyStoredModel(
  select: HTMLSelectElement,
  slot: ModelSlot,
  scope: StoredModel["scope"],
): StoredModel | undefined {
  const saved = pickStoredModel(slot, scope, [...select.options].map((option) => option.value));
  if (saved) select.value = saved.model;
  return saved;
}

/** 키를 넣고 "모델 확인"을 누르면 제공자를 자동 판별하고 그 계정이 실제 쓸 수 있는 모델 목록을 불러온다. */
async function runModelLookup(
  scope: "copy" | "cardNews",
  apiKey: string,
  elements: {
    select: HTMLSelectElement;
    selectWrap: HTMLElement;
    status: HTMLElement;
    providerLabel: HTMLElement;
    checkButton: HTMLButtonElement;
  },
  labelMap: Record<string, string>,
): Promise<{ provider: string; model: string } | undefined> {
  const { select, selectWrap, status, providerLabel, checkButton } = elements;
  // 키를 새로 치지 않았어도 맡겨 둔 것이 있으면 그것으로 조회한다(서버가 대신 꺼내 쓴다).
  const useStored = !apiKey && storedKeySlots.has(scope);
  if (!apiKey && !useStored) {
    setStatus(status, "API 키를 입력해 주세요.", "error");
    return undefined;
  }
  checkButton.disabled = true;
  setStatus(status, "모델을 확인하고 있습니다…");
  try {
    const result = await lookupModels(scope, useStored ? undefined : apiKey);
    const providerName = labelMap[result.provider] ?? result.provider;
    select.innerHTML = result.models
      .map((model) => `<option value="${escapeHtml(model.id)}">${escapeHtml(model.label)}</option>`)
      .join("");
    selectWrap.hidden = false;
    providerLabel.textContent = ` · ${providerName}`;
    setStatus(
      status,
      useStored
        ? `${providerName} · 맡겨 둔 키 · 모델 ${result.models.length}개`
        : `${providerName} 키 확인됨 · 모델 ${result.models.length}개`,
      "success",
    );
    /**
     * ⚠️ 여기서 맡긴다 — 서버가 받아 준 키만 남는다. 전에는 글자를 칠 때마다 저장해서
     * 형식이 틀린 키도 남았고, 다음 방문에 자동 확인이 또 400 을 받아 매번 실패를 봤다. 43절 (0).
     *
     * ⚠️ 맡기는 곳이 브라우저가 아니라 서버다 — 키가 계정에 붙어야 한다.
     * 맡기지 못해도(로그인 안 함·보관 기능 꺼짐) 확인 자체는 성공한 것이므로 막지 않는다.
     * 다만 그때는 이번 화면에서만 쓰이고 다음 방문에는 남지 않는다.
     */
    if (!useStored) {
      try {
        await storeApiKeyOnServer(scope, result.provider, apiKey);
        storedKeySlots.set(scope, { provider: result.provider, hint: apiKey.slice(-4) });
        announceKeyChange();
      } catch {
        setStatus(status, `${providerName} 키 확인됨 · 이 브라우저에서만 쓰입니다(로그인하면 계정에 저장됩니다)`, "success");
      }
    }
    return { provider: result.provider, model: select.value };
  } catch (error) {
    selectWrap.hidden = true;
    providerLabel.textContent = "";
    setStatus(status, errorMessage(error), "error");
    return undefined;
  } finally {
    checkButton.disabled = false;
  }
}

async function waitForVideo(
  initial: RenderStatus,
  onUpdate: (status: RenderStatus) => void,
): Promise<RenderStatus> {
  let current = initial;
  onUpdate(current);
  for (let attempt = 0; attempt < RENDER_MAX_POLLS; attempt += 1) {
    if (current.status === "done" || current.status === "failed") return current;
    await new Promise<void>((resolve) => window.setTimeout(resolve, RENDER_POLL_INTERVAL_MS));
    current = await fetchVideoStatus(current.id);
    onUpdate(current);
  }
  return current;
}

function displayGeneratedImage(element: HTMLImageElement, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const loaded = (): void => {
      cleanup();
      resolve();
    };
    const failed = (): void => {
      cleanup();
      reject(new Error("생성된 이미지 파일을 브라우저에서 불러오지 못했습니다."));
    };
    const cleanup = (): void => {
      element.removeEventListener("load", loaded);
      element.removeEventListener("error", failed);
    };
    element.addEventListener("load", loaded);
    element.addEventListener("error", failed);
    element.src = url;
  });
}

function stepMarkup(states: StepState[], backable: boolean): string {
  return STEP_NAMES.map((name, index) => {
    const label = backable && index === 2
      ? `<button class="studio-steps__name studio-steps__name--link" type="button" data-action="back-to-review">${escapeHtml(name)}</button>`
      : `<span class="studio-steps__name">${escapeHtml(name)}</span>`;
    return `
        <li class="studio-steps__item" data-state="${states[index] ?? "pending"}">
          <span class="studio-steps__mark">${String(index + 1).padStart(2, "0")}</span>
          ${label}
          <span class="studio-steps__line" aria-hidden="true"></span>
        </li>`;
  }).join("");
}

/**
 * 모델 변경 드롭다운을 뷰포트 안에 고정 배치한다. 아래쪽에 공간이 부족하면 버튼 위로 뒤집고,
 * 좌우로는 화면 밖을 벗어나지 않도록 clamp한다.
 */
function positionModelPicker(toggle: HTMLElement, panel: HTMLElement): void {
  const margin = 8;
  const toggleRect = toggle.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const spaceBelow = window.innerHeight - toggleRect.bottom;
  const openUpward = spaceBelow < panelRect.height + margin && toggleRect.top > panelRect.height + margin;
  const top = openUpward ? toggleRect.top - margin - panelRect.height : toggleRect.bottom + margin;
  const left = Math.max(
    margin,
    Math.min(toggleRect.left + toggleRect.width / 2 - panelRect.width / 2, window.innerWidth - panelRect.width - margin),
  );
  panel.style.top = `${Math.max(margin, top)}px`;
  panel.style.left = `${left}px`;
}

export function mountContentStudio(root: HTMLElement): void {
  root.innerHTML = `
    <section class="content-studio" aria-labelledby="studio-title">
      <header class="studio-head">
        <!-- ⚠️ 옆에 붙던 .studio-head__topic 을 걷었다. 담은 사진 이름을 따라 문장이 바뀌던
             자리인데(「… 사진으로 홍보물 만들기」), 바로 아래 01 칸에 같은 사진과 주제가
             이미 보여 두 벌이었다. 제목은 상단바 라벨과 같은 말로 맞춘다. -->
        <div class="studio-head__id">
          <h1 class="studio-head__title" id="studio-title">홍보물 만들기</h1>
        </div>
      </header>

      <ol class="studio-steps"></ol>

      <div class="studio-body">
        <form class="brief-form">
          <p class="studio-eyebrow">01 · INPUT</p>
          <label class="field">
            <span>글 주제</span>
            <textarea name="topic" rows="3" required placeholder="예: 여름 밤바다 야시장 축제 홍보"></textarea>
          </label>
          <p class="brief-form__notice">
            여기 적은 내용은 문구를 만들기 위해 AI 제공자에게 그대로 전달됩니다.
            이름·연락처처럼 개인을 알아볼 수 있는 내용은 넣지 마세요.
          </p>
          <figure class="brief-photo" hidden>
            <img class="brief-photo__image" alt="" />
            <!-- 대표 사진도 뺄 수 있어야 대표를 바꿀 수 있다. 다른 사진의 × 는 renderSelectedPhotos 가 그린다. -->
            <button class="brief-photo__drop brief-photo__drop--lead" type="button" data-photo-remove="0" aria-label="대표 사진 빼기">×</button>
            <figcaption class="brief-photo__body">
              <span class="brief-photo__eyebrow">선택한 관광 사진</span>
              <strong class="brief-photo__title"></strong>
              <span class="brief-photo__meta"></span>
            </figcaption>
            <div class="brief-photo__rest" hidden></div>
            <!-- 만들다가 사진이 모자라면 여기서 관광 데이터로 건너간다. 담아 오면 지금 것에 더해진다. -->
            <button class="brief-photo__more" type="button" data-action="more-photos" hidden>관광 데이터에서 사진 더 담기 →</button>
          </figure>
          <!--
            독자·말투·목표는 고르게 둔다. 빈 칸에 알아서 쓰라고 하면 대개 기본값을 그대로 두는데,
            그 셋이 문구의 결을 정하는 값이라 그대로 두면 어느 홍보물이나 같은 말투가 된다.
            목록에 없는 것은 「직접 입력」으로 쓴다 — 지자체마다 쓰는 말이 달라 목록으로 다 담기지 않는다.
          -->
          <!--
            나이 칸은 두지 않는다. 나이가 바꾸는 것은 주로 말투인데 말투 칸이 따로 있어 겹쳤고,
            겹치는 만큼 20~30대와 60대의 글이 거의 같게 나왔다.
            동행은 다르다 — 아이가 있으면 놀 거리를, 혼자면 조용함을 쓰게 되어 내용 자체가 갈린다.
          -->
          <!--
            ⚠️ 담당자가 아는 사실을 적는 칸. **관광정보에 없는 곳을 다룰 유일한 길이다** —
            「신창동유적지」처럼 관광공사 DB 에 이름이 없는 장소가 실제로 있고, 그때 AI 는
            근거가 없어 기억으로 채운다. 여기 적은 것은 공식 설명보다 **먼저** 따르게 한다.
            ⚠️ 선택 칸이다. 비워 두면 예전과 똑같이 동작한다.
          -->
          <!-- ⚠️ 사진을 담으면 통째로 숨는다. 사진에는 제목과 촬영지가 붙어 있어 서버가
               그것으로 장소를 찾는다 — 손으로 적을 일이 없다. renderSelectedPhotos 가 여닫는다. -->
          <label class="field" data-known-facts-field>
            <span>확실한 정보 <small>(선택 · 최대 ${KNOWN_FACTS_LIMIT}자 · 아는 사실을 적으면 그 범위 안에서 씁니다)</small></span>
            <!-- ⚠️ maxlength 로 **넘겨 적는 것 자체를 막는다.** 서버도 같은 길이에서 자르지만,
                 거기서 잘리면 담당자는 잘린 줄을 모른다 — 적는 자리에서 멈춰 세워야 눈에 보인다. -->
            <!-- ⚠️ 예시에 **실제 장소의 사실을 적지 않는다.** 예전 예시는 신창동 유적의 사실
                 그대로였는데, 담당자가 다른 곳을 다루면서 그대로 두고 쓰면 틀린 글이 나간다.
                 무엇을 적는 칸인지 **모양만** 보인다 — 짧고, 확인할 수 있고, 날짜·수치가 있는 문장. -->
            <textarea name="knownFacts" rows="3" data-known-facts maxlength="${KNOWN_FACTS_LIMIT}"
              placeholder="예: 언제 만들어졌는지, 무엇이 있는지, 무엇으로 알려졌는지를 짧은 문장으로. 공식 누리집에서 옮겨 적으면 가장 좋습니다."></textarea>
            <span class="field__count" data-known-facts-count aria-live="polite"></span>
          </label>
          <!--
            ⚠️ 가져온 곳을 적는 칸. 국가유산청·지자체 홈페이지처럼 공공기관이 낸 설명문은
               공공누리 제1유형이 많고 **출처 표시가 이용 조건**이다. 문구를 다 만들면
               본문 끝에 「(자료 출처: …)」 한 줄로 붙는다(withSourceAttribution).
            ⚠️⚠️ 여기 적은 것은 **AI 에게 보내지 않는다.** 프롬프트에 주소가 들어가면 AI 가
               열어 본 척 지어내고, 서버가 그 주소를 부르러 나가는 길까지 열린다. **붙이기만 한다.**
            ⚠️ **사진을 담아도 숨기지 않는다.** 예전에는 「확실한 정보」와 함께 숨겼는데,
               그러면 사진 출처가 글에 붙는다는 것을 만들고 나서야 알게 된다.
               이제 사진을 담으면 **붙을 문구를 그대로 채워 미리 보여 준다**(syncState).
          -->
          <label class="field" data-fact-source-field>
            <span>출처 <small data-fact-source-note></small></span>
            <input name="factSource" type="text" data-fact-source
              placeholder="예: 국가유산청 heritage.go.kr" />
          </label>
          <label class="field">
            <span>누구와 오는 사람</span>
            <select name="audience" data-choice="audience">
              <option>혼자</option>
              <option>친구·연인과</option>
              <option>아이 있는 가족</option>
              <option>어르신과 함께</option>
              <option>단체로</option>
              <option value="">직접 입력</option>
            </select>
            <input class="field__custom" data-custom="audience" placeholder="예: 반려동물과 함께" hidden />
          </label>
          <label class="field">
              <span>말투</span>
              <select name="tone" data-choice="tone">
                <option>친근하고 설득력 있게</option>
                <option>전문적이고 신뢰감 있게</option>
                <option>재치 있고 경쾌하게</option>
                <option>간결하고 담백하게</option>
                <option>차분하고 서정적으로</option>
                <option>사투리를 섞어 정겹게</option>
                <option value="">직접 입력</option>
              </select>
              <input class="field__custom" data-custom="tone" placeholder="예: 어르신께 말씀드리듯 공손하게" hidden />
          </label>
          <label class="field">
            <span>목표</span>
            <!--
              전부 「읽은 사람이 무엇을 하나」로 통일한다.
              「축제 알리기」처럼 무엇에 대한 글인지는 글 주제 칸이 이미 맡고 있어 목표가 아니다.
              「예약 유도」는 뺐다 — 예약 방법을 지어내지 말라는 규칙과 부딪힌다.
            -->
            <select name="goal" data-choice="goal">
              <option>방문하고 싶게 만들기</option>
              <option>더 알아보고 싶게 만들기</option>
              <option>남에게 알리고 싶게 만들기</option>
              <option>이 지역을 기억하게 만들기</option>
              <option value="">직접 입력</option>
            </select>
            <input class="field__custom" data-custom="goal" placeholder="예: 내년 축제 사전 홍보" hidden />
          </label>
          <label class="field">
            <span>작성자</span>
            <input name="author" required value="PromHub AI" />
          </label>
          <p class="brief-form__divider" aria-hidden="true"></p>
          <button class="primary-action" type="submit">문구 만들기</button>
          <p class="brief-form__hint">문구 → 카드뉴스 → 숏폼 순서로 진행됩니다</p>
          <p class="studio-status" hidden role="status"></p>
          <button class="ghost-action brief-ai-toggle" type="button" data-action="toggle-ai-settings" aria-expanded="false">AI 설정</button>
          <div class="brief-ai-settings-slot"></div>
        </form>

        <div class="studio-body__stack">
        <section class="studio-output" aria-labelledby="draft-title">
          <div class="studio-output__head">
            <button class="studio-wizard-back" type="button" data-action="wizard-back" aria-label="입력 화면으로">←</button>
            <p class="studio-eyebrow studio-output__label">OUTPUT · 대기 중</p>
            <p class="studio-output__count">0 / 3 ASSETS</p>
          </div>

          <div class="studio-empty">
            <div class="studio-empty__slots">
              <div class="studio-slot studio-slot--wide">
                <span class="studio-slot__box">16 : 7</span>
                <span class="studio-slot__name">배너 · 문구</span>
              </div>
              <div class="studio-slot studio-slot--vertical">
                <span class="studio-slot__box">9 : 16</span>
                <span class="studio-slot__name">숏폼 영상</span>
              </div>
              <div class="studio-slot studio-slot--square">
                <span class="studio-slot__box">1 : 1</span>
                <span class="studio-slot__name">카드뉴스 이미지</span>
              </div>
            </div>
            <div class="studio-empty__note">
              <div class="studio-empty__note-text">
                <p class="studio-empty__title">주제를 입력하면 여기에 결과물이 만들어집니다</p>
                <p class="studio-empty__hint">문구는 즉시, 이미지는 약 30초, 숏폼은 최대 3분이 걸립니다</p>
              </div>
            </div>
          </div>

          <div class="draft-panel" hidden>
            <p class="studio-eyebrow" id="draft-title">01 문구 · 편집 가능</p>
            <!--
              ⚠️ 근거 없이 쓴 글이라는 표시. 지금까지 이 사실은 **AI 에게만** 전해졌고
              담당자는 몰랐다. 지자체 공식 계정으로 나가는 글이라 사람이 알아야 한다.
              ⚠️ role="status" 다 — alert 로 하면 화면 읽기 프로그램이 하던 일을 끊는다.
            -->
            <p class="draft-unverified" role="status" hidden></p>
            <label class="field">
              <span>제목</span>
              <input class="draft-title" />
            </label>
            <label class="field">
              <span>본문</span>
              <textarea class="draft-content" rows="7"></textarea>
            </label>
            <div class="draft-tags">
              <span class="draft-tags__list"></span>
              <button class="draft-tags__add" type="button">+ 태그 추가</button>
              <input class="draft-tags__input" type="text" placeholder="태그 입력 후 Enter" hidden />
            </div>
            <p class="draft-tags__hint">태그를 ✕로 삭제하거나 추가할 수 있습니다. 저장 시 편집한 태그가 반영됩니다.</p>
            <details open>
              <summary>제작 프롬프트와 대본 · 편집 가능</summary>
              <div class="prompt-details">
                <div class="edit-block">
                  <div class="edit-block__head">
                    <span class="edit-block__label">카드뉴스 프롬프트</span>
                    <button class="edit-block__action" type="button" data-action="regen-prompt">프롬프트 다시 만들기</button>
                  </div>
                  <textarea class="draft-image-prompt" rows="3"></textarea>
                  <p class="edit-block__notice" role="status" hidden></p>
                </div>
                <div class="edit-block">
                  <div class="edit-block__head">
                    <span class="edit-block__label">숏폼 대본</span>
                    <button class="edit-block__action" type="button" data-action="regen-script">대본 다시 만들기</button>
                  </div>
                  <textarea class="draft-script" rows="4"></textarea>
                  <p class="edit-block__notice" role="status" hidden></p>
                </div>
                <p class="edit-block__hint">편집한 값은 저장에 반영됩니다. 이미 만들어진 이미지·영상은 그대로이며, 다시 만들려면 재생성이 필요합니다.</p>
              </div>
            </details>
          </div>
          <button class="studio-wizard-next" type="button" data-action="wizard-to-cardnews" aria-label="다음 단계로 (카드뉴스 결과)">→</button>
        </section>

        <section class="cardnews-panel" hidden>
          <div class="studio-output__head">
            <button class="studio-wizard-back" type="button" data-action="wizard-back-to-copy" aria-label="문구 화면으로">←</button>
            <p class="studio-eyebrow">03 · 카드뉴스 결과물</p>
          </div>
          <p class="step-model-note" data-step-model-note="cardNews"></p>
          <div class="media-actions">
            <label class="image-count">이미지 수
              <select data-image-count aria-label="생성할 카드뉴스 이미지 수">
                <option value="1">1장</option>
                <option value="2">2장</option>
                <option value="3">3장</option>
                <option value="4">4장</option>
                <option value="5">5장</option>
                <option value="6">6장</option>
                <option value="7">7장</option>
                <option value="8">8장</option>
                <option value="9">9장</option>
                <option value="10">10장</option>
              </select>
            </label>
            <button type="button" data-action="image">카드뉴스 만들기</button>
          </div>
          <div class="media-preview" hidden>
            <div class="cut-grid"></div>
          </div>
          <section class="card-editor" hidden data-state="empty" data-has-selection="false" aria-labelledby="card-editor-title">
            <div class="card-editor__head">
              <div>
                <p class="card-editor__eyebrow">FABRIC EDITOR</p>
                <h3 class="card-editor__title" id="card-editor-title">카드뉴스 편집</h3>
              </div>
              <button class="card-editor__close" type="button" data-card-editor-action="close" aria-label="카드뉴스 편집기 닫기">×</button>
            </div>
            <div class="card-editor__assetbar" aria-label="캔버스 오브젝트 도구">
              <div class="card-editor__toolgroup" role="group" aria-label="오브젝트 추가">
                <span class="card-editor__toolgroup-label">추가</span>
                <button class="card-editor__tool" type="button" data-card-editor-action="add-text">문구</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="add-rect">사각형</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="add-circle">원</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="add-triangle">삼각형</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="add-image">이미지</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="toggle-emoji" aria-expanded="false" aria-controls="card-editor-emoji-panel">이모지</button>
                <input class="card-editor__file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-card-editor-file aria-label="캔버스에 넣을 이미지 선택" />
              </div>
              <div class="card-editor__toolgroup" role="group" aria-label="자유 그리기">
                <span class="card-editor__toolgroup-label">그리기</span>
                <button class="card-editor__tool" type="button" data-card-editor-action="toggle-draw" aria-pressed="false">펜</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="toggle-eraser" aria-pressed="false">지우개</button>
                <label class="card-editor__brush-color">
                  <span>색상</span>
                  <input type="color" data-card-editor-brush-color aria-label="펜 색상" />
                </label>
                <label class="card-editor__brush-size">
                  <span>굵기</span>
                  <input type="range" min="2" max="60" value="12" data-card-editor-brush-size />
                </label>
              </div>
              <div class="card-editor__toolgroup" role="group" aria-label="선택 오브젝트 편집">
                <span class="card-editor__toolgroup-label">선택</span>
                <button class="card-editor__tool" type="button" data-card-editor-action="layer-back">뒤로</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="layer-front">앞으로</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="duplicate">복제</button>
                <button class="card-editor__tool" type="button" data-card-editor-action="remove-object">삭제</button>
              </div>
              <div class="card-editor__toolgroup" role="group" aria-label="SNS 잘림 영역 확인">
                <label class="card-editor__guide">
                  <span>SNS 잘림 가이드</span>
                  <select data-card-editor-guide aria-label="확인할 SNS 잘림 영역">
                    <option value="">원본 전체</option>
                  </select>
                </label>
                <p class="card-editor__placement" data-card-editor-placement hidden>점선 테두리를 마우스로 끌어 배포 위치를 조정하세요.</p>
              </div>
            </div>
            <div class="card-editor__emoji-panel" id="card-editor-emoji-panel" role="group" aria-label="추가할 이모지 선택" data-card-editor-emoji-panel hidden>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="😀" aria-label="웃는 얼굴">😀</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="😍" aria-label="반한 얼굴">😍</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🤩" aria-label="별눈 얼굴">🤩</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🥳" aria-label="축하하는 얼굴">🥳</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="😊" aria-label="미소 짓는 얼굴">😊</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="😂" aria-label="웃는 얼굴과 눈물">😂</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="❤️" aria-label="빨간 하트">❤️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="💜" aria-label="보라색 하트">💜</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="👍" aria-label="좋아요">👍</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🙌" aria-label="두 손 들기">🙌</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="✨" aria-label="반짝임">✨</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="⭐" aria-label="별">⭐</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🔥" aria-label="불꽃">🔥</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🎉" aria-label="파티 폭죽">🎉</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="📸" aria-label="카메라">📸</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🎬" aria-label="영화 슬레이트">🎬</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="📍" aria-label="위치 핀">📍</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🗺️" aria-label="지도">🗺️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🧳" aria-label="여행 가방">🧳</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="✈️" aria-label="비행기">✈️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🚆" aria-label="기차">🚆</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🚗" aria-label="자동차">🚗</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🚌" aria-label="버스">🚌</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="⛺" aria-label="텐트">⛺</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🏕️" aria-label="캠핑장">🏕️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🏖️" aria-label="해변">🏖️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="⛰️" aria-label="산">⛰️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🌊" aria-label="파도">🌊</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🌅" aria-label="일출">🌅</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🌸" aria-label="벚꽃">🌸</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🍁" aria-label="단풍잎">🍁</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="❄️" aria-label="눈송이">❄️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="☀️" aria-label="해">☀️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🌙" aria-label="달">🌙</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="☕" aria-label="커피">☕</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🍜" aria-label="국수">🍜</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🍓" aria-label="딸기">🍓</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🏯" aria-label="전통 건축물">🏯</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🏝️" aria-label="섬">🏝️</button>
              <button class="card-editor__emoji" type="button" data-card-editor-emoji="🎵" aria-label="음표">🎵</button>
            </div>
            <div class="card-editor__toolbar" aria-label="카드뉴스 편집 도구">
              <label class="card-editor__control card-editor__control--text">
                <span>선택 문구</span>
                <input type="text" data-card-editor-text maxlength="120" placeholder="문구를 입력하거나 선택하세요" />
              </label>
              <label class="card-editor__control">
                <span>글꼴</span>
                <select data-card-editor-font>
                  <option value="maplestory">메이플스토리 Light</option>
                  <option value="system">기본 고딕</option>
                  <option value="malgun">맑은 고딕</option>
                  <option value="serif">명조체</option>
                  <option value="mono">고정폭</option>
                  <option value="emoji">이모지</option>
                </select>
              </label>
              <label class="card-editor__control">
                <span>크기</span>
                <input type="range" min="18" max="180" value="48" data-card-editor-size />
              </label>
              <label class="card-editor__control">
                <span>색상</span>
                <select data-card-editor-tone>
                  <option value="light">밝은 글자</option>
                  <option value="dark">어두운 글자</option>
                </select>
              </label>
              <label class="card-editor__control">
                <span>정렬</span>
                <select data-card-editor-align>
                  <option value="left">왼쪽</option>
                  <option value="center" selected>가운데</option>
                  <option value="right">오른쪽</option>
                </select>
              </label>
            </div>
            <div class="card-editor__stage" tabindex="0">
              <canvas data-card-editor-canvas aria-label="카드뉴스 편집 캔버스"></canvas>
            </div>
            <p class="card-editor__hint">선택한 문구·도형·이미지·그림을 끌어 원하는 위치로 옮기고, 조절점으로 크기와 각도를 바꿀 수 있습니다.</p>
            <p class="card-editor__status" hidden role="status" aria-live="polite"></p>
            <div class="card-editor__actions">
              <button class="card-editor__cancel" type="button" data-card-editor-action="close">취소</button>
              <button class="card-editor__save" type="button" data-card-editor-action="save">편집 완료</button>
            </div>
          </section>
          <p class="cardnews-source" hidden></p>
          <p class="cardnews-status" hidden role="status"></p>
          <button class="studio-wizard-next" type="button" data-action="wizard-to-shortform" aria-label="다음 단계로 (숏폼 결과)">→</button>
        </section>

        <section class="shortform-panel" hidden>
          <div class="studio-output__head">
            <button class="studio-wizard-back" type="button" data-action="wizard-back-to-cardnews" aria-label="카드뉴스 화면으로">←</button>
            <p class="studio-eyebrow">04 · 숏폼 결과물</p>
          </div>
          <p class="step-model-note" data-step-model-note="shortForm"></p>
          <!-- 담은 사진이 두 장 이상일 때만 나온다. 한 장이면 고를 것이 없다. -->
          <div class="shortform-picks" hidden>
            <p class="shortform-picks__head">
              영상에 넣을 사진<span class="shortform-picks__count"></span>
            </p>
            <ul class="shortform-picks__list"></ul>
            <p class="shortform-picks__note"></p>
          </div>
          <div class="media-actions">
            <button type="button" data-action="video" disabled>숏폼 만들기</button>
          </div>
          <div class="render-progress" hidden>
            <div class="render-progress__head">
              <p class="render-progress__title">Shotstack에서 영상을 렌더링하고 있습니다</p>
              <p class="render-progress__elapsed"></p>
            </div>
            <div class="render-progress__bar" aria-hidden="true"></div>
            <ul class="render-progress__stages"></ul>
          </div>
          <div class="video-preview">
            <video class="generated-video" controls hidden></video>
          </div>
          <p class="media-status" hidden role="status"></p>
          <div class="studio-save">
            <div class="studio-save__copy">
              <p class="studio-save__note">임시저장본은 이 브라우저의 내 계정에만 보관되며 피드에는 공개되지 않습니다.</p>
              <p class="studio-save__status" role="status" aria-live="polite" hidden></p>
            </div>
            <div class="studio-save__actions">
              <button class="studio-save__draft" type="button" data-action="save-draft" disabled>임시저장</button>
              <button class="save-action" type="button" data-action="save" disabled>배포 단계로 넘어가기</button>
            </div>
          </div>
        </section>

        <section class="publish-panel" hidden>
          <div class="publish-panel__head">
            <p class="studio-eyebrow">05 · 배포</p>
            <button class="publish-panel__back" type="button" data-action="back-to-review">← 숏폼 결과로 돌아가기</button>
          </div>

          <div class="publish-summary">
            <div class="publish-summary__text">
              <p class="studio-eyebrow">배포할 결과물</p>
              <p class="publish-summary__source" hidden></p>
              <p class="publish-summary__copy"></p>
              <div class="publish-summary__tags"></div>
            </div>
            <div class="publish-summary__thumbs"></div>
          </div>

          <div class="publish-channels__head">
            <p class="studio-eyebrow">채널 선택</p>
            <div class="publish-legend">
              <span class="publish-legend__item publish-legend__item--auto">자체 피드</span>
              <span class="publish-legend__item publish-legend__item--social">SNS API 게시</span>
              <span class="publish-legend__item">파일 준비됨 · 수동 업로드</span>
            </div>
          </div>
          <div class="publish-channels"></div>
          <p class="publish-note"></p>
          <p class="publish-status" hidden role="status"></p>
          <div class="publish-actions"></div>
        </section>

        <section class="complete-panel" hidden>
          <p class="studio-eyebrow">06 · 완료</p>
          <h2 class="complete-panel__title">배포가 완료되었습니다</h2>
          <p class="complete-panel__note"></p>
          <div class="complete-panel__thumbs"></div>
          <div class="complete-panel__actions">
            <button class="feed-link" type="button" data-action="feed">홍보물 피드에서 확인하기 →</button>
            <button class="save-action" type="button" data-action="restart">새 홍보물 만들기</button>
          </div>
        </section>
        </div>
      </div>

      <section class="studio-models" aria-labelledby="studio-models-title">
        <div class="studio-models__head">
          <!-- ⚠️ 「AI MODELS」 눈썹을 걷었다. 바로 아래 제목이 「사용할 AI 모델」이라 같은 말이 두 번이었다.
               성과 화면의 영어 눈썹 넷을 지운 것과 같은 결이다. -->
          <div>
            <h2 class="studio-models__title" id="studio-models-title">사용할 AI 모델</h2>
          </div>
          <p class="studio-models__hint">서버 기본 모델을 바로 사용하거나 내 API 키로 변경할 수 있습니다.</p>
          <!--
            맡겨 둔 키를 한자리에서 본다. 자리마다 패널을 열어 봐야 알 수 있으면
            무엇을 어디에 넣어 뒀는지 헷갈린다. 여는 자리는 details 라 여닫는 코드가 없다.
          -->
          <details class="stored-keys" data-stored-keys hidden>
            <summary class="stored-keys__summary">저장된 API 키 <span data-stored-keys-count></span></summary>
            <ul class="stored-keys__list" data-stored-keys-list></ul>
          </details>
        </div>
        <div class="studio-models__grid">
          <article class="studio-models__item">
            <div class="studio-models__card">
              <span>문구</span>
              <strong>문구 AI 모델</strong>
              <small data-slot-model-detail="copy">서버 AI를 확인하고 있습니다…</small>
            </div>
            <div class="studio-models__control model-dropdown">
              <button class="studio-slot__change" type="button" data-action="toggle-model-picker" aria-expanded="false">문구 AI 모델 변경</button>
              <div class="model-dropdown__panel" hidden>
                <p class="model-dropdown__title">문구 AI 모델<span class="model-picker__current" data-provider-label></span></p>
                <label class="field">
                  <span>내 API 키 <small>(붙여넣고 확인하면 제공자·모델을 자동으로 찾습니다 · 비워두면 서버 키 사용 · 확인하면 내 계정에만 저장되고 다시 볼 수 없습니다)</small></span>
                  <input type="password" autocomplete="off" spellcheck="false" placeholder="발급받은 API 키 붙여넣기" data-api-key-input />
                </label>
                <p class="model-picker__stored" data-stored-key="copy" hidden></p>
                <div class="model-picker__row">
                  <label class="field" data-model-select-wrap hidden>
                    <span>모델</span>
                    <select data-model-select></select>
                  </label>
                  <button type="button" class="model-picker__check" data-check-models>모델 확인</button>
                  <button type="button" class="model-picker__check" data-store-key="copy">키 저장</button>
                  <button type="button" class="model-picker__forget" data-forget-key="copy" hidden>맡긴 키 지우기</button>
                </div>
                <p class="model-picker__status" data-model-status role="status" aria-live="polite" hidden></p>
              </div>
            </div>
          </article>

          <article class="studio-models__item">
            <div class="studio-models__card">
              <span>카드뉴스</span>
              <strong>이미지 AI 모델</strong>
              <small data-slot-model-detail="cardNews">서버 AI를 확인하고 있습니다…</small>
            </div>
            <details class="model-picker studio-models__control">
              <summary class="model-picker__summary">카드뉴스 AI 모델 변경</summary>
              <div class="model-picker__body">
                <p class="model-dropdown__title">카드뉴스 AI 모델<span class="model-picker__current" data-card-provider-label></span></p>
                <label class="field">
                  <span>내 API 키 <small>(붙여넣고 확인하면 제공자·모델을 자동으로 찾습니다 · 비워두면 서버 키 사용 · 확인하면 내 계정에만 저장되고 다시 볼 수 없습니다)</small></span>
                  <input type="password" autocomplete="off" spellcheck="false" placeholder="발급받은 API 키 붙여넣기" data-card-api-key-input />
                </label>
                <p class="model-picker__stored" data-stored-key="cardNews" hidden></p>
                <div class="model-picker__row">
                  <label class="field" data-card-model-select-wrap hidden>
                    <span>모델</span>
                    <select data-card-model-select></select>
                  </label>
                  <button type="button" class="model-picker__check" data-card-check-models>모델 확인</button>
                  <button type="button" class="model-picker__check" data-store-key="cardNews">키 저장</button>
                  <button type="button" class="model-picker__forget" data-forget-key="cardNews" hidden>맡긴 키 지우기</button>
                </div>
                <p class="model-picker__status" data-card-model-status role="status" aria-live="polite" hidden></p>
              </div>
            </details>
          </article>

          <article class="studio-models__item">
            <div class="studio-models__card">
              <span>숏폼</span>
              <strong>영상 AI 모델</strong>
              <small data-slot-model-detail="shortForm">서버 AI를 확인하고 있습니다…</small>
            </div>
            <details class="model-picker studio-models__control">
              <summary class="model-picker__summary">숏폼 AI 모델 변경</summary>
              <div class="model-picker__body">
                <label class="field">
                  <span>영상 AI</span>
                  <select data-video-provider-select>
                    <option value="shotstack">Shotstack</option>
                  </select>
                </label>
                <label class="field">
                  <span>내 API 키 <small>(선택 입력 · 비워두면 서버 키 사용 · 넣으면 내 계정에만 저장되고 다시 볼 수 없습니다)</small></span>
                  <input type="password" autocomplete="off" spellcheck="false" placeholder="발급받은 API 키 붙여넣기" data-video-api-key-input />
                </label>
                <p class="model-picker__stored" data-stored-key="shortForm" hidden></p>
                <p class="model-picker__status" data-video-key-status role="status" aria-live="polite" hidden></p>
                <div class="model-picker__row">
                  <button type="button" class="model-picker__check" data-store-video-key>키 저장</button>
                  <button type="button" class="model-picker__forget" data-forget-key="shortForm" hidden>맡긴 키 지우기</button>
                </div>
              </div>
            </details>
          </article>
        </div>
      </section>
    </section>`;

  const form = root.querySelector<HTMLFormElement>(".brief-form");
  const submitButton = form?.querySelector<HTMLButtonElement>('button[type="submit"]') ?? null;
  const formStatus = root.querySelector<HTMLElement>(".studio-status");
  const topicInput = root.querySelector<HTMLTextAreaElement>('[name="topic"]');
  const authorInput = root.querySelector<HTMLInputElement>('[name="author"]');
  const apiKeyInput = root.querySelector<HTMLInputElement>("[data-api-key-input]");
  const providerLabel = root.querySelector<HTMLElement>("[data-provider-label]");
  const checkModelsButton = root.querySelector<HTMLButtonElement>("[data-check-models]");
  const modelSelect = root.querySelector<HTMLSelectElement>("[data-model-select]");
  const modelSelectWrap = root.querySelector<HTMLElement>("[data-model-select-wrap]");
  const modelStatus = root.querySelector<HTMLElement>("[data-model-status]");
  const copySlotModelDetail = root.querySelector<HTMLElement>('[data-slot-model-detail="copy"]');
  const cardSlotModelDetail = root.querySelector<HTMLElement>('[data-slot-model-detail="cardNews"]');
  const videoSlotModelDetail = root.querySelector<HTMLElement>('[data-slot-model-detail="shortForm"]');
  const briefPhoto = root.querySelector<HTMLElement>(".brief-photo");
  const briefPhotoImage = root.querySelector<HTMLImageElement>(".brief-photo__image");
  const briefPhotoRest = root.querySelector<HTMLElement>(".brief-photo__rest");
  const briefPhotoMore = root.querySelector<HTMLElement>(".brief-photo__more");
  const briefPhotoTitle = root.querySelector<HTMLElement>(".brief-photo__title");
  const briefPhotoMeta = root.querySelector<HTMLElement>(".brief-photo__meta");
  const draftPanel = root.querySelector<HTMLElement>(".draft-panel");
  const draftUnverified = root.querySelector<HTMLElement>(".draft-unverified");
  const knownFactsField = root.querySelector<HTMLElement>("[data-known-facts-field]");
  const knownFactsInput = root.querySelector<HTMLTextAreaElement>("[data-known-facts]");
  const knownFactsCount = root.querySelector<HTMLElement>("[data-known-facts-count]");
  const factSourceField = root.querySelector<HTMLElement>("[data-fact-source-field]");
  const factSourceInput = root.querySelector<HTMLInputElement>("[data-fact-source]");
  const factSourceNote = root.querySelector<HTMLElement>("[data-fact-source-note]");
  const emptyPanel = root.querySelector<HTMLElement>(".studio-empty");
  const outputLabel = root.querySelector<HTMLElement>(".studio-output__label");
  const outputCount = root.querySelector<HTMLElement>(".studio-output__count");
  const stepItems = Array.from(root.querySelectorAll<HTMLElement>(".studio-steps__item"));
  const titleInput = root.querySelector<HTMLInputElement>(".draft-title");
  const contentInput = root.querySelector<HTMLTextAreaElement>(".draft-content");
  const mediaStatus = root.querySelector<HTMLElement>(".media-status");
  const mediaPreview = root.querySelector<HTMLElement>(".media-preview");
  const videoElement = root.querySelector<HTMLVideoElement>(".generated-video");
  const imageButton = root.querySelector<HTMLButtonElement>('[data-action="image"]');
  const imageCount = root.querySelector<HTMLSelectElement>("[data-image-count]");
  const cardApiKeyInput = root.querySelector<HTMLInputElement>("[data-card-api-key-input]");
  const cardProviderLabel = root.querySelector<HTMLElement>("[data-card-provider-label]");
  const checkCardModelsButton = root.querySelector<HTMLButtonElement>("[data-card-check-models]");
  const cardModelSelect = root.querySelector<HTMLSelectElement>("[data-card-model-select]");
  const cardModelSelectWrap = root.querySelector<HTMLElement>("[data-card-model-select-wrap]");
  const cardModelStatus = root.querySelector<HTMLElement>("[data-card-model-status]");
  const videoProviderSelect = root.querySelector<HTMLSelectElement>("[data-video-provider-select]");
  const videoApiKeyInput = root.querySelector<HTMLInputElement>("[data-video-api-key-input]");
  const videoKeyStatus = root.querySelector<HTMLElement>("[data-video-key-status]");
  const videoButton = root.querySelector<HTMLButtonElement>('[data-action="video"]');
  const saveButton = root.querySelector<HTMLButtonElement>('[data-action="save"]');
  const draftSaveButton = root.querySelector<HTMLButtonElement>('[data-action="save-draft"]');
  const draftSaveStatus = root.querySelector<HTMLElement>(".studio-save__status");
  const tagList = root.querySelector<HTMLElement>(".draft-tags__list");
  const tagAdd = root.querySelector<HTMLButtonElement>(".draft-tags__add");
  const tagInput = root.querySelector<HTMLInputElement>(".draft-tags__input");
  const renderPanel = root.querySelector<HTMLElement>(".render-progress");
  const renderElapsed = root.querySelector<HTMLElement>(".render-progress__elapsed");
  const renderStages = root.querySelector<HTMLElement>(".render-progress__stages");
  const stepsList = root.querySelector<HTMLElement>(".studio-steps");
  const promptInput = root.querySelector<HTMLTextAreaElement>(".draft-image-prompt");
  const scriptInput = root.querySelector<HTMLTextAreaElement>(".draft-script");
  const cutGrid = root.querySelector<HTMLElement>(".cut-grid");
  const cardEditorRoot = root.querySelector<HTMLElement>(".card-editor");
  const publishPanel = root.querySelector<HTMLElement>(".publish-panel");
  const publishCopy = root.querySelector<HTMLElement>(".publish-summary__copy");
  const publishSource = root.querySelector<HTMLElement>(".publish-summary__source");
  const publishTags = root.querySelector<HTMLElement>(".publish-summary__tags");
  const publishThumbs = root.querySelector<HTMLElement>(".publish-summary__thumbs");
  const publishChannels = root.querySelector<HTMLElement>(".publish-channels");
  const publishNote = root.querySelector<HTMLElement>(".publish-note");
  const publishActions = root.querySelector<HTMLElement>(".publish-actions");
  const wizardBack = root.querySelector<HTMLButtonElement>('[data-action="wizard-back"]');
  const wizardToCardnews = root.querySelector<HTMLButtonElement>('[data-action="wizard-to-cardnews"]');
  const wizardBackToCopy = root.querySelector<HTMLButtonElement>('[data-action="wizard-back-to-copy"]');
  const wizardToShortform = root.querySelector<HTMLButtonElement>('[data-action="wizard-to-shortform"]');
  const wizardBackToCardnews = root.querySelector<HTMLButtonElement>('[data-action="wizard-back-to-cardnews"]');
  const cardnewsPanel = root.querySelector<HTMLElement>(".cardnews-panel");
  const shortformPanel = root.querySelector<HTMLElement>(".shortform-panel");
  const completePanel = root.querySelector<HTMLElement>(".complete-panel");
  const completeNote = root.querySelector<HTMLElement>(".complete-panel__note");
  const completeThumbs = root.querySelector<HTMLElement>(".complete-panel__thumbs");
  const aiSettingsToggle = root.querySelector<HTMLButtonElement>('[data-action="toggle-ai-settings"]');
  const aiSettingsSlot = root.querySelector<HTMLElement>(".brief-ai-settings-slot");
  const studioModels = root.querySelector<HTMLElement>(".studio-models");
  const cardStepNote = root.querySelector<HTMLElement>('[data-step-model-note="cardNews"]');
  const shortFormStepNote = root.querySelector<HTMLElement>('[data-step-model-note="shortForm"]');
  const videoPicksBox = root.querySelector<HTMLElement>(".shortform-picks");
  const videoPicksCount = root.querySelector<HTMLElement>(".shortform-picks__count");
  const videoPicksList = root.querySelector<HTMLElement>(".shortform-picks__list");
  const videoPicksNote = root.querySelector<HTMLElement>(".shortform-picks__note");
  const cardnewsStatus = root.querySelector<HTMLElement>(".cardnews-status");
  const cardnewsSource = root.querySelector<HTMLElement>(".cardnews-source");
  const publishStatus = root.querySelector<HTMLElement>(".publish-status");

  if (!form || !formStatus || !topicInput || !wizardBack || !wizardToCardnews || !wizardBackToCopy
    || !wizardToShortform || !wizardBackToCardnews || !cardnewsPanel
    || !shortformPanel || !completePanel || !completeNote || !completeThumbs
    || !aiSettingsToggle || !aiSettingsSlot || !studioModels || !cardStepNote || !shortFormStepNote
    || !cardnewsStatus || !cardnewsSource || !publishStatus
    || !authorInput || !apiKeyInput || !providerLabel || !checkModelsButton || !modelSelect || !modelSelectWrap || !modelStatus
    || !briefPhoto || !briefPhotoImage || !briefPhotoTitle || !briefPhotoMeta || !draftPanel || !draftUnverified || !knownFactsField || !knownFactsInput
    || !knownFactsCount || !factSourceField || !factSourceInput || !factSourceNote
    || !emptyPanel || !outputLabel || !outputCount || !titleInput
    || !contentInput || !mediaStatus || !mediaPreview || !videoElement
    || !imageButton || !imageCount || !cardApiKeyInput || !cardProviderLabel
    || !checkCardModelsButton || !cardModelSelect || !cardModelSelectWrap || !cardModelStatus
    || !videoProviderSelect || !videoApiKeyInput || !videoKeyStatus
    || !videoButton || !saveButton || !draftSaveButton || !draftSaveStatus || !tagList || !tagAdd
    || !tagInput || !renderPanel || !renderElapsed || !renderStages || !stepsList
    || !promptInput || !scriptInput || !cutGrid || !cardEditorRoot
    || !publishPanel || !publishCopy || !publishSource
    || !publishTags || !publishThumbs || !publishChannels || !publishNote || !publishActions
    || !copySlotModelDetail || !cardSlotModelDetail || !videoSlotModelDetail) {
    throw new Error("콘텐츠 스튜디오 화면을 초기화하지 못했습니다.");
  }

  let brief: ContentBrief | undefined;
  let draft: GeneratedCopy | undefined;
  let imageUrl: string | undefined;
  let shotstackImageUrl: string | undefined;
  /** 출처를 새긴 사본. 원본 주소와 규격이 같으면 다시 만들지 않도록 기억해 둔다. */
  const attributedCopies = new Map<string, { url: string }>();
  let video: RenderStatus | undefined;
  let copyProvider: ContentBrief["provider"] | undefined;
  let copyModel: string | undefined;
  let cardProvider: CardNewsProvider | undefined;
  let cardModel: string | undefined;
  let serverCopyProvider: ContentBrief["provider"] | undefined;
  let serverCopyModel: string | undefined;
  let serverCardProvider: CardNewsProvider | undefined;
  let serverCardModel: string | undefined;
  let serverCopyOptions: ProviderStatus[] = [];
  let serverCardOptions: ProviderStatus[] = [];
  let serverVideoReady = false;
  let studioConfigReady: Promise<void> = Promise.resolve();
  let busy: BusyKind = "";
  let saved = false;
  /** 현재 화면의 소유자. 로그아웃 뒤 다른 계정이 앞사람 임시저장본을 보지 않게 구분한다. */
  let activeOwnerId = getCurrentUser()?.id;
  /** 저장 뒤 배포 기록을 같은 게시물에 연결하기 위한 서버 식별자. */
  let savedPostId: string | undefined;
  /** 편집 가능한 해시태그. 초안 생성 시 AI 원본으로 초기화하고 저장 시 이 값을 보낸다. */
  let tags: string[] = [];
  /**
   * 카드뉴스 컷. 관광 사진과 AI 그림이 한 자리에 섞이므로 컷마다 출처를 함께 든다.
   * 출처를 전체에 하나만 두면 관광 사진이 표기를 잃거나 AI 그림에 관광공사 표기가 붙는다.
   */
  let cuts: { url: string; source: PostImageSource }[] = [];
  /**
   * 영상에 넣을 컷 번호. undefined 는 아직 고르지 않았다는 뜻이라 앞에서부터 채운다 —
   * 「고른 적 없음」과 「하나도 안 고름」을 구별해야, 사진이 새로 담겼을 때 기본값으로 되돌릴 수 있다.
   */
  let videoPicks: number[] | undefined;
  let phase: Phase = "empty";
  let published = false;
  let publishResults = new Map<string, PublishResult>();
  const selected = new Set(CHANNELS.filter((channel) => channel.defaultSelected).map((channel) => channel.id));
  /** 채널별 크롭 위치. 기본은 가운데라 값이 없으면 center로 읽는다. */
  const anchors = new Map<string, CropPosition>();
  /** 캔버스에 그릴 첫 컷. 로드가 끝나야 비율을 알 수 있어 캐시해 둔다. */
  let cropSource: HTMLImageElement | undefined;
  /** 컷 주소별로 한 번만 읽는다. 규격 미리보기가 컷 수 × 채널 수만큼 그리기 때문이다. */
  const canvasImages = new Map<string, HTMLImageElement>();
  /** 관광 데이터 화면에서 건네받아 홍보 글과 함께 저장할 원본 사진. */
  /**
  * 사진첩에서 넘어온 원본 사진들. 서랍에서 여러 장을 담아 보낼 수 있다.
  * 카드뉴스는 전부 컷으로 쓰고, 숏폼과 출처 표기는 첫 장만 쓴다 — 결정문 29절.
  */
  let selectedPhotos: StudioPhotoSelection[] = [];
  /** 피드와 배포 화면에서 API 원본과 AI 생성 이미지를 구분할 출처 정보. */
  let imageSource: PostImageSource | undefined;

  /**
   * 프롬프트·대본 글만 다시 뽑는다.
   *
   * 그림이나 영상은 건드리지 않는다 — 마음에 드는 글이 나올 때까지 몇 번 눌러 보는 자리이고,
   * 누를 때마다 그림이 쌓이거나 렌더 비용이 나가면 그러기 어렵다.
   * 만들어진 그림·영상을 바꾸는 것은 아래 「카드뉴스 만들기」·「숏폼 만들기」가 맡는다.
   */
  const regenerateDraftText = async (
    field: "cardNewsPromptKo" | "shortFormScript",
    box: HTMLTextAreaElement,
    button: HTMLButtonElement | null,
    status: HTMLElement,
  ): Promise<void> => {
    if (!brief || !draft) {
      setStatus(status, "먼저 문구를 만들어 주세요.", "error");
      return;
    }
    const label = button?.textContent ?? "";
    if (button) {
      button.disabled = true;
      button.textContent = "만드는 중입니다…";
    }
    setStatus(status, "다시 만들고 있습니다.");
    try {
      const key = apiKeyInput.value.trim();
      const next = await generateCopy(brief, key || undefined, key ? copyModel : serverCopyModel);
      // 글 두 벌만 갈아 끼운다. 제목·본문·해시태그는 이미 손봤을 수 있어 건드리지 않는다.
      draft = { ...draft, cardNewsPrompt: next.cardNewsPrompt, cardNewsPromptKo: next.cardNewsPromptKo, shortFormScript: next.shortFormScript };
      box.value = field === "cardNewsPromptKo" ? next.cardNewsPromptKo : next.shortFormScript;
      // 새 글로 채웠으니 「되돌려 놓았습니다」는 더 이상 지금 이야기가 아니다.
      clearNotice(box);
      setStatus(status, "다시 만들었습니다. 마음에 들면 아래에서 만들어 주세요.", "success");
    } catch (error) {
      setStatus(status, errorMessage(error), "error");
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = label;
      }
    }
  };

  const regenerateFromPrompt = (): void => {
    void regenerateDraftText("cardNewsPromptKo", promptInput, root.querySelector('[data-action="regen-prompt"]'), cardnewsStatus);
  };

  const rerenderFromScript = (): void => {
    void regenerateDraftText("shortFormScript", scriptInput, root.querySelector('[data-action="regen-script"]'), mediaStatus);
  };

  const copyToClipboard = async (text: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(publishStatus, `${label}를 클립보드에 복사했습니다.`, "success");
    } catch {
      setStatus(publishStatus, "클립보드 복사를 사용할 수 없는 환경입니다.", "error");
    }
  };

  /** 컷 단위 반복 렌더. 응답이 1건이면 1개만 그리고 CUT 라벨도 생략한다. */
  const renderCuts = (applySrc = true): void => {
    cutGrid.innerHTML = cuts.map(({ url, source }, index) => {
      const safeUrl = safeMediaUrl(url);
      return `
      <figure class="cut">
        <img class="cut__image" alt="카드뉴스 ${index + 1}번째 컷"${applySrc && safeUrl ? ` src="${escapeHtml(safeUrl)}"` : ""} />
        <figcaption class="cut__meta">
          <span class="cut__label">${cuts.length > 1 ? `CUT ${String(index + 1).padStart(2, "0")} · ` : ""}${escapeHtml(source.kind === "tourism-api" ? "관광사진" : "AI 생성")}</span>
          <span class="cut__actions">
            <button class="cut__action" type="button" data-cut-action="edit" data-cut-index="${index}">편집</button>${source.kind === "tourism-api" ? "" : `
            <button class="cut__action" type="button" data-cut-action="regenerate" data-cut-index="${index}">재생성</button>
            `}</span>
        </figcaption>
      </figure>`;
    }).join("");
  };

  /** 자르는 위치는 채널·컷마다 따로 둔다. 사진마다 담긴 것이 다른 자리에 있기 때문이다. */
  const anchorKey = (channelId: string, cutIndex: number): string => `${channelId}:${cutIndex}`;
  const anchorFor = (channelId: string, cutIndex: number): CropPosition => anchors.get(anchorKey(channelId, cutIndex)) ?? "center";
  /** 채널마다 지금 보고 있는 컷. 피드처럼 한 장씩 보여주므로 어느 장인지 기억해야 한다. */
  const shownCut = new Map<string, number>();
  const shownCutFor = (channelId: string): number => Math.min(shownCut.get(channelId) ?? 0, Math.max(cuts.length - 1, 0));

  /**
   * 크롭 영역을 목표 규격까지 키워야 하는 배율. 1보다 크면 확대 저장이다.
   * 채널마다 손으로 켜지 않고 원본 크기에서 계산해 기준을 하나로 유지한다.
   */
  const upscaleFactor = (channel: Channel, cutIndex: number): number => {
    const source = loadedCut(cutIndex);
    if (channel.asset !== "image" || !channel.size || !source) return 1;
    return Math.max(channel.size.width / source.naturalWidth, channel.size.height / source.naturalHeight);
  };

  /**
   * 원본과 목표 비율을 비교해 잘리는 축을 구한다. 잘리지 않으면 조정 UI를 감춘다.
   * 컷마다 따로 구한다 — 가로 사진은 좌우가, 세로 사진은 위아래가 잘리므로
   * 첫 컷 기준으로 정하면 세로 사진에 「좌·가운데·우」 같은 맞지 않는 단추가 나온다.
   */
  const cropAxisFor = (channel: Channel, cutIndex: number): CropAxis => {
    const image = loadedCut(cutIndex);
    if (channel.asset !== "image" || !channel.size || !image) return "none";
    const source = image.naturalWidth / image.naturalHeight;
    const target = channel.size.width / channel.size.height;
    if (Math.abs(source - target) < 0.01) return "none";
    return target < source ? "horizontal" : "vertical";
  };

  /**
   * 캔버스가 읽을 수 있는 형태로 사진 하나를 불러온다.
   * cropSource 캐시는 미리보기가 반복해서 쓰는 첫 컷만 담는다 —
   * 저장할 때 컷 전부를 훑는 경로까지 이 한 칸을 두고 다투면 매번 캐시가 어긋난다.
   */
  /** 캔버스가 읽을 수 있는 주소. 외부 호스트는 CORS 헤더가 없어 서버 프록시를 거친다. */
  const canvasUrl = (rawUrl: string | undefined): string | undefined => {
    const original = safeMediaUrl(rawUrl);
    if (!original) return undefined;
    return new URL(original, window.location.origin).origin === window.location.origin
      ? original
      : `/api/content-studio/source-image?url=${encodeURIComponent(original)}`;
  };

  /** 이미 읽어 둔 컷. 크기를 알아야 자르는 축·확대 배율을 정할 수 있다. */
  const loadedCut = (index: number): HTMLImageElement | undefined => {
    const url = canvasUrl(cuts[index]?.url);
    return url ? canvasImages.get(url) : undefined;
  };

  const loadImageForCanvas = async (rawUrl: string | undefined, cacheable: boolean): Promise<HTMLImageElement | undefined> => {
    const url = canvasUrl(rawUrl);
    if (!url) return undefined;
    const known = canvasImages.get(url);
    if (known) {
      if (cacheable) cropSource = known;
      return known;
    }
    const image = new Image();
    // 미디어가 외부로 옮겨져도 캔버스가 오염되지 않도록 CORS 모드로 읽는다.
    image.crossOrigin = "anonymous";
    image.dataset.url = url;
    await new Promise<void>((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("미리보기 원본을 불러오지 못했습니다.")), { once: true });
      image.src = url;
    });
    canvasImages.set(url, image);
    if (cacheable) cropSource = image;
    return image;
  };

  const loadCropSource = (): Promise<HTMLImageElement | undefined> => loadImageForCanvas(cuts[0]?.url, true);

  const specText = (channel: Channel): string => {
    if (channel.asset === "feed") return `문구 + 이미지 ${cuts.length} + 영상 ${video?.url ? 1 : 0}`;
    if (!channel.size) return "";
    const size = `${channel.size.width} × ${channel.size.height}`;
    if (channel.asset === "video") return `${size} · MP4`;
    return `${size} · JPG ×${cuts.length}`;
  };

  const cropPanel = (channel: Channel): string => {
    if (channel.asset === "feed") {
      return `<p class="crop__note">${escapeHtml(FEED_CROP_NOTE)}</p>`;
    }
    // 영상은 렌더 규격에 맞춰 미리 자른 사진으로 만들어지므로, 여기서 크롭을 다시 고를 여지가 없다.
    if (channel.asset === "video") {
      return `
              <span class="crop__label">RENDER · ${escapeHtml(channel.size ? `${channel.size.width}×${channel.size.height}` : "완성본")}</span>
              ${video?.url
                ? `<video class="crop__video" src="${escapeHtml(safeMediaUrl(video.url) ?? "")}" preload="metadata" muted playsinline></video>`
                : '<p class="crop__missing">숏폼 영상이 아직 없습니다.</p>'}
              <p class="crop__note">${escapeHtml(VIDEO_CROP_NOTE)}</p>`;
    }
    if (!cuts.length) {
      return `
              <span class="crop__label">${escapeHtml(CROP_LABELS.none)}</span>
              <p class="crop__missing">카드뉴스 이미지가 없습니다. 생성 단계에서 먼저 만들어 주세요.</p>`;
    }

    const index = shownCutFor(channel.id);
    const axis = cropAxisFor(channel, index);
    const anchor = anchorFor(channel.id, index);
    const factor = upscaleFactor(channel, index);
    const shownImage = loadedCut(index);
    const sourceLabel = shownImage ? ` · 원본 ${shownImage.naturalWidth}×${shownImage.naturalHeight}` : "";
    // 자르는 위치는 지금 보고 있는 컷에만 적용된다. 사진마다 담긴 것이 다른 자리에 있다.
    const anchorRow = axis === "none" ? "" : `
              <div class="crop__anchors" role="group" aria-label="크롭 위치">${ANCHORS
                .map((value) => `<button class="crop__anchor" type="button" data-anchor="${value}" data-anchor-channel="${escapeHtml(channel.id)}" aria-pressed="${value === anchor}">${escapeHtml(ANCHOR_LABELS[axis][value])}</button>`)
                .join("")}
              </div>`;

    // 피드처럼 한 장씩 보여준다. 여러 장을 늘어놓으면 각 장이 작아져 어떻게 잘리는지 안 보이고,
    // 자르는 위치를 사진마다 따로 정하려면 지금 어느 장을 보고 있는지가 분명해야 한다.
    const canvasGrid = cuts.length > 1
      ? `<div class="crop__cuts">
                <div class="crop__cuts-frame">
                  <canvas class="crop__canvas" data-canvas-channel="${escapeHtml(channel.id)}" data-canvas-cut="${index}"></canvas>
                  <button class="crop__cuts-arrow crop__cuts-arrow--prev" type="button" data-crop-step="-1" aria-label="이전 컷"${index === 0 ? " disabled" : ""}>‹</button>
                  <button class="crop__cuts-arrow crop__cuts-arrow--next" type="button" data-crop-step="1" aria-label="다음 컷"${index === cuts.length - 1 ? " disabled" : ""}>›</button>
                </div>
                <span class="crop__cut-label">${index + 1} / ${cuts.length}${index === 0 ? " · 대표" : ""}</span>
              </div>`
      : `<canvas class="crop__canvas" data-canvas-channel="${escapeHtml(channel.id)}" data-canvas-cut="0"></canvas>`;

    return `
              <span class="crop__label">${escapeHtml(CROP_LABELS[axis] + sourceLabel)}${cuts.length > 1 ? ` · ${cuts.length}장` : ""}</span>
              ${canvasGrid}${anchorRow}
              <p class="crop__note">${escapeHtml(CROP_NOTES[axis])}</p>
              ${factor > UPSCALE_THRESHOLD ? `<p class="crop__warning">▲ ${escapeHtml(upscaleWarning(factor))}</p>` : ""}`;
  };

  const channelActions = (channel: Channel): string => {
    if (channel.asset === "feed") return "";
    const copyLabel = channel.asset === "video" ? "대본 복사" : "문구 복사";
    const hasFile = channel.asset === "video" ? Boolean(video?.url) : cuts.length > 0;
    return `
              <span class="channel-card__actions">
                <button class="channel-card__action" type="button" data-download="${escapeHtml(channel.id)}"${hasFile ? "" : " disabled"}>내려받기</button>
                <button class="channel-card__action" type="button" data-copy="${escapeHtml(channel.id)}">${copyLabel}</button>
              </span>`;
  };

  const channelCard = (channel: Channel): string => {
    const isOn = selected.has(channel.id);
    const result = publishResults.get(channel.id);
    const resultLink = result?.remoteUrl && safeMediaUrl(result.remoteUrl)
      ? `<a class="channel-card__remote" href="${escapeHtml(safeMediaUrl(result.remoteUrl) ?? "")}" target="_blank" rel="noopener noreferrer">게시물 열기 ↗</a>`
      : "";
    const body = result
      ? `
              <span class="channel-card__result" data-status="${result.status}">${escapeHtml(result.message)}</span>
              ${resultLink}
              ${result.status === "manual" || result.status === "failed" ? channelActions(channel) : ""}`
      : published
      ? `
              <span class="channel-card__result">${channel.mode === "auto"
                ? "게시 완료"
                : isOn ? `다운로드 준비됨${cuts.some((_, index) => upscaleFactor(channel, index) > UPSCALE_THRESHOLD) ? " · 확대 저장" : ""}` : "선택하지 않음"}</span>
              ${channel.mode !== "auto" && !isOn
                ? `<button class="channel-card__action" type="button" data-prepare="${escapeHtml(channel.id)}">지금 준비하기</button>`
                : channelActions(channel)}`
      : isOn
        ? `<div class="crop">${cropPanel(channel)}</div>${channelActions(channel)}`
        : '<p class="channel-card__hint">선택하면 규격 미리보기가 열립니다</p>';

    const mark = result
      ? `<span class="channel-card__mark" data-done="${result.status !== "failed"}" data-status="${result.status}">${result.status === "published" ? "✓" : result.status === "manual" ? "↓" : "!"}</span>`
      : published
      ? `<span class="channel-card__mark" data-done="${channel.mode === "auto" || isOn}">${channel.mode === "auto" ? "✓" : isOn ? "↓" : ""}</span>`
      : `<input class="channel-card__check" type="checkbox" id="channel-${escapeHtml(channel.id)}" data-channel="${escapeHtml(channel.id)}"${isOn ? " checked" : ""} />`;

    return `
        <div class="channel-card" data-channel-card="${escapeHtml(channel.id)}" data-mode="${channel.mode}" data-selected="${isOn}">
          <div class="channel-card__head">
            ${mark}
            <span class="channel-card__id">
              <label class="channel-card__name" for="channel-${escapeHtml(channel.id)}">${escapeHtml(channel.name)}</label>
              <span class="channel-card__note">${escapeHtml(channel.note)}</span>
            </span>
            <span class="channel-card__spec">${escapeHtml(specText(channel))}</span>
          </div>
          ${body}
        </div>`;
  };

  const renderChannels = (): void => {
    const auto = CHANNELS.filter((channel) => channel.mode === "auto");
    const social = CHANNELS.filter((channel) => channel.mode === "social");
    const manual = CHANNELS.filter((channel) => channel.mode === "manual");
    const socialOn = social.filter((channel) => selected.has(channel.id)).length;
    const manualOn = manual.filter((channel) => selected.has(channel.id)).length;

    publishChannels.innerHTML = `
      <section class="publish-group">
        <div class="publish-group__head">
          <span class="publish-group__label">AUTO · 자동 게시</span>
          <span class="publish-group__count">${auto.length}개</span>
        </div>
        <div class="publish-group__grid">${auto.map(channelCard).join("")}
        </div>
      </section>
      <section class="publish-group">
        <div class="publish-group__head">
          <span class="publish-group__label">SOCIAL · 연결 계정에 실제 게시</span>
          <span class="publish-group__count">${social.length}개 중 ${socialOn}개 선택</span>
        </div>
        <div class="publish-group__grid">${social.map(channelCard).join("")}
        </div>
      </section>
      <section class="publish-group">
        <div class="publish-group__head">
          <span class="publish-group__label">MANUAL · 파일 준비 · 수동 업로드</span>
          <span class="publish-group__count">${manual.length}개 중 ${manualOn}개 선택</span>
        </div>
        <div class="publish-group__grid">${manual.map(channelCard).join("")}
        </div>
      </section>`;

    void paintPreviews();
  };

  /**
   * 선택된 채널의 캔버스를 채운다.
   * 사진 크기를 알아야 자르는 축·확대 배율·원본 표기가 정해지므로,
   * 아직 안 읽은 컷이 있으면 읽어 두고 화면을 한 번 다시 그린다.
   * 컷을 넘길 때마다 새 사진을 읽게 되므로 그때도 같은 길로 들어온다.
   */
  const paintPreviews = async (): Promise<void> => {
    const canvases = Array.from(publishChannels.querySelectorAll<HTMLCanvasElement>(".crop__canvas"));
    if (!canvases.length) return;

    let learned = false;
    for (const canvas of canvases) {
      const cutIndex = Number(canvas.dataset.canvasCut ?? 0);
      const cut = cuts[cutIndex];
      if (!cut || loadedCut(cutIndex)) continue;
      if (await loadImageForCanvas(cut.url, cutIndex === 0).catch(() => undefined)) learned = true;
    }
    if (learned) {
      renderChannels();
      return;
    }
    for (const canvas of canvases) {
      const channel = CHANNELS.find((item) => item.id === canvas.dataset.canvasChannel);
      if (!channel?.size) continue;
      const cutIndex = Number(canvas.dataset.canvasCut ?? 0);
      const cut = cuts[cutIndex];
      if (!cut) continue;
      const image = await loadImageForCanvas(cut.url, cutIndex === 0).catch(() => undefined);
      if (!image) continue;
      // 출처는 컷마다 따진다. 관광사진과 AI 그림이 섞여 있으면 첫 컷 기준으로는 틀린다.
      drawCrop(canvas, image, previewSize(channel.size), anchorFor(channel.id, cutIndex), cut.source.kind === "tourism-api");
    }
  };

  const downloadForChannel = async (channel: Channel): Promise<void> => {
    if (channel.asset === "video") {
      const videoUrl = safeMediaUrl(video?.url);
      if (videoUrl) triggerDownload(videoUrl, `${channel.id}.mp4`);
      return;
    }
    if (!cuts.length || !channel.size) return;
    try {
      // 담은 컷을 모두 내려받는다. 카드뉴스는 여러 장이 한 묶음이라 한 장만 주면 쓸 수 없다.
      // 파일 이름에 순번을 넣어 올리는 순서를 알아볼 수 있게 한다.
      let saved = 0;
      for (const [index, cut] of cuts.entries()) {
        const image = await loadImageForCanvas(cut.url, index === 0);
        if (!image) continue;
        const canvas = document.createElement("canvas");
        drawCrop(canvas, image, channel.size, anchorFor(channel.id, index), cut.source.kind === "tourism-api");
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
        if (!blob) continue;
        const objectUrl = URL.createObjectURL(blob);
        const order = cuts.length > 1 ? `-${String(index + 1).padStart(2, "0")}` : "";
        triggerDownload(objectUrl, `${channel.id}-${channel.size.width}x${channel.size.height}${order}.jpg`);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
        saved += 1;
      }
      if (saved === 0) throw new Error("원본 이미지를 불러오지 못했습니다.");
      setStatus(publishStatus, `${channel.name} 규격(${channel.size.width}×${channel.size.height})으로 ${saved}장 내려받았습니다.`, "success");
    } catch {
      // 캔버스가 막히면 크롭을 포기하고 원본을 그대로 내려받는다.
      const original = safeMediaUrl(cuts[0]?.url);
      if (!original) {
        setStatus(publishStatus, "원본 이미지를 불러오지 못했습니다.", "error");
        return;
      }
      triggerDownload(original, "card-news-original");
      // 이 길로 내려간 사진에는 출처가 새겨져 있지 않다. 공공누리 제1유형은 출처 표시가
      // 이용 조건이므로, 자동으로 넣지 못했다는 사실과 직접 밝혀야 한다는 것을 알린다.
      const credit = cuts.some((cut) => cut.source.kind === "tourism-api")
        ? " 이 사진에는 출처가 새겨지지 않았으니, 올리실 때 「한국관광공사 관광사진 API」와 촬영 위치를 직접 밝혀 주세요."
        : "";
      setStatus(publishStatus, `${channel.name} 규격으로 자르지 못해 원본 이미지를 그대로 내려받았습니다.${credit}`, "error");
    }
  };

  /** SNS가 직접 가져갈 수 있도록 선택 채널 규격의 JPEG를 서버 공개 경로에 저장한다. */
  const preparePublishingAssets = async (): Promise<Record<string, string>> => {
    const imageChannels = CHANNELS.filter((channel) => (
      channel.id === "instagram-feed" || channel.id === "instagram-story" || channel.id === "facebook"
    ) && selected.has(channel.id));
    if (imageChannels.length === 0) return {};
    const image = await loadCropSource();
    if (!image) return {};
    const assets: Record<string, string> = {};
    for (const channel of imageChannels) {
      if (!channel.size) continue;
      const canvas = document.createElement("canvas");
      drawCrop(canvas, image, channel.size, anchorFor(channel.id, 0), imageSource?.kind === "tourism-api");
      const stored = await storeAttributedImage(canvas.toDataURL("image/jpeg", 0.92));
      assets[channel.id] = stored.url;
    }
    return assets;
  };

  /**
   * 피드에 실을 사진에 출처를 새겨 서버에 둔다.
   * 자르지 않고 원본 화면 그대로 새기므로 피드에 보이는 구도는 원본과 같다.
   * 새기지 못하면 undefined를 돌려주고 부르는 쪽이 원본 주소로 돌아간다.
   * 출처 한 줄 때문에 저장을 막을 일은 아니다.
   */
  const attributedCopy = async (rawUrl: string, cacheable: boolean): Promise<{ url: string } | undefined> => {
    const cached = attributedCopies.get(rawUrl);
    if (cached) return cached;
    try {
      const image = await loadImageForCanvas(rawUrl, cacheable);
      if (!image) return undefined;
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) return undefined;
      context.drawImage(image, 0, 0);
      drawSourceAttribution(context, canvas);
      const stored = await storeAttributedImage(canvas.toDataURL("image/jpeg", 0.92));
      attributedCopies.set(rawUrl, stored);
      return stored;
    } catch {
      return undefined;
    }
  };

  const attributedImage = async (): Promise<{ url: string } | undefined> => {
    if (imageSource?.kind !== "tourism-api" || !imageUrl) return undefined;
    return attributedCopy(imageUrl, true);
  };

  /**
   * 저장할 컷 목록. 관광사진은 출처를 새긴 판본으로 바꾼다.
   * 대표 컷 하나만 새기면 자세히 보기에 깔리는 나머지 관광사진이 출처 없이 공개된다 —
   * 공공누리 제1유형은 출처 표시가 이용 조건이므로 담은 장수만큼 모두 새겨야 한다.
   * AI 그림은 관광공사 저작물이 아니라 새길 출처가 없으므로 원본 주소를 그대로 둔다.
   */
  const attributedCutUrls = async (): Promise<string[]> => Promise.all(cuts.map(async (cut, index) => {
    if (cut.source.kind !== "tourism-api") return cut.url;
    const stored = await attributedCopy(cut.url, index === 0);
    return stored?.url ?? cut.url;
  }));

  /**
   * 영상에 실제로 들어갈 컷 번호를 누른 순서대로 돌려준다.
   * 고른 적이 없거나 사진이 줄어 못 쓰게 되면 앞에서부터 채운다.
   */
  const videoPickList = (): number[] => {
    const fallback = cuts.slice(0, MAX_VIDEO_CUTS).map((_, index) => index);
    if (!videoPicks) return fallback;
    const kept = videoPicks.filter((index) => index < cuts.length).slice(0, MAX_VIDEO_CUTS);
    return kept.length ? kept : fallback;
  };

  /** 고른 장수로 영상이 몇 초가 되는지. 서버의 계산과 같은 식이라 안내와 결과가 어긋나지 않는다. */
  const videoSeconds = (count: number): number => Math.max(VIDEO_MINIMUM_SECONDS, VIDEO_SECONDS_PER_CUT * count);

  /**
   * 어느 사진인지 알아볼 이름. 그림만 늘어놓으면 비슷한 바다 사진 다섯 장을 구별할 수 없다.
   * 관광사진은 담을 때 쓴 제목이 있고, 없으면 촬영지가 그 자리를 대신한다.
   */
  const videoPickName = (source: PostImageSource): string => {
    if (source.kind !== "tourism-api") return `AI 생성 · ${source.provider}`;
    return source.title || source.location || `관광사진 · ${source.provider}`;
  };

  /** 소수점이 남을 때만 자릿수를 보인다 — 「7.5초」는 필요하지만 「6.0초」는 군더더기다. */
  const secondsText = (value: number): string => (
    Number.isInteger(value) ? `${value}초` : `${value.toFixed(1)}초`
  );

  /**
   * 영상에 넣을 사진을 고르는 자리. 사진을 담은 순서 그대로 늘어놓고 눌러서 넣고 뺀다.
   * 자르기 판이 아니라 여기에 둔다 — 영상을 만드는 자리에서 바로 정하는 편이,
   * 채널마다 있는 자르기 판 중 하나를 찾아 들어가는 것보다 짧다.
   */
  const renderVideoPicks = (): void => {
    if (!videoPicksBox || !videoPicksCount || !videoPicksList || !videoPicksNote) return;
    videoPicksBox.hidden = cuts.length < 2;
    if (videoPicksBox.hidden) {
      // 숨기기만 하면 앞 홍보물의 썸네일이 그대로 남아, 사진을 지운 뒤에도 그 그림들을 붙잡고 있는다.
      videoPicksList.innerHTML = "";
      return;
    }
    const picked = videoPickList();
    videoPicksCount.textContent = ` ${picked.length} / ${Math.min(cuts.length, MAX_VIDEO_CUTS)}`;
    videoPicksList.innerHTML = cuts.map((cut, index) => {
      const order = picked.indexOf(index);
      const on = order >= 0;
      // 상한에 닿으면 안 고른 것들을 눌러도 소용이 없다. 눌리지 않게 해 두어 먼저 알린다.
      const full = !on && picked.length >= MAX_VIDEO_CUTS;
      const name = videoPickName(cut.source);
      return `
        <li>
          <button
            class="shortform-pick"
            type="button"
            data-video-pick="${index}"
            aria-pressed="${on}"
            ${full ? "disabled" : ""}
            aria-label="${escapeHtml(name)}${on ? ` · 영상 ${order + 1}번째로 넣음` : " · 안 넣음"}">
            <span class="shortform-pick__frame">
              <img src="${escapeHtml(cut.url)}" alt="" loading="lazy" />
              <span class="shortform-pick__order" aria-hidden="true">${on ? order + 1 : ""}</span>
            </span>
            <span class="shortform-pick__name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
          </button>
        </li>`;
    }).join("");
    const total = videoSeconds(picked.length);
    /**
     * 한 줄로 끝낸다. 늘 떠 있는 안내라 길면 읽지 않게 된다.
     *
     * 「N장 중」은 담은 관광사진과 AI 그림이 함께 늘어서기 때문에 필요하다 —
     * 안 적으면 담은 것보다 많아 보인다. 나머지는 고를 때마다 바뀌는 값만 남긴다.
     */
    videoPicksNote.textContent = picked.length < 2
      ? `${cuts.length}장 중 ${picked.length}장 · ${secondsText(total)} 영상`
      : `${cuts.length}장 중 ${picked.length}장 · ${secondsText(total)} 영상 · 한 장 ${secondsText(total / picked.length)}씩 · 번호는 누른 순서입니다`;
  };

  /**
   * 영상에 넣을 사진. 렌더 규격으로 미리 잘라 렌더 쪽이 다시 자르지 않게 하고,
   * 관광 사진이면 확대 효과가 먹지 않을 만큼 안쪽으로 들여 오른쪽 위에 출처를 새긴다.
   * 이 사진들은 우리 서버에 두지 않고 요청에 실어 보내 렌더 쪽이 직접 받아 두게 한다.
   *
   * 한 장씩 기다리지 않고 한꺼번에 그린다 — 다섯 장을 차례로 그리면 그만큼 늦게 시작한다.
   * 출처 표기 여부는 컷마다 따로 본다. 관광사진과 AI 사진이 섞여 담길 수 있다.
   */
  const renderVideoImages = async (): Promise<string[]> => {
    const size = CHANNELS.find((item) => item.id === "shortform")?.size;
    if (!size || !cuts.length) return [];
    const drawn = await Promise.all(videoPickList().map(async (index) => {
      const cut = cuts[index];
      if (!cut) return undefined;
      try {
        const image = await loadImageForCanvas(cut.url, true);
        if (!image) return undefined;
        const canvas = document.createElement("canvas");
        drawCrop(canvas, image, size, anchorFor("shortform", index), cut.source.kind === "tourism-api", SHORT_FORM_ATTRIBUTION);
        return canvas.toDataURL("image/jpeg", 0.92);
      } catch {
        return undefined;
      }
    }));
    return drawn.filter((value): value is string => Boolean(value));
  };

  const renderPublish = (): void => {
    if (imageSource) {
      publishSource.textContent = imageSourceLabel(imageSource);
      publishSource.dataset.kind = imageSource.kind;
      publishSource.hidden = false;
    } else {
      publishSource.textContent = "";
      delete publishSource.dataset.kind;
      publishSource.hidden = true;
    }
    publishCopy.textContent = contentInput.value.trim() || draft?.content || "";
    publishTags.innerHTML = tags.map((tag) => `<span class="draft-tags__chip draft-tags__chip--plain">${escapeHtml(tag)}</span>`).join("");
    publishThumbs.innerHTML = [
      ...cuts.map(({ url }, index) => {
        const safeUrl = safeMediaUrl(url);
        return safeUrl ? `<span class="publish-thumb"><img src="${escapeHtml(safeUrl)}" alt="카드뉴스 ${index + 1}번째 컷" /></span>` : "";
      }),
      safeMediaUrl(video?.url) ? `<span class="publish-thumb publish-thumb--video"><video src="${escapeHtml(safeMediaUrl(video?.url) ?? "")}" preload="metadata" muted playsinline></video></span>` : "",
    ].join("");

    renderChannels();

    const publishedCount = [...publishResults.values()].filter((result) => result.status === "published").length;
    const failedCount = [...publishResults.values()].filter((result) => result.status === "failed").length;
    const manualCount = CHANNELS.filter((channel) => channel.mode === "manual" && selected.has(channel.id)).length;
    publishNote.textContent = publishResults.size > 0
      ? `실제 게시 ${publishedCount}건 · 실패 ${failedCount}건 · 수동 업로드 ${manualCount}건.`
      : `연결한 SNS에는 실제 게시하고, 공개 게시 API가 없는 ${manualCount}개 채널은 파일로 준비합니다.`;

    publishActions.innerHTML = published
      ? `<button class="feed-link" type="button" data-action="feed">홍보물 피드에서 확인하기 →</button>
         <button class="save-action" type="button" data-action="restart">새 홍보물 만들기</button>`
      : `<button class="save-action" type="button" data-action="publish">${failedCount > 0 ? `실패한 ${failedCount}개 채널 다시 배포` : `선택한 ${selected.size}개 채널로 배포`}</button>`;
  };

  const renderTags = (): void => {
    tagList.innerHTML = tags.map((tag, index) => `
      <span class="draft-tags__chip">${escapeHtml(tag)}<button class="draft-tags__remove" type="button" data-tag-index="${index}" aria-label="${escapeHtml(tag)} 삭제">✕</button></span>`).join("");
  };

  const commitTag = (): void => {
    const raw = tagInput.value.trim().replace(/^#+/, "").replace(/\s+/g, "");
    tagInput.value = "";
    if (!raw) return;
    const tag = `#${raw}`;
    if (tags.includes(tag)) return;
    tags.push(tag);
    renderTags();
  };

  tagList.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const button = target?.closest<HTMLElement>(".draft-tags__remove");
    if (!button) return;
    const index = Number(button.dataset.tagIndex);
    if (!Number.isInteger(index)) return;
    tags.splice(index, 1);
    renderTags();
  });

  tagAdd.addEventListener("click", () => {
    tagInput.hidden = false;
    tagInput.focus();
  });

  /** Escape로 닫으면 곧이어 오는 blur가 값을 다시 확정하지 않도록 표시해 둔다. */
  let tagInputCancelled = false;

  tagInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      tagInputCancelled = true;
      tagInput.value = "";
      tagInput.hidden = true;
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitTag();
  });

  tagInput.addEventListener("blur", () => {
    if (!tagInputCancelled) commitTag();
    tagInputCancelled = false;
    tagInput.hidden = true;
  });

  /** 폴링 횟수로 경과 시간을 계산하고 status를 진행 단계로 옮긴다. */
  const renderProgress = (status: string, polls: number): void => {
    const elapsed = Math.max(0, (polls - 1) * (RENDER_POLL_INTERVAL_MS / 1_000));
    const limit = RENDER_MAX_POLLS * (RENDER_POLL_INTERVAL_MS / 1_000);
    renderElapsed.textContent = `경과 ${formatClock(elapsed)} / 최대 ${formatClock(limit)}`;

    const index = RENDER_STAGES.findIndex((stage) => stage.id === status);
    renderStages.innerHTML = RENDER_STAGES.map((stage, order) => {
      const state = status === "done" ? "done"
        : index < 0 ? (order === 0 ? "active" : "pending")
          : order < index ? "done" : order === index ? "active" : "pending";
      return `<li class="render-progress__stage" data-state="${state}">${escapeHtml(stage.name)}</li>`;
    }).join("");
  };

  /**
   * 01 칸을 켤 조건 — **사진을 담았는가.**
   *
   * ⚠️⚠️ 주제를 친 것은 **세지 않는다.** 타자마다 칸이 켜졌다 꺼졌다 하면 무엇이 끝났다는
   *    표시인지 흐려진다. 손으로 쓴 주제는 **문구가 나왔을 때** 01 이 done 으로 넘어가며
   *    한 번에 인정된다(아래 `if (!draft)` 를 지나면 01 은 늘 done 이다).
   * ⚠️ 사진만 예외인 이유 — 담는 순간 주제칸이 지역명으로 저절로 채워져 「입력했다」가
   *    이미 눈에 보이기 때문이다. 사람이 한 일이 화면에 남아 있는 유일한 경우다.
   */
  /**
   * 담당자의 지자체("전남광주통합특별시 광산구").
   *
   * ⚠️ 서버가 **사진 없이 주제만 적었을 때** 그 이름을 어느 지역에서 찾을지 가리는 데만 쓴다.
   *    이름만으로 찾으면 엉뚱한 곳이 걸려서(실측: 「무등산」 → 강남의 같은 이름 고깃집),
   *    지역을 모르면 서버가 아예 안 찾는다.
   */
  const briefRegion = (): string => {
    const user = getCurrentUser();
    if (!user) return "";
    return [user.province, user.district].filter(Boolean).join(" ").trim();
  };

  /**
   * 근거 없이 쓴 글이라는 표시.
   *
   * ⚠️ **서버가 알려 준 사실만 쓴다** — 모델에게 「지어냈니」라고 물으면 또 지어낸다.
   * ⚠️ 담당자가 「확실한 정보」를 적어 넣었으면 안 띄운다. 근거를 댄 것이다.
   * ⚠️ 문구를 다시 만들 때마다 갱신된다 — 근거가 생기면 저절로 사라져야 한다.
   */
  const showUnverifiedNotice = (grounding: GeneratedCopy["grounding"]): void => {
    const missing = grounding?.missing ?? [];
    // ⚠️ 사진을 담았으면 안 띄운다. 사진에 붙은 제목·촬영지로 장소를 찾았고, 못 찾았더라도
    //    화면에 사진이 있어 무엇을 두고 쓴 글인지 담당자가 이미 안다.
    if (!grounding || grounding.knownFacts || missing.length === 0 || selectedPhotos.length > 0) {
      draftUnverified.hidden = true;
      draftUnverified.textContent = "";
      return;
    }
    const names = missing.map((name) => `「${name}」`).join(", ");
    draftUnverified.textContent = `${names}에 대한 확인된 관광정보가 없어, 사실을 확인하지 못한 채 썼습니다.`
      + " 내용이 맞는지 직접 확인하고 고쳐 주세요."
      + " 위 「확실한 정보」 칸에 아는 사실을 적고 다시 만들면 그 범위 안에서 씁니다.";
    draftUnverified.hidden = false;
  };

  const hasBriefInput = (): boolean => selectedPhotos.length > 0;

  /**
   * 네 칸은 **끝난 것**을 채운다(✓). 테두리는 「지금 할 수 있는 것」이다.
   *
   *   01 주제 입력 — 「문구 만들기」를 **누른 순간** 채운다. 누른 시점에 입력은 이미 끝났고,
   *                 그것은 결과를 기다릴 필요 없이 지금 참이다. 그전에는 사진이 담겼으면 테두리.
   *   02 생성     — 문구가 **실제로 나와야** 채운다. 만드는 데 몇 초 걸려서, 누른 순간 채우면
   *                 아직 한 글자도 없는데 끝난 것처럼 보인다.
   *   03 검수     — 「배포 단계로 넘어가기」를 **누르면** 채운다. 결과물을 보고 있는 동안이
   *                 검수이고, 그 단추가 「다 봤다」는 뜻이다. 그 사이에는 테두리다.
   *   04 배포     — **실제로 게시해야** 채운다. 배포 화면에 들어선 것만으로는 아직 아니다.
   *
   * ⚠️ 칸마다 따로 세운다. 예전에는 상태마다 네 칸을 통째로 적어 돌려줬는데, 한 칸의 규칙을
   *    고치려면 여러 줄을 같이 고쳐야 해서 서로 어긋나기 쉬웠다.
   */
  const stepStates = (): StepState[] => {
    // ⚠️ 문구를 만들다 실패하면 draft 없이 busy 만 풀려, 01 은 다시 테두리로 돌아간다.
    const topic: StepState = draft || busy === "copy" ? "done"
      : hasBriefInput() ? "current" : "pending";
    const make: StepState = draft ? "done" : "pending";
    const check: StepState = phase === "publish" ? "done" : draft ? "current" : "pending";
    const deploy: StepState = published ? "done" : phase === "publish" ? "current" : "pending";
    return [topic, make, check, deploy];
  };

  /**
   * 「확실한 정보」에 얼마나 적었는지 센다.
   *
   * ⚠️ maxlength 만으로는 **조용히 멈춘다** — 붙여 넣은 글이 잘려도 화면은 그대로라
   *    담당자는 다 들어간 줄 안다. 남은 자리를 눈에 보이게 두어야 알아챈다.
   * ⚠️ 비어 있으면 아무것도 안 적는다. 안 쓰는 선택 칸에 숫자만 떠 있으면 시선만 끈다.
   */
  const syncKnownFactsCount = (): void => {
    const used = knownFactsInput.value.length;
    knownFactsCount.textContent = used === 0 ? "" : `${used} / ${KNOWN_FACTS_LIMIT}자`;
    knownFactsCount.dataset.full = String(used >= KNOWN_FACTS_LIMIT);
  };
  knownFactsInput.addEventListener("input", syncKnownFactsCount);

  /** 화면 상단 표시와 결과 영역 메타를 현재 상태에 맞춰 다시 그린다. */
  const syncState = (): void => {
    stepStates().forEach((state, index) => {
      const item = stepItems[index];
      if (item) item.dataset.state = state;
    });


    const assets = [draft, imageUrl, video?.url].filter(Boolean).length;
    outputLabel.textContent = assets === 0 ? "OUTPUT · 대기 중" : `OUTPUT · ${assets} / 3 완료`;
    outputCount.textContent = `${assets} / 3 ASSETS`;

    stepsList.innerHTML = stepMarkup(stepStates(), phase === "publish");
    emptyPanel.hidden = phase !== "empty";
    draftPanel.hidden = phase !== "review";
    cardnewsPanel.hidden = phase !== "review";
    shortformPanel.hidden = phase !== "review";
    renderVideoPicks();
    publishPanel.hidden = phase !== "publish";
    completePanel.hidden = !published;
    renderPanel.hidden = busy !== "video";
    saveButton.disabled = !draft || busy === "video";
    draftSaveButton.disabled = !draft || Boolean(busy);
    /**
     * 「확실한 정보」 칸은 **사진이 없을 때만** 보인다.
     * 사진에는 제목과 촬영지가 붙어 있어 서버가 그것으로 장소를 찾는다 — 손으로 적을 일이 없다.
     * ⚠️ renderSelectedPhotos 가 아니라 여기서 맞춘다. 그쪽은 사진이 바뀔 때만 도는데,
     *    이 칸은 **처음 들어왔을 때부터** 맞아야 한다.
     */
    knownFactsField.hidden = selectedPhotos.length > 0;
    syncKnownFactsCount();

    /**
     * 출처 칸 — **사진을 담으면 붙을 문구를 미리 채워 보여 준다.**
     *
     * ⚠️ 예전에는 「확실한 정보」와 함께 숨겼다. 그러면 사진 출처가 글에 붙는다는 것을
     *    **만들고 나서야** 알게 된다 — 붙기 전에 보이는 것이 이 칸의 쓸모다.
     * ⚠️ 저절로 채운 값은 **손대지 못하게 한다.** 사진에서 나온 값이라 여기서 고쳐도
     *    글에 붙는 것은 `cuts` 를 따라간다 — 고칠 수 있게 두면 고친 대로 나갈 줄 안다.
     * ⚠️ 사진을 빼면 저절로 채운 값만 지운다. 손으로 적어 둔 값은 그대로 둔다.
     */
    const photoSource = photoSourceText(selectedPhotos.map((photo) => ({
      kind: "tourism-api" as const, provider: photo.provider, location: photo.region,
    })));
    if (photoSource) {
      factSourceInput.value = photoSource;
      factSourceInput.readOnly = true;
      factSourceInput.dataset.auto = "true";
      factSourceNote.textContent = "(담은 사진에서 가져왔습니다 · 문구 끝에 붙습니다)";
    } else {
      if (factSourceInput.dataset.auto === "true") factSourceInput.value = "";
      delete factSourceInput.dataset.auto;
      factSourceInput.readOnly = false;
      factSourceNote.textContent = "(선택 · 가져온 곳 · 문구 끝에 붙습니다)";
    }

    /**
     * 초안이 있으면 이 단추는 「만들기」가 아니라 「다시 만들기」다. 이름으로 그렇게 말한다.
     *
     * 예전에는 이 아래에 「수정 후 재생성」이라는 단추를 따로 두고 눌리면 「준비 중입니다」라고 했다.
     * 다시 만드는 일은 이 단추가 이미 하고 있었다 — 없는 기능이 아니라 이름이 없었을 뿐이다.
     * 카드뉴스 단추도 같은 식으로 이름을 바꾼다.
     */
    if (submitButton) submitButton.textContent = draft ? "문구 다시 만들기" : "문구 만들기";

    // 검수 캡션. 사용자가 이미지를 실제로 확인하는 시점이라 배포 단계까지 기다리지 않고 여기서도 보여준다.
    // imageSource가 없는 옛 데이터는 아무것도 렌더하지 않는다.
    cardnewsSource.textContent = imageSource ? imageSourceLabel(imageSource) : "";
    cardnewsSource.hidden = !imageSource;

    if (phase === "publish") renderPublish();
  };

  const selectServerCopyOption = (): void => {
    const option = modelSelect.selectedOptions[0];
    const provider = option?.dataset.provider;
    if (!provider || !isCopyProvider(provider)) return;
    serverCopyProvider = provider;
    serverCopyModel = option.value;
    const providerName = PROVIDER_LABELS[provider];
    providerLabel.textContent = ` · 서버 ${providerName}`;
    copySlotModelDetail.textContent = `${providerName} · ${option.value}`;
    storeModel("copy", { scope: "server", provider, model: option.value });
  };

  const showServerCopyOptions = (): boolean => {
    if (serverCopyOptions.length === 0) {
      modelSelectWrap.hidden = true;
      providerLabel.textContent = "";
      copySlotModelDetail.textContent = "서버 API 키 설정 필요";
      setStatus(modelStatus, "사용 가능한 서버 문구 AI가 없습니다. 내 API 키를 입력해 주세요.", "error");
      return false;
    }
    modelSelect.innerHTML = serverCopyOptions.map((item) => {
      const providerName = PROVIDER_LABELS[item.id as ContentBrief["provider"]] ?? item.provider;
      return `<option value="${escapeHtml(item.model)}" data-provider="${escapeHtml(item.id)}">${escapeHtml(providerName)} · ${escapeHtml(item.model)}</option>`;
    }).join("");
    const selectedIndex = serverCopyOptions.findIndex((item) => item.id === serverCopyProvider && item.model === serverCopyModel);
    modelSelect.selectedIndex = selectedIndex >= 0 ? selectedIndex : 0;
    // 지난번에 고른 서버 모델이 아직 목록에 있으면 그것으로 되돌린다.
    applyStoredModel(modelSelect, "copy", "server");
    modelSelectWrap.hidden = false;
    selectServerCopyOption();
    setStatus(modelStatus, `서버 AI ${serverCopyOptions.length}개를 API 키 없이 사용할 수 있습니다.`, "success");
    return true;
  };

  const selectServerCardOption = (): void => {
    const option = cardModelSelect.selectedOptions[0];
    const provider = option?.dataset.provider;
    if (!provider || !isCardNewsProvider(provider)) return;
    serverCardProvider = provider;
    serverCardModel = option.value;
    const providerName = CARD_PROVIDER_LABELS[provider];
    cardProviderLabel.textContent = ` · 서버 ${providerName}`;
    cardSlotModelDetail.textContent = `${providerName} · ${option.value}`;
    storeModel("cardNews", { scope: "server", provider, model: option.value });
  };

  const showServerCardOptions = (): boolean => {
    if (serverCardOptions.length === 0) {
      cardModelSelectWrap.hidden = true;
      cardProviderLabel.textContent = "";
      cardSlotModelDetail.textContent = "서버 API 키 설정 필요";
      setStatus(cardModelStatus, "사용 가능한 서버 이미지 AI가 없습니다. 내 API 키를 입력해 주세요.", "error");
      return false;
    }
    cardModelSelect.innerHTML = serverCardOptions.map((item) => {
      const providerName = CARD_PROVIDER_LABELS[item.id as CardNewsProvider] ?? item.provider;
      return `<option value="${escapeHtml(item.model)}" data-provider="${escapeHtml(item.id)}">${escapeHtml(providerName)} · ${escapeHtml(item.model)}</option>`;
    }).join("");
    const selectedIndex = serverCardOptions.findIndex((item) => item.id === serverCardProvider && item.model === serverCardModel);
    cardModelSelect.selectedIndex = selectedIndex >= 0 ? selectedIndex : 0;
    applyStoredModel(cardModelSelect, "cardNews", "server");
    cardModelSelectWrap.hidden = false;
    selectServerCardOption();
    setStatus(cardModelStatus, `서버 이미지 AI ${serverCardOptions.length}개를 API 키 없이 사용할 수 있습니다.`, "success");
    return true;
  };

  /**
   * 작업 홈이 같은 목록을 보이도록 지금 쓰는 서버 기본 목록을 알린다.
   *
   * ⚠️ 걸러진 것을 그대로 보낸다. `ready` 판정과 제공자 판정은 규칙이라 두 벌이 되면
   * 갈린다 — 작업 홈이 응답을 직접 받아 거르게 하지 않는 이유다.
   *
   * ⚠️ 키로 받은 목록이 있으면 **그 칸만** 그것을 싣는다. 전에는 서버 목록만 실어서,
   * 키를 넣은 사람의 작업 홈 시트가 1개만 보이고 ✓ 도 아무 데도 안 떴다(실측).
   */
  /**
   * 내 API 키로 받은 목록. 슬롯마다 따로 둔다 — 문구에만 키를 넣은 상태가 실제로 있다.
   *
   * ⚠️ 불변식 — **이것이 있다 ⇔ 그 키로 조회에 성공한 목록이 `<select>` 에 있다.**
   * 그래서 지우는 자리는 키가 없어지는 곳 둘뿐이다 — 아직 안 맡긴 칸을 비울 때와
   * 「맡긴 키 지우기」를 누를 때.
   * ⚠️ **조회에 실패했을 때는 안 지운다.** 실패는 맡기는 데까지 가지 않으므로 맡아 둔 옛 키가
   * 그대로 유효하고 `<select>` 옵션도 그대로다. 여기만 지우면 스튜디오는 55개를 보는데
   * 작업 홈은 서버 목록을 보게 되어 둘이 어긋난다.
   */

  /**
   * 작업 홈에서 모델을 바꾸면 떠 있는 `<select>` 도 따라온다.
   *
   * ⚠️ **값이 이미 같으면 아무것도 안 한다. 이것이 고리를 끊는 자리다.**
   * 이 화면에서 고르면 `storeModel` → `promhub:model-changed` 가 나가고 그것을
   * 여기서 다시 받는다. 그대로 `applyStoredModel` 을 부르면 규칙 ① 폐기나
   * `selectServer*Option` 의 무조건 저장이 또 이벤트를 쏴 고리가 된다.
   *
   * ⚠️ **화면으로 좁히지 않는다.** deck 은 `dataset.screen === "deck"` 일 때만 받는데,
   * 그쪽은 받으면 `render()` 가 본문을 통째로 다시 그리기 때문이다. 여기는
   * `<select>` 하나에 값을 넣는 일이라 비용이 다르다. 좁히면 다른 화면에 있는 동안
   * 바뀐 값이 반영 안 된 채 남아 「돌아왔더니 옛 값」이라는 자리가 새로 생긴다.
   * 같은 패턴이라고 따라 하지 말 것 — 비용이 다르면 판단도 다르다.
   *
   * ⚠️ `apiKeyInput` 은 위 가드가 없으면 throw 하므로 여기서는 반드시 있다.
   */
  window.addEventListener("promhub:model-changed", (event) => {
    const { slot } = (event as CustomEvent<{ slot?: unknown }>).detail ?? {};
    if (slot !== "copy" && slot !== "cardNews") return;
    const select = slot === "copy" ? modelSelect : cardModelSelect;
    const keyInput = slot === "copy" ? apiKeyInput : cardApiKeyInput;
    const saved = loadStoredModel(slot);
    if (!saved || select.value === saved.model) return;
    /**
     * ⚠️⚠️ **맡겨 둔 키도 「key」다.** 예전에는 입력칸에 글자가 있는지로만 갈랐는데,
     *    맡긴 키는 **서버에 있어 입력칸이 비어 있다.** 그래서 마이페이지에서 고른
     *    `scope: "key"` 저장값이 여기서 「server」로 판정돼 **버려졌다** —
     *    마이페이지에서 모델을 바꿔도 이 화면은 옛 모델을 그대로 보였다(실측).
     *    위쪽 `useStored`(`!apiKey && storedKeySlots.has(scope)`)와 같은 기준으로 맞춘다.
     */
    const keyed = Boolean(keyInput.value.trim()) || storedKeySlots.has(slot);
    /**
     * ⚠️⚠️ **아직 그 목록이 아니면 손대지 않는다.** `applyStoredModel` 은 목록에 없는
     *    저장값을 **버린다**(52절 (4) 규칙 ①). 이 화면이 키 목록을 아직 못 받았을 때
     *    알림이 오면 마이페이지에서 방금 고른 것이 그 자리에서 지워진다.
     *    버리지 말고 넘긴다 — 목록을 받고 나면 `checkCopyModels` 가 같은 값을 다시 세운다.
     */
    if (![...select.options].some((option) => option.value === saved.model)) return;
    applyStoredModel(select, slot, keyed ? "key" : "server");
  });

  const applyStudioConfig = (config: StudioConfig): void => {
    serverCopyOptions = config.copywriting.filter((item) => item.ready && isCopyProvider(item.id));
    serverCardOptions = config.cardNews.filter((item) => item.ready && isCardNewsProvider(item.id));
    serverVideoReady = config.shortForm.ready;
    // 렌더 출력 규격은 서버가 정한다. 여기 적힌 값과 어긋나면 렌더가 사진을 다시 잘라
    // 출처 표기까지 깎아내므로, 서버가 알려준 규격으로 맞춰 둔다.
    const renderSize = config.shortForm.size;
    const shortFormChannel = CHANNELS.find((item) => item.id === "shortform");
    if (renderSize && shortFormChannel) shortFormChannel.size = renderSize;

    const defaultCopy = serverCopyOptions[0];
    if (defaultCopy && isCopyProvider(defaultCopy.id)) {
      serverCopyProvider = defaultCopy.id;
      serverCopyModel = defaultCopy.model;
    }
    const defaultCard = serverCardOptions[0];
    if (defaultCard && isCardNewsProvider(defaultCard.id)) {
      serverCardProvider = defaultCard.id;
      serverCardModel = defaultCard.model;
    }

    if (!apiKeyInput.value.trim()) showServerCopyOptions();
    if (!cardApiKeyInput.value.trim()) showServerCardOptions();
    // environment("stage"/"v1")는 렌더 계정의 환경 이름이라 이용자가 알 이유가 없다.
    // 모델을 고르는 자리가 아니므로 무엇을 받는지를 적는다.
    videoSlotModelDetail.textContent = serverVideoReady
      ? `${config.shortForm.provider} · MP4`
      : "서버 API 키 설정 필요";
    videoButton.disabled = !shotstackImageUrl
      || (!videoApiKeyInput.value.trim() && !storedKeySlots.has("shortForm") && !serverVideoReady);
  };

  const checkCopyModels = async (): Promise<boolean> => {
    /**
     * ⚠️ 입력칸이 비었다고 서버 목록으로 넘어가면 안 된다 — 맡겨 둔 키가 있을 때
     * 이 칸은 **늘 비어 있다**(서버가 키를 돌려주지 않는다). 그냥 넘기면 키를 맡겨 두고도
     * 「서버 AI가 없습니다」만 보게 된다. 맡긴 것이 있으면 그것으로 조회한다.
     */
    if (!apiKeyInput.value.trim() && !storedKeySlots.has("copy")) {
      await studioConfigReady;
      copyProvider = undefined;
      copyModel = undefined;
      return showServerCopyOptions();
    }
    const resolved = await runModelLookup(
      "copy",
      apiKeyInput.value.trim(),
      { select: modelSelect, selectWrap: modelSelectWrap, status: modelStatus, providerLabel, checkButton: checkModelsButton },
      PROVIDER_LABELS,
    );
    // 「모델 확인」이 성공하면 그 자리에서 키까지 맡긴다 — 맡겨진 사실을 화면에도 반영한다.
    paintStoredKey("copy");
    copyProvider = resolved?.provider as ContentBrief["provider"] | undefined;
    copyModel = resolved?.model;
    if (resolved) {
      // ⚠️ 먼저 목록을 담는다. 아래 applyStoredModel 이 규칙 ①로 폐기하면 그 자리에서
      //    `promhub:model-changed` 가 나가는데, 그때 이미 새 목록이 서 있어야 한다.
      // ⚠️ `<select>` 에서 꺼낸다 — runModelLookup 이 방금 채운 것이고 그것이 이 칸이
      //    실제로 쓸 수 있는 목록이다. 라벨은 받는 쪽이 자기 규칙으로 만든다(25절).
      // 목록을 새로 받았다. 지난번에 고른 모델이 아직 있으면 그것으로, 없으면 받은 것으로.
      const restored = applyStoredModel(modelSelect, "copy", "key");
      copyModel = restored ? restored.model : resolved.model;
      storeModel("copy", { scope: "key", provider: resolved.provider, model: copyModel });
      const providerName = PROVIDER_LABELS[resolved.provider as ContentBrief["provider"]] ?? resolved.provider;
      const modelLabel = modelSelect.options[modelSelect.selectedIndex]?.textContent ?? copyModel;
      copySlotModelDetail.textContent = `${providerName} · ${modelLabel}`;
      // ⚠️ 이 칸의 상태가 다 정해진 뒤에 한 번 방송한다.
      //    「위 storeModel 이 시트를 닫으니 들을 사람이 없다」는 **작업 홈에 있을 때만** 참이다.
      //    화면을 떠나면 deck 의 model-changed 리스너가 screen 검사로 되돌아가 render() 가
      //    안 돌고, 시트가 top layer 에 그대로 남는다. 실측에서 그때 스튜디오는 55개인데
      //    시트는 1개를 계속 보여줬다. 그 자리를 이 한 줄이 덮는다.
      //    ⚠️ 시트가 닫혀 있으면 받는 쪽이 `sheet.open` 검사로 되돌아가 아무 일도 없다.
    }
    return Boolean(resolved);
  };

  checkModelsButton.addEventListener("click", () => void checkCopyModels());
  /**
   * 「직접 입력…」을 고르면 그 자리에 글칸이 대신 선다.
   * 이름표(name)를 옮겨 붙여, 폼이 읽을 때 둘 중 하나만 값을 낸다 —
   * 둘 다 이름을 갖고 있으면 무엇이 보내질지 읽는 사람이 알 수 없다.
   */
  root.addEventListener("change", (event) => {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement) || !select.dataset.choice) return;
    const field = select.dataset.choice;
    const custom = root.querySelector<HTMLInputElement>(`[data-custom="${field}"]`);
    if (!custom) return;
    const typing = select.value === "";
    custom.hidden = !typing;
    custom.name = typing ? field : "";
    custom.required = typing;
    select.name = typing ? "" : field;
    if (typing) custom.focus();
  });

  modelSelect.addEventListener("change", () => {
    /**
     * ⚠️ 입력칸이 비었다고 서버 모델로 되돌리면 안 된다 — 키를 맡겨 두면 그 칸은 늘 비어 있어서
     * (서버가 키를 돌려주지 않는다) 맡긴 키의 모델을 고를 때마다 서버 것으로 튕겨 나간다.
     * 「내 키를 쓰는 중인가」는 칸이 아니라 맡긴 것이 있는지로 따진다.
     */
    if (!apiKeyInput.value.trim() && !storedKeySlots.has("copy")) {
      // 서버 기본 모델은 고르는 즉시 정해진다 — 여기엔 정할 것이 이것뿐이라 둘로 나눌 이유가 없다.
      selectServerCopyOption();
      return;
    }
    // 내 키 모델은 고르기만 한 상태다. 「모델 변경」을 눌러야 정해진다.
    setStatus(modelStatus, "「모델 변경」을 눌러야 바뀝니다.");
  });
  apiKeyInput.addEventListener("input", () => {
    const apiKey = apiKeyInput.value.trim();
    /**
     * ⚠️ 입력칸을 비워도 **맡긴 키를 지우지 않는다.**
     * 맡긴 뒤에는 이 칸이 늘 비어 있다(서버가 키를 돌려주지 않는다). 비었다고 지우면
     * 칸을 한 번 건드리기만 해도 맡긴 키가 사라진다. 지우는 것은 「맡긴 키 지우기」만 한다.
     */
    if (!apiKey && !storedKeySlots.has("copy")) {
      // ⚠️ 목록과 **같은 자리에서** 지운다. 불변식이 「키가 있다 ⇔ 키 목록이 있다」라
      //    이 둘이 떨어지면 어느 쪽이 참인지가 흐려진다 — 43절 (0)·52절 (6) 과 같은 이유.
      // 키로 고른 모델은 키가 없으면 쓸 수 없다. 두면 작업 홈 부제가 못 쓰는 모델을 가리킨다.
      dropKeyScopedModel("copy");
    }
    copyProvider = undefined;
    copyModel = undefined;
    if (!apiKey && !storedKeySlots.has("copy")) showServerCopyOptions();
    else if (apiKey) {
      modelSelectWrap.hidden = true;
      providerLabel.textContent = "";
      copySlotModelDetail.textContent = "개인 API 키 모델 확인 필요";
      setStatus(modelStatus, "모델 확인을 누르면 개인 API 키의 AI를 불러옵니다.");
    }
  });

  const checkCardModels = async (): Promise<boolean> => {
    // ⚠️ 위 문구 칸과 같은 이유 — 맡겨 둔 키가 있으면 입력칸이 비어도 그것으로 조회한다.
    if (!cardApiKeyInput.value.trim() && !storedKeySlots.has("cardNews")) {
      await studioConfigReady;
      cardProvider = undefined;
      cardModel = undefined;
      return showServerCardOptions();
    }
    const resolved = await runModelLookup(
      "cardNews",
      cardApiKeyInput.value.trim(),
      { select: cardModelSelect, selectWrap: cardModelSelectWrap, status: cardModelStatus, providerLabel: cardProviderLabel, checkButton: checkCardModelsButton },
      CARD_PROVIDER_LABELS,
    );
    // 위 문구 칸과 같은 이유 — 확인이 성공하면 키도 맡겨졌다.
    paintStoredKey("cardNews");
    cardProvider = resolved?.provider as CardNewsProvider | undefined;
    cardModel = resolved?.model;
    if (resolved) {
      // ⚠️ 위 문구 칸과 같은 이유로 먼저 담는다.
      const restored = applyStoredModel(cardModelSelect, "cardNews", "key");
      cardModel = restored ? restored.model : resolved.model;
      storeModel("cardNews", { scope: "key", provider: resolved.provider, model: cardModel });
      const providerName = CARD_PROVIDER_LABELS[resolved.provider as CardNewsProvider] ?? resolved.provider;
      const modelLabel = cardModelSelect.options[cardModelSelect.selectedIndex]?.textContent ?? cardModel;
      cardSlotModelDetail.textContent = `${providerName} · ${modelLabel}`;
      // ⚠️ 위 문구 칸과 같은 이유다.
    }
    return Boolean(resolved);
  };

  checkCardModelsButton.addEventListener("click", () => void checkCardModels());
  cardModelSelect.addEventListener("change", () => {
    // ⚠️ 위 문구 칸과 같은 이유 — 맡긴 키가 있으면 칸이 비어도 내 키를 쓰는 중이다.
    if (!cardApiKeyInput.value.trim() && !storedKeySlots.has("cardNews")) {
      selectServerCardOption();
      return;
    }
    // 위 문구 칸과 같은 이유 — 고르기만 한 상태다.
    setStatus(cardModelStatus, "「모델 변경」을 눌러야 바뀝니다.");
  });
  cardApiKeyInput.addEventListener("input", () => {
    const apiKey = cardApiKeyInput.value.trim();
    // ⚠️ 맡긴 키는 칸을 비워도 안 지운다 — 위 문구 칸과 같은 이유다.
    if (!apiKey && !storedKeySlots.has("cardNews")) {
      dropKeyScopedModel("cardNews");
    }
    cardProvider = undefined;
    cardModel = undefined;
    if (!apiKey && !storedKeySlots.has("cardNews")) showServerCardOptions();
    else if (apiKey) {
      cardModelSelectWrap.hidden = true;
      cardProviderLabel.textContent = "";
      cardSlotModelDetail.textContent = "개인 API 키 모델 확인 필요";
      setStatus(cardModelStatus, "모델 확인을 누르면 개인 API 키의 이미지 AI를 불러옵니다.");
    }
  });

  /**
   * 계정에 맡겨 둔 키를 화면에 반영한다.
   *
   * ⚠️ 키를 입력칸에 되돌려 놓지 않는다 — 서버가 돌려주지 않고, 돌려받아서도 안 된다.
   * 「맡겨 둠 ····1234」만 알리고, 모델 목록은 서버가 맡아 둔 키로 대신 조회해 준다.
   * 브라우저에 남아 있던 옛 키는 여기서 함께 지운다.
   */
  /**
   * 그 자리에 무슨 키가 맡겨져 있는지 **계속** 보여 준다.
   *
   * ⚠️ 상태 문구(model-picker__status)로는 부족하다 — 그 자리는 모델 조회 결과가 덮어써서
   * 「맡겨 둔 키를 씁니다」가 곧 사라진다. 그러면 칸이 비어 있는 것과 구분이 안 돼
   * 저장이 안 된 줄 안다. 그래서 덮이지 않는 줄을 따로 둔다.
   *
   * 끝 네 자리만 적는다. 어느 키를 넣어 뒀는지 알아보라는 것이지 키를 되돌려 주는 것이 아니다.
   */
  /** 자리 이름. 드롭다운에서 어느 AI 것인지 알아보라고 쓴다. */
  const SLOT_LABELS: Record<StoredApiKeySlot, string> = {
    copy: "문구",
    cardNews: "카드뉴스",
    shortForm: "숏폼",
  };

  /** 제공자 표시 이름. 세 자리가 각자 다른 표를 쓰고, 확인 전에 맡기면 아직 모른다("auto"). */
  const providerLabelOf = (provider: string): string => {
    if (provider === "auto") return "";
    const labels: Record<string, string> = { ...PROVIDER_LABELS, ...CARD_PROVIDER_LABELS, shotstack: "Shotstack" };
    return labels[provider] ?? provider;
  };

  /** 맡겨 둔 키를 한자리에 모아 보여 준다. 비어 있으면 여는 자리 자체를 감춘다. */
  const paintStoredKeyList = (): void => {
    const box = root.querySelector<HTMLElement>("[data-stored-keys]");
    const list = root.querySelector<HTMLElement>("[data-stored-keys-list]");
    const count = root.querySelector<HTMLElement>("[data-stored-keys-count]");
    if (!box || !list || !count) return;

    box.hidden = storedKeySlots.size === 0;
    count.textContent = storedKeySlots.size > 0 ? `${storedKeySlots.size}개` : "";
    list.innerHTML = (["copy", "cardNews", "shortForm"] as const)
      .filter((slot) => storedKeySlots.has(slot))
      .map((slot) => {
        const item = storedKeySlots.get(slot)!;
        const provider = providerLabelOf(item.provider);
        return `
          <li class="stored-keys__item">
            <span class="stored-keys__slot">${escapeHtml(SLOT_LABELS[slot])}</span>
            <span class="stored-keys__value">${provider ? `${escapeHtml(provider)} · ` : ""}끝자리 ${escapeHtml(item.hint)}</span>
            <button type="button" class="model-picker__forget" data-forget-key="${slot}">지우기</button>
          </li>`;
      }).join("");
  };

  /**
   * ⚠️ 무엇이 맡겨져 있는지를 **인자로 받지 않고 저장소에서 읽는다.** 받아 쓰면 부르는 자리마다
   * 저장소와 다른 값을 넘길 수 있고, 그러면 같은 사실을 두 곳이 다르게 그린다.
   * 그리는 곳도 두 곳(자리마다의 줄 · 위쪽 드롭다운)이라 한 번에 함께 맞춘다.
   */
  const paintStoredKey = (slot: StoredApiKeySlot): void => {
    const summary = storedKeySlots.get(slot);
    const line = root.querySelector<HTMLElement>(`[data-stored-key="${slot}"]`);
    if (line) {
      line.hidden = !summary;
      if (summary) {
        const provider = providerLabelOf(summary.provider);
        line.textContent = `저장된 키 ${provider ? `${provider} · ` : ""}끝자리 ${summary.hint}`;
      }
    }
    // 드롭다운 안에도 같은 이름의 단추가 있으므로 하나만 고르면 안 된다.
    for (const forget of root.querySelectorAll<HTMLButtonElement>(`[data-forget-key="${slot}"]`)) {
      forget.hidden = !summary;
    }

    /**
     * 맡긴 키가 있으면 그 단추가 하는 일이 달라진다 — 새로 친 키를 확인하는 것이 아니라
     * **맡긴 키로 모델 목록을 다시 받아 오는** 것이다. 이름도 그렇게 바꿔야 무엇을 누르는지 안다.
     */
    const check = slot === "copy" ? checkModelsButton : slot === "cardNews" ? checkCardModelsButton : undefined;
    if (check) check.textContent = summary ? "모델 다시 불러오기" : "모델 확인";

    /**
     * 옆 단추도 하는 일이 달라진다 — 맡긴 키가 없으면 키를 맡기는 단추이고,
     * 있으면 고른 모델을 정하는 단추다. 이름이 그대로면 무엇을 누르는지 알 수 없다.
     */
    const commit = root.querySelector<HTMLButtonElement>(`[data-store-key="${slot}"]`);
    if (commit) commit.textContent = summary ? "모델 변경" : "키 저장";

    paintStoredKeyList();
  };

  /**
   * 목록에서 고른 모델을 실제로 정한다. 「모델 변경」을 눌렀을 때만 부른다.
   *
   * ⚠️ 고르는 즉시 정하지 않는 이유 — 목록을 훑어보며 이것저것 눌러 보는 동안 값이 계속
   * 바뀌어 저장되고, 작업 홈 부제도 그때마다 흔들린다. 「무엇을 볼지」와 「무엇으로 정할지」는
   * 다른 일이라 단추 하나를 사이에 둔다.
   */
  const applySelectedModel = (slot: "copy" | "cardNews"): void => {
    const select = slot === "copy" ? modelSelect : cardModelSelect;
    const status = slot === "copy" ? modelStatus : cardModelStatus;
    const detail = slot === "copy" ? copySlotModelDetail : cardSlotModelDetail;
    const labels: Record<string, string> = slot === "copy" ? PROVIDER_LABELS : CARD_PROVIDER_LABELS;

    const model = select.value;
    if (!model) {
      setStatus(status, "고를 수 있는 모델이 없습니다. 모델을 먼저 불러와 주세요.", "error");
      return;
    }

    // 제공자를 모르면(목록을 못 받았으면) 맡길 때 적어 둔 값을 쓴다. 그것도 모르면 저장하지 않는다.
    const known = slot === "copy" ? copyProvider : cardProvider;
    const storedProvider = storedKeySlots.get(slot)?.provider;
    const provider = known ?? (storedProvider && storedProvider !== "auto" ? storedProvider : undefined);

    if (slot === "copy") copyModel = model;
    else cardModel = model;
    if (provider) storeModel(slot, { scope: "key", provider, model });

    const modelLabel = select.options[select.selectedIndex]?.textContent ?? model;
    const providerName = provider ? (labels[provider] ?? provider) : "";
    detail.textContent = providerName ? `${providerName} · ${modelLabel}` : modelLabel;
    setStatus(status, `모델을 '${modelLabel}'로 바꿨습니다.`, "success");
  };

  /**
   * 한 자리를 **서버 기본 키 쓰는 상태로** 되돌린다.
   *
   * ⚠️ 「맡긴 키 지우기」와 `applyStoredApiKeys` 가 **같은 정리를 해야 한다.** 한쪽만 하면
   *    저쪽 경로로 지웠을 때 옛 모델 목록과 상태 줄이 남는다 — 실제로 그랬다.
   */
  const resetSlotToServer = (slot: StoredApiKeySlot, message: string): void => {
    paintStoredKey(slot);
    if (slot === "shortForm") {
      videoApiKeyInput.value = "";
      setStatus(videoKeyStatus, `${message} 서버 키가 있으면 그것을 씁니다.`);
      videoButton.disabled = !shotstackImageUrl && !serverVideoReady;
      return;
    }
    dropKeyScopedModel(slot);
    (slot === "copy" ? apiKeyInput : cardApiKeyInput).value = "";
    if (slot === "copy") showServerCopyOptions();
    else showServerCardOptions();
    setStatus(slot === "copy" ? modelStatus : cardModelStatus, `${message} 서버 기본 모델을 씁니다.`);
  };

  const applyStoredApiKeys = async (): Promise<void> => {
    forgetBrowserApiKeys();
    let stored: Awaited<ReturnType<typeof fetchStoredApiKeys>>;
    try {
      stored = await fetchStoredApiKeys();
    } catch {
      /**
       * 로그인 전이거나(401) 보관 기능이 꺼져 있다(503).
       *
       * ⚠️ 그냥 물러나면 안 된다 — 물러나면 **앞사람 것이 화면에 그대로 남는다.**
       * 로그아웃도 이 길로 오기 때문이다. 쓸 수 없는 키는 없는 것으로 지우고 그린다.
       */
      stored = [];
    }
    /**
     * ⚠️⚠️ **있다가 없어진 자리는 화면까지 되돌린다.** 예전에는 `paintStoredKey` 로 줄만
     *    지웠는데, 그러면 **모델 목록과 상태 줄이 그대로 남았다** — 마이페이지에서 키를
     *    지우고 와도 「Gemini · 맡겨 둔 키 · 모델 18개」가 계속 떠 있었다(실측).
     *    「맡긴 키 지우기」 단추가 하던 정리를 같은 함수로 나눠 쓴다.
     */
    const had = new Set(storedKeySlots.keys());
    storedKeySlots.clear();
    for (const item of stored) storedKeySlots.set(item.slot, item);

    for (const slot of ["copy", "cardNews", "shortForm"] as const) {
      if (had.has(slot) && !storedKeySlots.has(slot)) resetSlotToServer(slot, "맡긴 키가 없어졌습니다.");
      else paintStoredKey(slot);
    }
    for (const item of stored) {
      // 숏폼은 모델을 고르는 자리가 아니라 확인할 것이 없다 — 맡겨 둔 사실만 알린다.
      if (item.slot === "shortForm") continue;
      const status = item.slot === "copy" ? modelStatus : cardModelStatus;
      setStatus(status, "맡겨 둔 키로 모델을 확인하고 있습니다…");
    }
    if (storedKeySlots.has("copy")) void checkCopyModels();
    if (storedKeySlots.has("cardNews")) void checkCardModels();
    if (storedKeySlots.has("shortForm")) videoButton.disabled = !shotstackImageUrl;
  };

  /**
   * 「키 저장」. 「모델 확인」도 성공하면 함께 맡기지만, 그것만 있으면 **맡겨졌는지가 안 보인다** —
   * 버튼 이름이 확인이라 저장까지 된 줄 모르고, 맡긴 뒤 칸이 비는 것을 「안 저장됐다」로 읽는다.
   * 그래서 저장이라고 적힌 길을 따로 둔다. 누르면 맡기고, 이어서 그 키로 모델까지 받아 온다.
   */
  root.addEventListener("click", (event) => {
    const slot = (event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>("[data-store-key]")
      : undefined)?.dataset.storeKey;
    if (slot !== "copy" && slot !== "cardNews") return;

    const input = slot === "copy" ? apiKeyInput : cardApiKeyInput;
    const status = slot === "copy" ? modelStatus : cardModelStatus;
    const provider = slot === "copy" ? copyProvider : cardProvider;
    const apiKey = input.value.trim();

    /**
     * 키를 새로 치지 않았으면 **고른 모델을 적용하는** 단추다.
     * 목록에서 고르기만 해서는 안 바뀌고 이 단추를 눌러야 바뀐다 — 고르는 도중에 값이
     * 왔다 갔다 저장되지 않게, 「고르기」와 「정하기」를 나눠 둔 것이다.
     */
    if (!apiKey) {
      if (storedKeySlots.has(slot)) {
        applySelectedModel(slot);
        return;
      }
      setStatus(status, "저장할 API 키를 입력해 주세요.", "error");
      return;
    }
    setStatus(status, "저장하고 있습니다…");
    // 제공자를 아직 모르면(확인 전이면) 서버가 키를 보고 판별한다. 그 전까지는 잠정값을 적어 둔다.
    void storeApiKeyOnServer(slot, provider ?? "auto", apiKey)
      .then((summary) => {
        storedKeySlots.set(slot, summary);
        announceKeyChange();
        // 맡겼으면 칸을 비운다 — 화면에 남겨 두면 다음 사람이 그대로 본다.
        input.value = "";
        paintStoredKey(slot);
        setStatus(status, `계정에 저장했습니다 (끝자리 ${summary.hint}) · 모델을 확인하고 있습니다…`);
        // 맡긴 키로 모델을 받아 온다. 키가 잘못됐으면 여기서 바로 드러난다.
        void (slot === "copy" ? checkCopyModels() : checkCardModels());
      })
      .catch((error: unknown) => setStatus(status, errorMessage(error), "error"));
  });

  root.addEventListener("click", (event) => {
    const slot = (event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>("[data-forget-key]")
      : undefined)?.dataset.forgetKey;
    if (slot !== "copy" && slot !== "cardNews" && slot !== "shortForm") return;
    void deleteStoredApiKey(slot).then(() => {
      storedKeySlots.delete(slot);
      announceKeyChange();
      resetSlotToServer(slot, "맡긴 키를 지웠습니다.");
    });
  });

  void applyStoredApiKeys();
  // 로그인·로그아웃하면 맡겨 둔 키가 달라진다. 앞사람 키가 남아 보이지 않도록 다시 맞춘다.
  window.addEventListener("promhub:auth-changed", () => { void applyStoredApiKeys(); });
  /**
   * ⚠️ 마이페이지의 「AI 키」 탭에서도 같은 자리에 맡기고 지운다(my-page.ts).
   *    이 화면은 시작할 때 한 번 그려지고 숨었다 보였다 할 뿐이라, 알려 주지 않으면
   *    저쪽에서 지운 키가 여기서는 계속 「맡겨 둠」으로 남는다.
   */
  window.addEventListener("promhub:api-keys-changed", (event) => {
    if ((event as CustomEvent<{ source?: string }>).detail?.source === "studio") return;
    void applyStoredApiKeys();
  });



  /**
   * ⚠️ 맡겨 둔 키를 입력칸에 되돌려 놓지 않는다. 예전에는 그렇게 했는데, 그러면 키가
   * 계정이 아니라 브라우저에 붙어 한 컴퓨터를 나눠 쓸 때 앞사람 키가 그대로 채워져 있었다.
   * 문구·카드뉴스와 같은 규칙이다 — 맡긴 뒤에는 아무도(본인도) 다시 못 본다.
   */
  videoApiKeyInput.addEventListener("input", () => {
    videoButton.disabled = !shotstackImageUrl
      || (!videoApiKeyInput.value.trim() && !storedKeySlots.has("shortForm") && !serverVideoReady);
  });

  root.querySelector('[data-store-video-key]')?.addEventListener("click", () => {
    const apiKey = videoApiKeyInput.value.trim();
    if (!apiKey) {
      setStatus(videoKeyStatus, "저장할 API 키를 입력해 주세요.", "error");
      return;
    }
    setStatus(videoKeyStatus, "저장하고 있습니다…");
    void storeApiKeyOnServer("shortForm", videoProviderSelect.value, apiKey)
      .then((summary) => {
        storedKeySlots.set("shortForm", summary);
        announceKeyChange();
        // 맡겼으면 칸을 비운다 — 화면에 남겨 두면 다음 사람이 그대로 본다.
        videoApiKeyInput.value = "";
        paintStoredKey("shortForm");
        setStatus(videoKeyStatus, `계정에 저장했습니다 (끝자리 ${summary.hint})`, "success");
        videoButton.disabled = !shotstackImageUrl;
      })
      .catch((error: unknown) => setStatus(videoKeyStatus, errorMessage(error), "error"));
  });

  studioConfigReady = fetchStudioConfig()
    .then(applyStudioConfig)
    .catch((error: unknown) => {
      if (!apiKeyInput.value.trim()) {
        copySlotModelDetail.textContent = "서버 AI 확인 실패";
        setStatus(modelStatus, errorMessage(error), "error");
      }
      if (!cardApiKeyInput.value.trim()) {
        cardSlotModelDetail.textContent = "서버 AI 확인 실패";
        setStatus(cardModelStatus, errorMessage(error), "error");
      }
      videoSlotModelDetail.textContent = "서버 AI 확인 실패";
      // ⚠️ 실패도 알린다. 안 알리면 작업 홈 시트가 「불러오는 중」에서 안 벗어난다.
    });

  /** 앱 전용 스와이프 위저드 화면 전환. 웹에서는 버튼 자체가 숨겨져 있다. */
  wizardBack.addEventListener("click", () => {
    form.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
  });
  wizardToCardnews.addEventListener("click", () => {
    cardnewsPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
  });
  wizardBackToCopy.addEventListener("click", () => {
    draftPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
  });
  wizardToShortform.addEventListener("click", () => {
    shortformPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
  });
  wizardBackToCardnews.addEventListener("click", () => {
    cardnewsPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
  });

  /**
   * 앱에서는 AI 모델 설정을 1단계(주제 입력)에 접이식으로 몰아넣어 2·3단계를 깔끔하게 비운다.
   * mountMobileApp()이 main.ts에서 나중에 실행돼 이 시점엔 아직 <html>에 native-shell이 안 붙어
   * 있을 수 있으므로, 그 클래스 대신 mobile-app.ts와 같은 근거(userAgent)로 직접 판단한다.
   */
  const isNativeShellApp = navigator.userAgent.includes("PromHubNative");
  if (isNativeShellApp) {
    aiSettingsSlot.append(studioModels);
    studioModels.hidden = true;
    aiSettingsToggle.addEventListener("click", () => {
      const opening = studioModels.hidden;
      studioModels.hidden = !opening;
      aiSettingsToggle.setAttribute("aria-expanded", String(opening));
    });

    // 2·3단계에는 편집 UI 없이 "지금 쓰는 모델" 한 줄만 읽기 전용으로 보여준다.
    const mirrorNote = (source: HTMLElement, target: HTMLElement): void => {
      target.textContent = source.textContent;
      new MutationObserver(() => { target.textContent = source.textContent; })
        .observe(source, { characterData: true, childList: true, subtree: true });
    };
    mirrorNote(cardSlotModelDetail, cardStepNote);
    mirrorNote(videoSlotModelDetail, shortFormStepNote);

    /**
     * 카드뉴스 프롬프트 편집은 카드뉴스 화면으로, 숏폼 대본 편집은 숏폼 화면으로 옮긴다.
     * 웹은 이 블록을 안 타서 원래대로 문구 화면의 "제작 프롬프트와 대본" 안에 그대로 남는다.
     */
    const promptDetails = promptInput.closest("details");
    const promptBlock = promptInput.closest<HTMLElement>(".edit-block");
    const scriptBlock = scriptInput.closest<HTMLElement>(".edit-block");
    const editHint = promptDetails?.querySelector<HTMLElement>(".edit-block__hint");
    const cardnewsMediaActions = cardnewsPanel.querySelector<HTMLElement>(".media-actions");
    const shortformMediaActions = shortformPanel.querySelector<HTMLElement>(".media-actions");
    if (promptBlock && cardnewsMediaActions) {
      cardnewsPanel.insertBefore(promptBlock, cardnewsMediaActions);
      if (editHint) cardnewsPanel.insertBefore(editHint.cloneNode(true), cardnewsMediaActions);
    }
    if (scriptBlock && shortformMediaActions) {
      shortformPanel.insertBefore(scriptBlock, shortformMediaActions);
      if (editHint) shortformPanel.insertBefore(editHint, shortformMediaActions);
    }
    promptDetails?.remove();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const key = apiKeyInput.value.trim();
    /**
     * ⚠️ 맡겨 둔 키도 「내 키가 있다」로 친다. 입력칸만 보면 안 된다 — 맡기고 나면 그 칸은
     * 늘 비어 있어서(서버가 키를 돌려주지 않는다), 키를 맡겨 두고도 「서버 AI가 없다」로 막힌다.
     * 키 자체는 화면이 들고 있지 않고 서버가 꺼내 쓰므로, 여기서는 **있다는 사실만** 알면 된다.
     */
    const hasOwnKey = Boolean(key) || storedKeySlots.has("copy");
    if (!key) await studioConfigReady;
    if (key && !copyProvider) {
      const resolved = await checkCopyModels();
      if (!resolved) return;
    }
    if (!hasOwnKey && !serverCopyProvider) {
      setStatus(formStatus, "사용 가능한 서버 문구 AI가 없습니다. 내 API 키를 입력하거나 서버 API 키를 설정해 주세요.", "error");
      return;
    }
    const provider: ContentBrief["provider"] = hasOwnKey ? (copyProvider ?? "gemini") : (serverCopyProvider ?? "gemini");
    const data = new FormData(form);
    brief = {
      topic: fieldValue(data, "topic"),
      audience: fieldValue(data, "audience"),
      tone: fieldValue(data, "tone"),
      goal: fieldValue(data, "goal"),
      provider,
      // 사진 없이 주제만 적었을 때, 서버가 그 이름을 이 지역 안에서 찾는다. 없으면 안 찾는다.
      ...(briefRegion() ? { region: briefRegion() } : {}),
      // 담당자가 적어 넣은 사실. 서버가 공식 설명보다 먼저 따르게 한다.
      // ⚠️ 사진을 담았으면 칸이 숨겨져 있으므로 보내지 않는다 — 안 보이는 칸의 옛 값이
      //    소리 없이 실려 가면, 담당자는 자기가 지운 줄 아는 글이 그대로 쓰인다.
      ...(selectedPhotos.length === 0 && fieldValue(data, "knownFacts")
        ? { knownFacts: fieldValue(data, "knownFacts") } : {}),
      ...(selectedPhotos[0] ? {
        sourcePhoto: {
          title: selectedPhotos[0].title,
          location: selectedPhotos[0].region,
          provider: selectedPhotos[0].provider,
          // 담은 곳을 모두 넘긴다. 첫 곳만 넘기면 사진 넉 장에 글은 한 곳 이야기가 된다.
          ...(selectedPhotos.length > 1 ? {
            others: selectedPhotos.slice(1).map((photo) => ({ title: photo.title, location: photo.region })),
          } : {}),
        },
      } : {}),
    };

    if (submitButton) submitButton.disabled = true;
    busy = "copy";
    saved = false;
    // ⚠️ 옛 표시를 먼저 지운다. 안 지우면 만들다 실패했을 때 지난번 경고가 새 글의 것인 양 남는다.
    showUnverifiedNotice(undefined);
    syncState();
    // 조사 "가"를 붙이면 Anthropic처럼 자음으로 끝나는 이름에서 틀린다. 에서는 형태가 하나뿐이다.
    setStatus(formStatus, `${PROVIDER_LABELS[brief.provider]}에서 문구와 제작 대본을 작성하고 있습니다.`);
    try {
      draft = await generateCopy(brief, key || undefined, key ? copyModel : serverCopyModel);
      showUnverifiedNotice(draft.grounding);
      // ⚠️ 여기서 첫 장을 잡는 것은 **초기값**이다 — 「숏폼은 첫 장만 쓴다」가 아니다(92절).
      //    컷이 두 장 이상이면 `.shortform-picks` 가 뜨고(renderVideoPicks) 거기서 고른 것이
      //    MAX_VIDEO_CUTS(5)까지 `images` 로 실려 간다. 서버도 5장을 받는다(6장 이상 400).
      //    imageUrl 은 사진을 한 장도 못 그렸을 때를 위한 대비책으로 함께 보낸다.
      imageUrl = selectedPhotos[0]?.imageUrl;
      shotstackImageUrl = selectedPhotos[0]?.imageUrl;
      videoPicks = undefined;
      // 담은 사진이 그대로 컷이 된다. renderCuts()가 두 장 이상이면 CUT 라벨을 붙인다.
      cuts = selectedPhotos.map((photo) => ({
        url: photo.imageUrl,
        source: { kind: "tourism-api" as const, provider: photo.provider, title: photo.title, location: photo.region },
      }));
      // 내려받기·영상·피드가 모두 첫 컷을 쓰므로 출처 표시도 그 컷을 따른다.
      imageSource = cuts[0]?.source;
      video = undefined;
      titleInput.value = draft.title;
      // ⚠️ 사진을 담았으면 출처 칸이 숨겨져 있으므로 안 붙인다 — 안 보이는 칸의 옛 값이
      //    소리 없이 실려 가면, 담당자는 자기가 지운 줄 아는 출처가 글에 남는다(knownFacts 와 같은 규칙).
      contentInput.value = withSourceAttribution(
        draft.content,
        cuts.map((cut) => cut.source),
        selectedPhotos.length === 0 ? factSourceInput.value : undefined,
      );
      tags = [...draft.hashtags];
      renderTags();
      tagInput.hidden = true;
      promptInput.value = draft.cardNewsPromptKo;
      scriptInput.value = draft.shortFormScript;
      clearNotice(promptInput);
      clearNotice(scriptInput);
      renderCuts();
      phase = "review";
      published = false;
      publishResults.clear();
      // 새 초안이므로 앞선 초안의 카드뉴스·숏폼 결과를 화면에서 모두 지운다.
      mediaPreview.hidden = selectedPhotos.length === 0;
      videoElement.removeAttribute("src");
      videoElement.load();
      videoElement.hidden = true;
      if (selectedPhotos.length > 0) {
        setStatus(cardnewsStatus, photoSourceLabel(selectedPhotos), "success");
        imageButton.textContent = "AI 카드뉴스 추가";
      } else {
        cardnewsStatus.hidden = true;
        imageButton.textContent = "카드뉴스 만들기";
      }
      videoButton.disabled = !shotstackImageUrl || (!videoApiKeyInput.value.trim() && !serverVideoReady);
      imageButton.disabled = false;
      setStatus(formStatus, "초안이 완성되었습니다. 내용을 다듬은 뒤 배포 단계로 넘어가세요.", "success");
      // 최초 생성 시 draft-panel이 아직 hidden 상태라 scrollIntoView가 조용히 무시된다.
      // syncState()가 이걸 뒤에서 다시 걷어내기 전에 먼저 보이게 만들어야 스크롤이 실제로 움직인다.
      draftPanel.hidden = false;
      draftPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
    } catch (error) {
      setStatus(formStatus, errorMessage(error), "error");
    } finally {
      if (submitButton) submitButton.disabled = false;
      busy = "";
      syncState();
    }
  });

  /**
   * 어느 그림 AI 로 보낼지 정한다. 내 키가 있으면 그쪽, 없으면 서버 것.
   * 카드뉴스 만들기와 컷 하나 다시 그리기가 같은 판단을 해야 해서 한곳에 둔다 —
   * 따로 적어 두면 한쪽만 고쳐졌을 때 같은 자리에서 다른 AI 가 그린다.
   */
  const chooseCardProvider = async (): Promise<{ provider: CardNewsProvider; key: string } | undefined> => {
    const key = cardApiKeyInput.value.trim();
    // ⚠️ 위 문구 칸과 같은 이유 — 맡겨 둔 키도 「내 키가 있다」로 친다.
    const hasOwnKey = Boolean(key) || storedKeySlots.has("cardNews");
    if (!key) await studioConfigReady;
    if (key && !cardProvider) {
      const resolved = await checkCardModels();
      if (!resolved) return undefined;
    }
    if (!hasOwnKey && !serverCardProvider) {
      setStatus(cardnewsStatus, "사용 가능한 서버 이미지 AI가 없습니다. 내 API 키를 입력하거나 서버 API 키를 설정해 주세요.", "error");
      return undefined;
    }
    return { provider: hasOwnKey ? (cardProvider ?? "pollinations") : (serverCardProvider ?? "pollinations"), key };
  };

  /**
   * 비워 둔 상자를 처음 만든 글로 되돌리고, 되돌렸다고 알린다.
   *
   * 비었다고 만들기를 막지는 않는다 — 실수로 지웠을 때 아무것도 못 만들게 되기 때문이다.
   * 그래서 처음 글로 만들되, 그 글을 상자에 도로 채워 넣는다.
   *
   * 채워 넣는 것이 이 함수의 핵심이다. 예전에는 빈 상자를 그대로 두고 뒤에서 다른 글을 보냈다 —
   * 화면에는 아무것도 없는데 그림은 나오니, 무엇으로 만들어졌는지 알 길이 없었다.
   * 상자에 보이는 글이 곧 보낸 글이어야 한다.
   */
  const restoreIfEmpty = (box: HTMLTextAreaElement, original: string): void => {
    const notice = box.parentElement?.querySelector<HTMLElement>(".edit-block__notice");
    if (box.value.trim()) return;
    box.value = original;
    if (!notice) return;
    notice.textContent = "비워 두셔서 처음 만든 글을 되돌려 놓았습니다. 이 글로 만듭니다.";
    notice.hidden = false;
  };

  /** 다시 쓰기 시작하면 안내를 거둔다. 지난 이야기를 붙잡고 있으면 지금 상태를 잘못 읽게 된다. */
  const clearNotice = (box: HTMLTextAreaElement): void => {
    const notice = box.parentElement?.querySelector<HTMLElement>(".edit-block__notice");
    if (notice) notice.hidden = true;
  };

  for (const [box, original] of [
    [promptInput, () => draft?.cardNewsPromptKo],
    [scriptInput, () => draft?.shortFormScript],
  ] as [HTMLTextAreaElement, () => string | undefined][]) {
    // 상자를 떠날 때 되돌린다. 단추를 누를 때까지 기다리면 빈 상자를 한참 보고 있게 된다.
    box.addEventListener("blur", () => {
      const value = original();
      if (value) restoreIfEmpty(box, value);
    });
    box.addEventListener("input", () => clearNotice(box));
  }

  /**
   * 그림 AI 에 보낼 프롬프트.
   * 고치지 않았으면 AI 가 만든 영어를 그대로 보낸다 — 옮길 필요가 없다.
   * 고쳤으면 고친 한국어를 보내고, 서버가 그림 AI 앞에서 영어로 옮긴다.
   */
  const imagePrompt = (current: GeneratedCopy): string => {
    // 상자를 떠나지 않고 바로 단추를 눌렀을 수도 있다. 여기서 한 번 더 본다.
    restoreIfEmpty(promptInput, current.cardNewsPromptKo);
    const typed = promptInput.value.trim();
    return !typed || typed === current.cardNewsPromptKo.trim() ? current.cardNewsPrompt : typed;
  };

  /**
   * Fabric 편집기는 현재 컷을 브라우저 캔버스로 열고, 완성된 JPEG만 기존 저장 경로에 건넨다.
   * 컷의 출처 정보는 바꾸지 않아 관광공사 사진의 표기가 편집 뒤에도 유지된다.
   */
  const cardEditor = createFabricCardNewsEditor(cardEditorRoot, {
    updateGuidePosition: ({ cutIndex, guideId, position }) => {
      anchors.set(anchorKey(guideId, cutIndex), position);
      if (phase === "publish") renderPublish();
    },
    save: async ({ cutIndex, image }) => {
      const target = cuts[cutIndex];
      if (!target) throw new Error("편집할 카드뉴스를 찾을 수 없습니다.");
      const stored = await storeAttributedImage(image);
      attributedCopies.delete(target.url);
      canvasImages.clear();
      cropSource = undefined;
      cuts = cuts.map((cut, at) => (at === cutIndex ? { ...cut, url: stored.url } : cut));
      if (cutIndex === 0) {
        imageUrl = stored.url;
        shotstackImageUrl = stored.url;
      }
      renderCuts();
      renderVideoPicks();
      renderChannels();
      if (phase === "publish") renderPublish();
      setStatus(cardnewsStatus, `${cutIndex + 1}번 컷 편집을 저장했습니다.`, "success");
    },
  });

  const openCardEditor = (index: number): void => {
    const target = cuts[index];
    const editableUrl = canvasUrl(target?.url);
    if (!target || !editableUrl) {
      setStatus(cardnewsStatus, "편집할 카드뉴스 이미지를 불러올 수 없습니다.", "error");
      return;
    }
    void cardEditor.open({
      cutIndex: index,
      imageUrl: editableUrl,
      guides: CHANNELS.flatMap((channel) => (channel.size ? [{
        id: channel.id,
        label: channel.name,
        width: channel.size.width,
        height: channel.size.height,
        position: cropPositionFactor(anchorFor(channel.id, index)),
      }] : [])),
    });
  };

  /**
   * AI 그림 한 컷만 다시 그린다. 나머지 컷과 담아 둔 관광사진은 그대로 둔다.
   *
   * 관광사진에는 이 단추가 없다 — 한국관광공사가 준 사진은 「다시 만들」 수 있는 것이 아니고,
   * 다시 만들면 본문에 붙은 출처 표기가 가리키는 사진이 사라진다.
   */
  const regenerateCut = async (index: number): Promise<void> => {
    const target = cuts[index];
    if (!draft || !target || target.source.kind === "tourism-api") return;
    cardEditor.close();
    const chosen = await chooseCardProvider();
    if (!chosen) return;
    const button = cutGrid.querySelector<HTMLButtonElement>(`[data-cut-action="regenerate"][data-cut-index="${index}"]`);
    if (button) {
      button.disabled = true;
      button.textContent = "만드는 중";
    }
    busy = "image";
    syncState();
    setStatus(cardnewsStatus, `${index + 1}번 컷을 다시 그리고 있습니다.`);
    try {
      const [image] = await generateImages(
        imagePrompt(draft),
        1,
        chosen.provider,
        chosen.key || undefined,
        chosen.key ? cardModel : serverCardModel,
      );
      if (!image) throw new Error("이미지를 만들지 못했습니다.");
      // 앞 그림에 붙여 둔 출처 사본을 놓아준다. 주소가 바뀌어 다시 쓰이지 않고 쌓이기만 한다.
      attributedCopies.delete(target.url);
      cuts = cuts.map((cut, at) => (at === index
        ? { url: image.url, source: { kind: "ai-generated" as const, provider: CARD_PROVIDER_LABELS[image.provider] } }
        : cut));
      // 컷 수는 그대로라 영상에 고른 번호도 그대로 쓴다. 다만 첫 컷은 내려받기·피드가 함께 보므로 따라 바꾼다.
      if (index === 0) {
        imageSource = cuts[0].source;
        imageUrl = cuts[0].url;
      }
      // 영상은 관광사진을 먼저 쓴다. 하나도 없어 이 그림이 쓰이고 있었다면 새 그림으로 옮긴다.
      if (shotstackImageUrl === target.url) shotstackImageUrl = image.sourceUrl;
      renderCuts();
      renderVideoPicks();
      renderChannels();
      if (phase === "publish") renderPublish();
      setStatus(cardnewsStatus, `${index + 1}번 컷을 다시 그렸습니다.`, "success");
    } catch (error) {
      setStatus(cardnewsStatus, errorMessage(error), "error");
      // 다시 그리기에 실패하면 화면은 그대로다. 단추만 되돌려 다시 눌러 볼 수 있게 한다.
      if (button) {
        button.disabled = false;
        button.textContent = "재생성";
      }
    } finally {
      busy = "";
      syncState();
    }
  };

  imageButton.addEventListener("click", async () => {
    if (!draft) return;
    cardEditor.close();
    const chosen = await chooseCardProvider();
    if (!chosen) return;
    const { provider, key: cardKey } = chosen;
    imageButton.disabled = true;
    busy = "image";
    syncState();
    setStatus(cardnewsStatus, `${CARD_PROVIDER_LABELS[provider]}가 카드뉴스 이미지를 만들고 있습니다.`);
    try {
      const count = Number(imageCount.value);
      const generated = await generateImages(imagePrompt(draft), count, provider, cardKey || undefined, cardKey ? cardModel : serverCardModel);
      // AI 그림은 담아 둔 관광 사진을 밀어내지 않고 뒤에 붙는다. 카드뉴스는 원래 여러 장이고,
      // 고른 사진이 사라지면 무엇을 골랐는지 확인할 길이 없어진다.
      const kept = cuts.filter((cut) => cut.source.kind === "tourism-api");
      const added = generated.map((image) => ({
        url: image.url,
        source: { kind: "ai-generated" as const, provider: CARD_PROVIDER_LABELS[image.provider] },
      }));
      videoPicks = undefined;
      cuts = [...kept, ...added];
      // 첫 컷이 내려받기·영상·피드에 쓰이므로, 출처 표시도 그 컷을 따른다.
      imageSource = cuts[0]?.source;
      imageUrl = cuts[0]?.url;
      shotstackImageUrl = kept.length > 0 ? kept[0].url : generated[0]?.sourceUrl;
      mediaPreview.hidden = false;
      renderCuts(false);
      const targets = Array.from(cutGrid.querySelectorAll<HTMLImageElement>(".cut__image"));
      await Promise.all(targets.map((target, index) => {
        const cut = cuts[index];
        if (!cut) return Promise.resolve();
        // 관광 사진은 주소를 그대로 쓰고, AI 그림만 서버에서 받아 넣는다.
        if (cut.source.kind === "tourism-api") {
          const safeUrl = safeMediaUrl(cut.url);
          if (safeUrl) target.src = safeUrl;
          return Promise.resolve();
        }
        return displayGeneratedImage(target, cut.url);
      }));
      videoButton.disabled = !shotstackImageUrl || (!videoApiKeyInput.value.trim() && !serverVideoReady);
      imageButton.textContent = "카드뉴스 다시 만들기";
      setStatus(cardnewsStatus, kept.length > 0
        ? `AI 이미지 ${added.length}장을 더했습니다. 관광사진 ${kept.length}장과 함께 ${cuts.length}장입니다.`
        : "카드뉴스 이미지가 완성되었습니다.", "success");
    } catch (error) {
      setStatus(cardnewsStatus, errorMessage(error), "error");
    } finally {
      imageButton.disabled = false;
      busy = "";
      syncState();
    }
  });

  videoButton.addEventListener("click", async () => {
    if (!draft || !shotstackImageUrl) return;
    // 비운 채로 눌렀으면 처음 대본을 상자에 되돌린다 — 빈 상자를 두고 다른 대본을 읽히면 안 된다.
    restoreIfEmpty(scriptInput, draft.shortFormScript);
    videoButton.disabled = true;
    busy = "video";
    syncState();
    setStatus(mediaStatus, "Shotstack 렌더를 요청하고 있습니다.");
    try {
      // 자른 사진을 요청에 실어 보내면 서버가 렌더 쪽에 직접 올린다.
      // 아래에서 한 장도 못 그리면 되돌아가므로, imageUrl 은 실제로 쓰이지 않는다 —
      // 서버가 사진 없는 요청을 거르는 조건이라 형식을 맞추려고 함께 보낸다.
      const renderImages = await renderVideoImages();
      // 만들지 말지와 뭐라고 알릴지는 한곳에서 정한다 — 눈으로 밟기 어려운 갈래라 검사가 지킨다.
      const readiness = videoReadiness(videoPickList().length, renderImages.length);
      if (!readiness.make) {
        setStatus(mediaStatus, readiness.message, "error");
        return;
      }
      // 빠진 사진이 있다는 말은 이 자리에 띄우면 곧 렌더 진행 문구가 덮으므로, 완성 문구에 붙여 끝까지 남긴다.
      const shortfall = readiness.note;
      const queued = await queueVideo({
        title: titleInput.value.trim() || draft.title,
        // 대본도 화면에서 고친 것을 쓴다.
        script: scriptInput.value.trim() || draft.shortFormScript,
        imageUrl: shotstackImageUrl,
        ...(renderImages.length ? { images: renderImages } : {}),
      }, videoApiKeyInput.value.trim() || undefined);
      let polls = 0;
      renderProgress(queued.status, 1);
      video = await waitForVideo(queued, (status) => {
        video = status;
        polls += 1;
        renderProgress(status.status, polls);
        const detail = status.error ? ` · ${status.error}` : "";
        setStatus(mediaStatus, `Shotstack 렌더 상태: ${status.status}${detail}`);
      });
      if (video.status === "done" && video.url) {
        videoElement.src = video.url;
        videoElement.hidden = false;
        // 빠진 사진이 있으면 「완성」만 알리는 것은 사실과 다르다. 함께 적고 색도 낮춘다.
        setStatus(mediaStatus, `숏폼 동영상이 완성되었습니다.${shortfall}`, shortfall ? "info" : "success");
      } else if (video.status === "failed") {
        const detail = video.error ? ` ${video.error}` : "";
        setStatus(mediaStatus, `Shotstack 동영상 렌더에 실패했습니다.${detail}`, "error");
      } else {
        setStatus(mediaStatus, "렌더가 계속 진행 중입니다. 잠시 후 다시 시도해 주세요.");
      }
    } catch (error) {
      setStatus(mediaStatus, errorMessage(error), "error");
    } finally {
      videoButton.disabled = !shotstackImageUrl || (!videoApiKeyInput.value.trim() && !serverVideoReady);
      busy = "";
      syncState();
    }
  });

  /**
   * 글을 서버에 만든다 — **배포를 누른 순간에만 부른다.**
   *
   * ⚠️ 예전에는 검수 단계의 「서버에 저장하기」가 이것을 불렀다. 그래서 배포까지 안 가고
   *    나가 버린 초안이 피드에 그대로 쌓였다. 저장은 배포의 첫 단계로 옮겼다.
   * ⚠️ 이미 만든 글이 있으면 그 id 를 그대로 준다 — 배포가 한 번 실패한 뒤 다시 누를 때
   *    같은 글이 두 벌 생기는 것을 막는다.
   */
  const createPostOnServer = async (): Promise<string> => {
    if (savedPostId) return savedPostId;
    if (!draft || !brief) throw new Error("저장할 초안이 없습니다.");
    // 저장에 남는 것도 상자에 보이는 것과 같아야 한다. 나중에 「무엇으로 만들었지」 하고 볼 자리다.
    restoreIfEmpty(promptInput, draft.cardNewsPromptKo);
    restoreIfEmpty(scriptInput, draft.shortFormScript);
    const author = fieldValue(new FormData(form), "author");
    const feedImageUrl = (await attributedImage())?.url ?? imageUrl;
    const cutUrls = await attributedCutUrls();
    const savedPost = await saveGeneratedPost({
        title: titleInput.value.trim() || draft.title,
        content: contentInput.value.trim() || draft.content,
        author,
        generation: {
          provider: draft.provider,
          model: draft.model,
          topic: brief.topic,
          // 저장에는 그림 AI 에 보낸 값을 남긴다. 한국어는 화면에서 읽고 고치기 위한 것이다.
          cardNewsPrompt: promptInput.value.trim() || draft.cardNewsPrompt,
          shortFormScript: scriptInput.value.trim() || draft.shortFormScript,
          hashtags: tags,
          ...(brief.sourcePhoto ? { sourcePhoto: brief.sourcePhoto } : {}),
        },
        media: {
          ...(feedImageUrl ? { cardNewsImageUrl: feedImageUrl } : {}),
          ...(cutUrls.length ? { cardNewsImageUrls: cutUrls } : {}),
          ...(video?.url ? { shortFormVideoUrl: video.url } : {}),
          ...(video?.id ? { shotstackRenderId: video.id } : {}),
          ...(imageSource ? { imageSource } : {}),
        },
      });
    savedPostId = savedPost.id;
    saved = true;
    if (activeOwnerId) removeStudioDraft(activeOwnerId);
    draftSaveStatus.hidden = true;
    draftSaveStatus.textContent = "";
    // 피드와 마이페이지가 이 신호로 목록을 다시 받는다 — 글이 **실제로 생긴 뒤**에 쏜다.
    window.dispatchEvent(new CustomEvent("promhub:post-saved"));
    return savedPost.id;
  };

  /**
   * 배포 화면으로 넘긴다. **서버를 부르지 않는다** —
   * 저장은 거기서 「배포」를 누를 때 createPostOnServer() 가 맡는다.
   *
   * ⚠️ 잠깐 「검수하기」를 앞에 한 번 더 두었다가 걷었다. 누르면 03 을 채우고 결과물 맨 위로
   *    올려 보내기만 해서, 단계 표시 말고는 하는 일이 없었다. 03 은 이 단추를 누를 때 채운다.
   */
  saveButton.addEventListener("click", () => {
    if (!draft || !brief) return;
    // 넘어가기 전에 비운 칸을 되돌려 둔다 — 저장될 값과 화면에 보이는 값이 같아야 한다.
    restoreIfEmpty(promptInput, draft.cardNewsPromptKo);
    restoreIfEmpty(scriptInput, draft.shortFormScript);
    phase = "publish";
    syncState();
    publishPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
  });

  /**
   * 검토 중인 결과를 게시물과 분리해 브라우저에 보관한다.
   * API 키와 캔버스 픽셀은 담지 않고, 복원에 필요한 텍스트와 안전하게 다시 읽을 수 있는 URL만 둔다.
   */
  draftSaveButton.addEventListener("click", () => {
    const ownerId = getCurrentUser()?.id;
    if (!ownerId) {
      setStatus(draftSaveStatus, "로그인한 제작 계정에서만 임시저장할 수 있습니다.", "error");
      return;
    }
    if (!brief || !draft) return;
    restoreIfEmpty(promptInput, draft.cardNewsPromptKo);
    restoreIfEmpty(scriptInput, draft.shortFormScript);
    const snapshot: StudioDraftSnapshot = {
      version: 1,
      savedAt: Date.now(),
      brief,
      draft,
      editor: {
        title: titleInput.value.trim() || draft.title,
        content: contentInput.value.trim() || draft.content,
        cardNewsPrompt: promptInput.value.trim() || draft.cardNewsPromptKo,
        shortFormScript: scriptInput.value.trim() || draft.shortFormScript,
        tags: [...tags],
      },
      author: fieldValue(new FormData(form), "author"),
      factSource: factSourceInput.value.trim(),
      selectedPhotos: [...selectedPhotos],
      cuts: cuts.map((cut) => ({ ...cut, source: { ...cut.source } })),
      ...(imageUrl ? { imageUrl } : {}),
      ...(shotstackImageUrl ? { shotstackImageUrl } : {}),
      ...(imageSource ? { imageSource: { ...imageSource } } : {}),
      ...(video ? { video: { ...video } } : {}),
      ...(videoPicks ? { videoPicks: [...videoPicks] } : {}),
      imageCount: Number(imageCount.value),
    };
    if (!saveStudioDraft(ownerId, snapshot)) {
      setStatus(draftSaveStatus, "브라우저 저장 공간을 사용할 수 없어 임시저장하지 못했습니다.", "error");
      return;
    }
    activeOwnerId = ownerId;
    const savedTime = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit" }).format(snapshot.savedAt);
    setStatus(draftSaveStatus, `${savedTime}에 임시저장했습니다. 새로고침해도 이 작업을 다시 불러옵니다.`, "success");
  });

  const resetStudio = (clearStoredDraft = true): void => {
    if (clearStoredDraft && activeOwnerId) removeStudioDraft(activeOwnerId);
    cardEditor.close();
    brief = undefined;
    draft = undefined;
    selectedPhotos = [];
    imageSource = undefined;
    imageUrl = undefined;
    shotstackImageUrl = undefined;
    attributedCopies.clear();
    video = undefined;
    cuts = [];
    videoPicks = undefined;
    tags = [];
    cropSource = undefined;
    canvasImages.clear();
    saved = false;
    savedPostId = undefined;
    published = false;
    publishResults.clear();
    phase = "empty";
    form.reset();
    // 직접 입력을 골랐을 때 옮겼던 name·required도 초기값으로 되돌린다.
    for (const field of ["audience", "tone", "goal"]) {
      const select = root.querySelector<HTMLSelectElement>(`[data-choice="${field}"]`);
      const custom = root.querySelector<HTMLInputElement>(`[data-custom="${field}"]`);
      if (!select || !custom) continue;
      select.name = field;
      custom.name = "";
      custom.required = false;
      custom.hidden = true;
      custom.value = "";
    }
    titleInput.value = "";
    contentInput.value = "";
    promptInput.value = "";
    scriptInput.value = "";
    draftSaveStatus.hidden = true;
    draftSaveStatus.textContent = "";
    clearNotice(promptInput);
    clearNotice(scriptInput);
    showUnverifiedNotice(undefined);
    renderCuts();
    renderTags();
    videoElement.removeAttribute("src");
    videoElement.load();
    videoElement.hidden = true;
    mediaPreview.hidden = true;
    mediaStatus.hidden = true;
    cardnewsStatus.hidden = true;
    cardnewsSource.hidden = true;
    publishStatus.hidden = true;
    formStatus.hidden = true;
    briefPhoto.hidden = true;
    briefPhotoImage.removeAttribute("src");
    briefPhotoImage.alt = "";
    briefPhotoTitle.textContent = "";
    if (briefPhotoRest) {
      briefPhotoRest.innerHTML = "";
      briefPhotoRest.hidden = true;
    }
    briefPhotoMeta.textContent = "";
    tagInput.hidden = true;
    videoButton.disabled = true;
    imageButton.disabled = false;
    imageButton.textContent = "카드뉴스 만들기";
    syncState();
    window.scrollTo({ top: 0, behavior: "auto" });
    form.scrollIntoView({ behavior: "auto", inline: "start" });
  };

  // 이미 저장까지 끝낸 홍보물이 있는 상태에서 네비게이션으로 다시 "홍보물 만들기"에
  // 들어오면, 직전 주제가 그대로 남아있어 헷갈리므로 새 작성으로 초기화한다.
  // 저장 전(작성 중)에는 실수로 화면을 벗어나도 작업 내용을 잃지 않도록 건드리지 않는다.
  window.addEventListener("promhub:navigate", (event) => {
    const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
    if (screen !== "studio") cardEditor.close();
    if (screen === "studio" && saved) resetStudio();
    if (screen === "studio" && !draft) {
      const ownerId = getCurrentUser()?.id;
      if (ownerId) restoreDraftForOwner(ownerId);
    }
  });

  /** 담은 곳 이름을 주제로 삼는다. 같은 곳을 여러 장 담는 일이 흔해 이름이 겹치면 한 번만 적는다. */
  const photoTopic = (photos: StudioPhotoSelection[]): string => (
    [...new Set(photos.map((photo) => photo.title))].join(", ")
  );

  /**
   * 담은 사진 카드를 그린다. 사진을 빼면 다시 그려야 하므로 한 곳에 모아 둔다.
   * 첫 장이 대표라 목록 순서가 그대로 뜻을 가진다 — 빼면 그 다음 장이 대표가 된다.
   */
  const renderSelectedPhotos = (): void => {
    // 사진을 담거나 빼면 01 칸의 켜짐이 뒤집힌다. 담은 수가 바뀌는 유일한 자리라 여기서 알린다.
    // ⚠️ syncState 는 renderSelectedPhotos 를 부르지 않는다 — 서로 부르는 고리가 생기지 않는다.
    syncState();
    const total = selectedPhotos.length;
    if (total === 0) {
      briefPhoto.hidden = true;
      briefPhotoImage.removeAttribute("src");
      briefPhotoImage.alt = "";
      briefPhotoTitle.textContent = "";
      briefPhotoMeta.textContent = "";
      if (briefPhotoRest) {
        briefPhotoRest.innerHTML = "";
        briefPhotoRest.hidden = true;
      }
        return;
    }

    const [first] = selectedPhotos;
    briefPhotoImage.src = first.imageUrl;
    briefPhotoImage.alt = `${first.title} 선택 사진`;
    briefPhotoTitle.textContent = withExtraCount(first.title, total);
    // 「원본」 뒤 문구는 한 장일 때 예전 그대로다. 여러 장일 때만 개수·지역 수가 붙는다.
    briefPhotoMeta.textContent = total > 1
      ? photoSourceLabel(selectedPhotos)
      : (first.region ? `${first.provider} 원본 · ${first.region}` : `${first.provider} 원본`);
    // 나머지 사진도 보여준다. 「외 3장」이라는 글자만으로는 무엇을 담았는지 확인할 길이 없다.
    if (briefPhotoRest) {
      briefPhotoRest.innerHTML = selectedPhotos.slice(1).map((photo, index) => {
        const safeUrl = safeMediaUrl(photo.imageUrl);
        if (!safeUrl) return "";
        // 이름을 함께 보인다. 비슷한 바다 사진 아홉 장이 늘어서면 그림만으로는 무엇인지 모른다.
        return `<span class="brief-photo__slot">`
          + `<span class="brief-photo__frame">`
          + `<img class="brief-photo__thumb" src="${escapeHtml(safeUrl)}" alt="" loading="lazy" />`
          + `<button class="brief-photo__drop" type="button" data-photo-remove="${index + 1}" aria-label="${escapeHtml(photo.title)} 빼기">×</button>`
          + `</span>`
          + `<span class="brief-photo__name" title="${escapeHtml(photo.title)}">${escapeHtml(photo.title)}</span>`
          + `</span>`;
      }).join("");
      briefPhotoRest.hidden = total <= 1;
    }
    // 상한까지 찼으면 더 담을 데가 없다. 눌러서 다녀와도 하나도 못 담으니 아예 감춘다.
    if (briefPhotoMore) briefPhotoMore.hidden = total >= MAX_STUDIO_PHOTOS;
    briefPhoto.hidden = false;
  };

  /** 목록에 없는 직접 입력값까지 원래 폼 구조로 되돌린다. */
  const restoreBriefChoice = (field: "audience" | "tone" | "goal", value: string): void => {
    const select = root.querySelector<HTMLSelectElement>(`[data-choice="${field}"]`);
    const custom = root.querySelector<HTMLInputElement>(`[data-custom="${field}"]`);
    if (!select || !custom) return;
    const listed = Array.from(select.options).some((option) => option.value === value && option.value !== "");
    select.value = listed ? value : "";
    select.name = listed ? field : "";
    custom.value = listed ? "" : value;
    custom.name = listed ? "" : field;
    custom.required = !listed;
    custom.hidden = listed;
  };

  /** 저장된 URL을 현재 화면의 허용 규칙으로 다시 거른 뒤 검토 화면을 복원한다. */
  const restoreDraftForOwner = (ownerId: string): boolean => {
    const stored = loadStudioDraft(ownerId);
    if (!stored) return false;

    activeOwnerId = ownerId;
    brief = stored.brief;
    draft = stored.draft;
    selectedPhotos = stored.selectedPhotos.flatMap((photo) => {
      const safeUrl = safeMediaUrl(photo.imageUrl);
      return safeUrl ? [{ ...photo, imageUrl: safeUrl }] : [];
    });
    cuts = stored.cuts.flatMap((cut) => {
      const safeUrl = safeMediaUrl(cut.url);
      return safeUrl ? [{ ...cut, url: safeUrl, source: { ...cut.source } }] : [];
    });
    imageUrl = safeMediaUrl(stored.imageUrl);
    shotstackImageUrl = safeMediaUrl(stored.shotstackImageUrl);
    imageSource = stored.imageSource ? { ...stored.imageSource } : cuts[0]?.source;
    const videoUrl = safeMediaUrl(stored.video?.url);
    video = stored.video ? { ...stored.video, ...(videoUrl ? { url: videoUrl } : { url: undefined }) } : undefined;
    videoPicks = stored.videoPicks?.filter((index) => index < cuts.length);
    tags = [...stored.editor.tags];
    phase = "review";
    saved = false;
    savedPostId = undefined;
    published = false;
    publishResults.clear();

    topicInput.value = stored.brief.topic;
    knownFactsInput.value = stored.brief.knownFacts ?? "";
    factSourceInput.value = stored.factSource;
    authorInput.value = stored.author || "PromHub AI";
    restoreBriefChoice("audience", stored.brief.audience);
    restoreBriefChoice("tone", stored.brief.tone);
    restoreBriefChoice("goal", stored.brief.goal);
    titleInput.value = stored.editor.title;
    contentInput.value = stored.editor.content;
    promptInput.value = stored.editor.cardNewsPrompt;
    scriptInput.value = stored.editor.shortFormScript;
    imageCount.value = String(stored.imageCount);
    clearNotice(promptInput);
    clearNotice(scriptInput);

    renderTags();
    renderCuts();
    renderSelectedPhotos();
    showUnverifiedNotice(stored.draft.grounding);
    mediaPreview.hidden = cuts.length === 0;
    imageButton.textContent = cuts.some((cut) => cut.source.kind === "ai-generated")
      ? "카드뉴스 다시 만들기"
      : selectedPhotos.length > 0 ? "AI 카드뉴스 추가" : "카드뉴스 만들기";
    if (cuts.length > 0) {
      setStatus(cardnewsStatus, `임시저장한 카드뉴스 ${cuts.length}장을 불러왔습니다.`, "success");
    } else {
      cardnewsStatus.hidden = true;
    }
    if (videoUrl) {
      videoElement.src = videoUrl;
      videoElement.hidden = false;
    } else {
      videoElement.removeAttribute("src");
      videoElement.hidden = true;
    }
    videoButton.disabled = !shotstackImageUrl || (!videoApiKeyInput.value.trim() && !serverVideoReady);
    const savedTime = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
      .format(stored.savedAt);
    setStatus(draftSaveStatus, `${savedTime} 임시저장본을 불러왔습니다.`, "success");
    setStatus(formStatus, "임시저장한 작업을 복원했습니다. 내용을 이어서 검토할 수 있습니다.", "success");
    syncState();
    return true;
  };

  /**
   * 컷의 관광사진 부분을 담은 사진과 다시 맞춘다. AI 그림은 뒤에 그대로 남긴다.
   *
   * 컷은 문구를 만들 때 한 번 정해지고 끝이라, 그 뒤에 사진을 빼거나 더하면
   * 카드뉴스·내려받기·배포 미리보기에 없는 사진이 남거나 새 사진이 안 들어간다.
   * 주소를 하나씩 맞춰 지우는 대신 통째로 다시 세워, 어긋날 여지를 없앤다.
   */
  const syncCutsWithPhotos = (): void => {
    if (cuts.length === 0) return;
    cardEditor.close();
    const generated = cuts.filter((cut) => cut.source.kind !== "tourism-api");
    cuts = [
      ...selectedPhotos.map((photo) => ({
        url: photo.imageUrl,
        source: {
          kind: "tourism-api" as const,
          provider: photo.provider,
          title: photo.title,
          location: photo.region,
        },
      })),
      ...generated,
    ];
    // 컷 번호가 밀리므로 영상에 고른 것도 되돌린다. 남은 번호가 다른 사진을 가리키게 된다.
    videoPicks = undefined;
    imageSource = cuts[0]?.source;
    imageUrl = cuts[0]?.url;
    if (!cuts.some((cut) => cut.url === shotstackImageUrl)) shotstackImageUrl = cuts[0]?.url;
    // 03 카드뉴스 결과물을 그리는 곳이다. 이걸 빼먹으면 컷만 바뀌고 화면은 그대로 남는다.
    renderCuts();
    renderChannels();
    if (phase === "publish") renderPublish();
    syncState();
  };

  /**
   * 사진은 그대로 두고 만들어 둔 결과만 지운다.
   * 담은 곳이 달라지면 문구·카드뉴스·영상이 모두 그 곳들을 기준으로 다시 나와야 한다.
   */
  const restartFromTopic = (): void => {
    cardEditor.close();
    brief = undefined;
    draft = undefined;
    imageSource = undefined;
    imageUrl = undefined;
    shotstackImageUrl = undefined;
    attributedCopies.clear();
    video = undefined;
    cuts = [];
    videoPicks = undefined;
    tags = [];
    cropSource = undefined;
    canvasImages.clear();
    saved = false;
    savedPostId = undefined;
    phase = "empty";
    published = false;
    publishResults = new Map();
    videoElement.hidden = true;
    videoElement.removeAttribute("src");
    syncState();
  };

  /**
   * 담은 사진에 더한다.
   *
   * 새로 담은 곳 이름이 이미 있는 것뿐이면 글은 그대로 둔다 — 주제에 이미 그 곳이 적혀 있어
   * 만들어 둔 문구와 어긋나지 않는다. 처음 보는 곳이 섞이면 주제가 달라진 것이므로
   * 문구부터 다시 만들게 되돌린다. 그러지 않으면 사진에는 있는데 글에는 없는 곳이 생긴다.
   */
  const addPhotos = (added: StudioPhotoSelection[]): void => {
    const have = new Set(selectedPhotos.map((photo) => photo.imageUrl));
    const fresh = added.filter((photo) => !have.has(photo.imageUrl));
    if (fresh.length === 0) {
      setStatus(formStatus, "이미 담은 사진입니다.", "info");
      return;
    }
    const room = MAX_STUDIO_PHOTOS - selectedPhotos.length;
    const taken = fresh.slice(0, Math.max(room, 0));
    if (taken.length === 0) {
      setStatus(formStatus, `사진은 ${MAX_STUDIO_PHOTOS}장까지 담을 수 있습니다. 빼고 다시 담아 주세요.`, "error");
      return;
    }

    const knownPlaces = new Set(selectedPhotos.map((photo) => photo.title));
    const newPlaces = [...new Set(taken.map((photo) => photo.title).filter((title) => !knownPlaces.has(title)))];
    selectedPhotos = [...selectedPhotos, ...taken];

    const dropped = fresh.length - taken.length;
    const tail = dropped > 0 ? ` ${MAX_STUDIO_PHOTOS}장이 넘어 ${dropped}장은 담지 못했습니다.` : "";

    if (newPlaces.length === 0) {
      // 문구는 그대로 두지만 새로 담은 사진은 결과물에도 들어가야 한다.
      syncCutsWithPhotos();
      renderSelectedPhotos();
      setStatus(formStatus, `사진 ${taken.length}장을 더 담았습니다. 이미 주제에 있는 곳이라 그대로 이어서 만드시면 됩니다.${tail}`, "success");
      return;
    }

    // 새 곳이 생겼으니 주제를 늘리고 문구부터 다시 만든다.
    topicInput.value = photoTopic(selectedPhotos);
    restartFromTopic();
    renderSelectedPhotos();
    setStatus(formStatus, `「${newPlaces.join(", ")}」이(가) 새로 들어와 글 주제가 달라졌습니다. `
      + `문구부터 다시 만들어 주세요.${tail}`, "info");
  };

  /**
   * 사진첩에서 넘어온다. 보내는 쪽이 둘이다.
   *   사진 상세(gallery.ts) — 단수 필드 하나. 한 장이다
   *   워크스페이스 서랍(deck.ts)  — photos 배열. 최대 5장
   * 단수 필드를 계속 읽으므로 gallery.ts 는 손대지 않았다.
   */
  window.addEventListener("promhub:studio-photo-selected", (event) => {
    const detail = (event as CustomEvent<Partial<StudioPhotoSelection> & { photos?: unknown }>).detail;
    const raw = Array.isArray(detail?.photos) ? detail.photos : [detail];
    const photos = raw.flatMap((item) => {
      const value = item as Partial<StudioPhotoSelection> | undefined;
      const title = typeof value?.title === "string" ? value.title.trim() : "";
      const region = typeof value?.region === "string" ? value.region.trim() : "";
      const provider = typeof value?.provider === "string" && value.provider.trim()
        ? value.provider.trim()
        : "한국관광공사 관광사진 API";
      const imageUrl = typeof value?.imageUrl === "string" ? safeMediaUrl(value.imageUrl) : undefined;
      return title && imageUrl ? [{ title, region, imageUrl, provider }] : [];
    });
    if (photos.length === 0) return;

    // 「사진 더 담기」로 다녀온 것이면 지금 담은 것에 더한다. 같은 사진을 두 번 담으면 한 번만 남긴다.
    const appending = Boolean((detail as { append?: unknown } | undefined)?.append) && selectedPhotos.length > 0;
    if (appending) {
      addPhotos(photos);
      return;
    }

    resetStudio();
    selectedPhotos = photos;
    // 여러 곳을 담았으면 담은 곳을 모두 주제에 넣는다. 첫 곳만 넣으면 사진과 글이 어긋나고,
    // 무엇이 빠졌는지 화면에서 알아볼 수도 없다. 고치고 싶으면 그대로 지우면 된다.
    // 같은 곳을 여러 장 담는 일이 흔하므로 이름이 겹치면 한 번만 적는다.
    topicInput.value = photoTopic(photos);
    renderSelectedPhotos();
    setStatus(formStatus, photos.length > 1
      ? `사진 ${photos.length}장을 첨부했습니다. 글 주제를 확인한 뒤 문구를 만들어 주세요.`
      : "사진을 첨부했습니다. 글 주제를 확인한 뒤 문구를 만들어 주세요.", "success");
  });

  window.addEventListener("scroll", () => {
    const openPanel = root.querySelector<HTMLElement>(".model-dropdown__panel:not([hidden])");
    if (!openPanel || openPanel.closest(".studio-models__control")) return;
    openPanel.hidden = true;
    root.querySelector<HTMLButtonElement>('[data-action="toggle-model-picker"][aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
  }, { passive: true, capture: true });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (!target.closest(".model-dropdown")) {
      const openPanel = root.querySelector<HTMLElement>(".model-dropdown__panel:not([hidden])");
      const openToggle = root.querySelector<HTMLButtonElement>('[data-action="toggle-model-picker"][aria-expanded="true"]');
      if (openPanel) openPanel.hidden = true;
      openToggle?.setAttribute("aria-expanded", "false");
    }

    const editButton = target.closest<HTMLElement>('[data-cut-action="edit"]');
    if (editButton) {
      openCardEditor(Number(editButton.dataset.cutIndex));
      return;
    }

    const cutButton = target.closest<HTMLElement>('[data-cut-action="regenerate"]');
    if (cutButton) {
      void regenerateCut(Number(cutButton.dataset.cutIndex));
      return;
    }

    // 관광 데이터로 건너간다. 담아 오면 지금 것에 더해진다 — 사진첩이 그 신호를 기억한다.
    if (target.closest('[data-action="more-photos"]')) {
      // 이미 담은 사진을 알려 준다. 사진첩이 그것들을 「담김」으로 잠가 두 번 담기지 않게 한다.
      window.dispatchEvent(new CustomEvent("promhub:studio-wants-more-photos", {
        detail: { urls: selectedPhotos.map((photo) => photo.imageUrl) },
      }));
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "gallery" } }));
      return;
    }

    // 담은 사진 빼기. 첫 장이 대표라 빼면 그 다음 장이 대표가 된다.
    const dropButton = target.closest<HTMLElement>("[data-photo-remove]");
    if (dropButton) {
      const index = Number(dropButton.dataset.photoRemove);
      if (!Number.isInteger(index) || index < 0 || index >= selectedPhotos.length) return;
      const dropped = selectedPhotos[index];
      const wasAuto = topicInput.value.trim() === photoTopic(selectedPhotos);
      selectedPhotos = selectedPhotos.filter((_, at) => at !== index);
      // 주제를 손대지 않은 상태에서만 따라 지운다. 직접 고쳐 쓴 글을 덮어쓰면 안 된다.
      if (wasAuto) topicInput.value = photoTopic(selectedPhotos);
      // 그 곳의 마지막 사진이었다면 글에는 남아 있는데 사진이 없어진다.
      // 같은 곳을 여러 장 담았다면 한 장 빠져도 그 곳은 그대로라 문구를 다시 만들 이유가 없다.
      const placeGone = !selectedPhotos.some((photo) => photo.title === dropped.title);
      const remakeNeeded = Boolean(draft) && placeGone;
      if (remakeNeeded) {
        restartFromTopic();
      } else {
        // 문구는 그대로 두더라도 뺀 사진이 결과물에 남아 있으면 안 된다.
        canvasImages.delete(dropped.imageUrl);
        attributedCopies.delete(dropped.imageUrl);
        syncCutsWithPhotos();
      }
      renderSelectedPhotos();
      setStatus(formStatus, remakeNeeded
        ? `「${dropped.title}」을 빼서 글 주제가 달라졌습니다. 문구부터 다시 만들어 주세요.`
        : selectedPhotos.length > 0
          ? `「${dropped.title}」을 뺐습니다. 사진 ${selectedPhotos.length}장이 남았습니다.`
          : "담은 사진을 모두 뺐습니다. 사진첩에서 다시 담거나 주제만으로 만들 수 있습니다.",
      remakeNeeded ? "info" : "success");
      return;
    }

    // 영상에 넣을 사진 고르기.
    const pickButton = target.closest<HTMLElement>("[data-video-pick]");
    if (pickButton) {
      const index = Number(pickButton.dataset.videoPick);
      const picked = videoPickList();
      const on = picked.includes(index);
      // 하나도 안 남으면 만들 영상이 없다. 마지막 한 장은 빼지 못하게 한다.
      if (on && picked.length === 1) return;
      if (!on && picked.length >= MAX_VIDEO_CUTS) return;
      // 누른 순서가 곧 비치는 순서다. 번호로 다시 정렬하면 「세 번째 사진을 먼저 보여줘」를
      // 할 수 없어, 사진첩에서 다시 담는 것 말고는 순서를 바꿀 방법이 없어진다.
      videoPicks = on
        ? picked.filter((value) => value !== index)
        : [...picked, index];
      renderVideoPicks();
      return;
    }

    // 컷 넘기기. 보고 있는 컷을 바꾸고 다시 그린다 — 자르기 단추도 그 컷 기준으로 바뀌어야 한다.
    const stepButton = target.closest<HTMLElement>("[data-crop-step]");
    if (stepButton) {
      const id = stepButton.closest<HTMLElement>("[data-channel-card]")?.dataset.channelCard;
      if (id) {
        const next = shownCutFor(id) + Number(stepButton.dataset.cropStep);
        if (next >= 0 && next < cuts.length) {
          shownCut.set(id, next);
          renderChannels();
        }
      }
      return;
    }

    const anchorButton = target.closest<HTMLElement>("[data-anchor-channel]");
    if (anchorButton) {
      const id = anchorButton.dataset.anchorChannel;
      const value = anchorButton.dataset.anchor;
      if (id && (value === "start" || value === "center" || value === "end")) {
        anchors.set(anchorKey(id, shownCutFor(id)), value);
        renderChannels();
      }
      return;
    }

    const downloadButton = target.closest<HTMLElement>("[data-download]");
    if (downloadButton) {
      const channel = CHANNELS.find((item) => item.id === downloadButton.dataset.download);
      if (channel) void downloadForChannel(channel);
      return;
    }

    const copyButton = target.closest<HTMLElement>("[data-copy]");
    if (copyButton) {
      const channel = CHANNELS.find((item) => item.id === copyButton.dataset.copy);
      const isScript = channel?.asset === "video";
      const text = isScript
        ? scriptInput.value.trim() || draft?.shortFormScript || ""
        : contentInput.value.trim() || draft?.content || "";
      void copyToClipboard(text, isScript ? "대본" : "문구");
      return;
    }

    const prepareButton = target.closest<HTMLElement>("[data-prepare]");
    if (prepareButton) {
      const id = prepareButton.dataset.prepare;
      if (id) selected.add(id);
      renderPublish();
      return;
    }

    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "back-to-review") {
      phase = "review";
      published = false;
      syncState();
      shortformPanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
    } else if (action === "publish") {
      const publishButton = target.closest<HTMLButtonElement>('[data-action="publish"]');
      if (!publishButton) return;
      publishButton.disabled = true;
      // ⚠️⚠️ **저장이 배포 안으로 들어왔다.** 예전에는 검수 단계에서 이미 저장돼 있어서,
      //    배포까지 안 가고 나간 초안이 피드에 그대로 쌓였다.
      // ⚠️ 순서가 중요하다 — **준비 → 저장 → 게시**다. 저장을 먼저 하면 준비가 실패했을 때
      //    「배포 안 된 글」만 피드에 남는다. 지금 고치려는 것이 바로 그 상태다.
      // ⚠️ createPostOnServer 는 두 번 눌러도 같은 글을 다시 만들지 않는다 —
      //    게시가 실패해 다시 누를 때 같은 글이 두 벌 생기는 것을 막는다.
      setStatus(publishStatus, "배포할 파일을 준비하고 있습니다.");
      void preparePublishingAssets().then(async (assets) => {
        setStatus(publishStatus, "글을 서버에 저장하고 있습니다.");
        const postId = await createPostOnServer();
        setStatus(publishStatus, "연결한 SNS에 콘텐츠를 실제로 게시하고 있습니다.");
        return publishGeneratedPost(postId, [...selected], assets);
      }).then((response) => {
        publishResults = new Map(response.results.map((result) => [result.channel, result]));
        const failedResults = response.results.filter((result) => result.status === "failed");
        const publishedResults = response.results.filter((result) => result.status === "published");
        const manualResults = response.results.filter((result) => result.status === "manual");
        published = failedResults.length === 0;
        renderPublish();
        syncState();
        if (publishedResults.length > 0) window.dispatchEvent(new CustomEvent("promhub:post-published"));
        if (failedResults.length > 0) {
          setStatus(
            publishStatus,
            `${publishedResults.length}개 채널 게시 완료 · ${failedResults.length}개 실패. ${failedResults[0]?.message ?? "계정 연결과 권한을 확인해 주세요."}`,
            "error",
          );
          return;
        }
        setStatus(publishStatus, `SNS·자체 피드 ${publishedResults.length}건 게시 완료 · 수동 업로드 ${manualResults.length}건 준비됨.`, "success");
        completeNote.textContent = `실제 게시 ${publishedResults.length}건 · 파일 준비 ${manualResults.length}건이 완료되었습니다.`;
        completeThumbs.innerHTML = publishThumbs.innerHTML;
        completePanel.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
      }).catch((error) => {
        publishButton.disabled = false;
        setStatus(publishStatus, errorMessage(error), "error");
      });
    } else if (action === "feed") {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "feed" } }));
    } else if (action === "restart") {
      resetStudio();
    } else if (action === "regen-prompt") {
      regenerateFromPrompt();
    } else if (action === "regen-script") {
      rerenderFromScript();
    } else if (action === "toggle-model-picker") {
      const toggle = target.closest<HTMLButtonElement>('[data-action="toggle-model-picker"]');
      const panel = toggle?.closest<HTMLElement>(".model-dropdown")?.querySelector<HTMLElement>(".model-dropdown__panel");
      if (toggle && panel) {
        const opening = panel.hidden;
        if (opening) {
          panel.hidden = false;
          if (!toggle.closest(".studio-models__control")) positionModelPicker(toggle, panel);
          apiKeyInput.focus();
        } else {
          panel.hidden = true;
        }
        toggle.setAttribute("aria-expanded", String(opening));
      }
    }
  });

  publishChannels.addEventListener("change", (event) => {
    const target = event.target instanceof HTMLInputElement ? event.target : undefined;
    const id = target?.dataset.channel;
    if (!id) return;
    if (target.checked) selected.add(id);
    else selected.delete(id);
    renderPublish();
  });

  // 로그인 계정이 바뀌면 현재 화면의 작업을 치우되, 그 계정의 임시저장본 자체는 보존한다.
  // 새 계정에는 그 계정 키로 저장된 작업만 복원해 공용 PC에서 앞사람 내용이 보이지 않게 한다.
  window.addEventListener("promhub:auth-changed", () => {
    const nextOwnerId = getCurrentUser()?.id;
    if (nextOwnerId === activeOwnerId) return;
    if (draft || phase !== "empty") resetStudio(false);
    activeOwnerId = nextOwnerId;
    if (nextOwnerId) restoreDraftForOwner(nextOwnerId);
  });

  syncState();
}
