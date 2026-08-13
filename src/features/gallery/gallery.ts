import { fetchAudioGuides, fetchPhotos, fetchTourismDataConfig } from "./gallery-api";
import type { AudioGuide, Photo, TourismDataConfig } from "./types";

const REGIONS = ["전체", "서울", "부산", "강원", "충청", "전라", "경상", "제주"];

/** 지역 필터를 걸지 않는 값. 이 칩이 눌린 동안에는 region 파라미터를 아예 보내지 않는다. */
const ALL_REGIONS = REGIONS[0];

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

/** 이 폭 이하는 CSS가 1열로 쌓으므로 행 계산을 하지 않는다. 520px 브레이크포인트와 짝이다. */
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

/** 로딩 스켈레톤. 회색 사각형 하나가 아니라 실제 행 배치를 닮게 높이와 비율을 달리한다. */
const SKELETON_ROWS: Array<{ height: number; ratios: number[] }> = [
  { height: 246, ratios: [2.333, 0.75, 1.333] },
  { height: 212, ratios: [1, 1.5, 0.5625, 1.333] },
  { height: 268, ratios: [1.5, 1, 0.75] },
];

type GalleryRow = {
  photos: Photo[];
  /** 계산된 행 높이. 1열 구간에서는 행 계산을 하지 않아 비어 있다. */
  height?: number;
  /** 마지막에 남아 가득 차지 않은 행. 남는 가로 공간을 채우지 않는다. */
  partial: boolean;
};

type LoadMode = "replace" | "append";
type DataMode = "photo" | "audio";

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
  if (containerWidth <= SINGLE_COLUMN_MAX_WIDTH) return [{ photos, partial: false }];
  return buildRows(photos, containerWidth, ROW_GAP);
}

function photoFrame(photo: Photo, ratioSum: number): string {
  const ratio = photoRatio(photo);
  const imageUrl = safeMediaUrl(photo.imageUrl);
  const metadata = [photo.region, photo.photographer].filter(Boolean).join(" · ");
  return `
          <figure class="gallery-photo" style="--photo-ratio: ${ratio.toFixed(4)}; --photo-grow: ${(ratio / ratioSum).toFixed(4)};">
            ${imageUrl
    ? `<img class="gallery-photo__image" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
    : `<span class="gallery-photo__placeholder" aria-hidden="true">${escapeHtml(ratioLabel(photo))}</span>`}
            <figcaption class="gallery-photo__caption">
              <span class="gallery-photo__title">${escapeHtml(photo.title)}</span>
              <span class="gallery-photo__region">${escapeHtml(metadata)}</span>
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
    ? `${conditions.join(" · ")} 조건에 맞는 ${mode === "photo" ? "사진" : "오디오 가이드"}를 찾지 못했습니다. 검색어를 지우거나 다른 지역을 선택해 보세요.`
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
  return `
        <div class="gallery-providers" aria-label="한국관광공사 API 연결 상태">
          <span class="gallery-provider" data-ready="${photoReady}">관광사진 ${photoReady ? "연결됨" : "키 필요"}</span>
          <span class="gallery-provider" data-ready="${audioReady}">오디오 가이드 ${audioReady ? "연결됨" : "키 필요"}</span>
        </div>`;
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
        <div class="gallery-chips" role="group" aria-label="지역 선택">${REGIONS.map((region) => `
          <button class="gallery-chip" type="button" data-region="${escapeHtml(region)}" data-active="${region === ALL_REGIONS}" aria-pressed="${region === ALL_REGIONS}">${escapeHtml(region)}</button>`).join("")}
        </div>
        <p class="gallery__count" hidden></p>
      </div>
      <div class="gallery__body"></div>
      <div class="gallery__foot" hidden>
        <span class="gallery__progress" role="status"></span>
        <button class="gallery__more" type="button" data-action="more">사진 더 불러오기</button>
      </div>
    </section>`;
}

export function mountGallery(root: HTMLElement): void {
  root.innerHTML = shell();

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
  let keyword = "";
  let page = 1;
  let totalPages = 1;
  let totalItems = 0;
  let controller: AbortController | undefined;
  let searchTimer = 0;
  /** 그리드를 그릴 때 쓴 컨테이너 폭. 폭이 그대로면 앞쪽 행을 다시 그리지 않아도 된다. */
  let renderedWidth = 0;

  const query = (): { region?: string; keyword?: string } => ({
    region: region === ALL_REGIONS ? undefined : region,
    keyword: keyword || undefined,
  });

  const syncChips = (): void => {
    for (const chip of root.querySelectorAll<HTMLElement>(".gallery-chip")) {
      const active = chip.dataset.region === region;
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
      body.innerHTML = emptyState(region, keyword, dataMode);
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
  };

  const renderFoot = (message?: string): void => {
    more.disabled = false;
    more.textContent = message ? "다시 시도" : `${dataMode === "photo" ? "사진" : "오디오"} 더 불러오기`;
    more.hidden = !message && page >= totalPages;
    const loaded = dataMode === "photo" ? photos.length : audioGuides.length;
    progress.textContent = message ?? `${loaded} OF ${totalItems}`;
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
      keyword = "";
      search.value = "";
      syncChips();
      void load("replace");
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
    .then((config) => { providerStateRoot.innerHTML = providerState(config); })
    .catch(() => { providerStateRoot.innerHTML = providerState(undefined); });
  void load("replace");
}
