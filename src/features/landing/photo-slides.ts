/**
 * 히어로 사진 슬라이드. 랜딩과 로그인 후 홈이 함께 쓴다. 결정문 72·73절.
 *
 * ⚠️ 사진첩의 fetchPhotos 를 가져다 쓴다. 40절이 정한 「막는 길은 가져다 쓰는 것(import)뿐」
 *    이고 deck.ts:2 가 이미 같은 함수를 그렇게 쓴다. 「기능 간 import 금지」 관례는
 *    escapeHtml·safeMediaUrl 같은 순수 함수에만 붙은 것이라 그 둘만 여기 다시 선언한다.
 *
 * ⚠️ 두 화면이 뽑는 범위가 다르다 — 73절.
 *    · 랜딩: region 없음 → 서버가 검색이 아니라 전체 목록(galleryList1)을 준다
 *      (tourism-data-provider.ts:253-254). 「누구나 보는 소개」라 매번 달라야 해서 요청 두 번이다.
 *    · 홈: 소속 지자체 → gallerySearchList1. 「내 작업 공간」이라 반복이 자연스럽고,
 *      지역 검색이 전국보다 2.5~4배 느려(453~731ms 대 179~186ms) 요청을 한 번만 한다.
 *      ⚠️ 지역이 0장이면 전국으로 물러난다 — 실측에 0장인 지자체가 실제로 있다.
 */
import { fetchPhotos } from "../gallery/gallery-api";
import type { Photo } from "../gallery/types";

export type PhotoSlidesOptions = {
  /** 클래스 접두사. "landing" 이면 .landing__photo, "home-hero" 면 .home-hero__photo. */
  prefix: string;
  /** 이 화면에 있을 때만 타이머가 돈다. document.documentElement.dataset.screen 과 견준다. */
  screen: string;
  /**
   * 관광공사 검색어. 없으면 전국이다.
   * ⚠️ 계정의 province 를 그대로 넘기면 안 된다 — 가입 목록에는 실제와 다른 이름이 있어
   *    한 장도 안 나온다(「전남광주통합특별시 화순군」 0장). region-data.ts 의
   *    homeRegionFilter + regionSearchTerm 을 거친 값을 넘긴다.
   */
  region?: string;
};

/** 한 장이 화면에 머무는 시간. 시안 heroIntervalSec 기본 6초.
 *  ⚠️ CSS 가 아니라 타이머 값이라 토큰이 아니다 — home.ts 의 STORY_DURATION_MS 와 같은 자리다. */
const SLIDE_DURATION_MS = 6_000;

/** 화면에 올릴 장수. 시안 「현재 6장」. 받은 것이 이보다 적으면 온 만큼만 쓴다. */
const SLIDE_COUNT = 6;

// escapeHtml 과 마찬가지로 safeMediaUrl 도 기능 간 import 금지 규칙에 따라 여기에 다시 선언한다.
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

/** Fisher–Yates. ⚠️ 저장소에 셔플 헬퍼가 없어서(src/ 안 Math.random 0건) 여기 둔다. */
function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 캡션 — 「시·도 시·군·구 · 장소명」. 시안 v2E 항목 22.
 *
 * region 은 관광공사 galPhotographyLocation 자유 문자열이라 모양이 고르지 않다.
 * 실측(400장): 3토막 69.5%(읍·면까지) · 2토막 25.5% · 1토막 4.3% · 4토막 0.8%.
 * 앞 두 토막만 쓰면 셋 다 맞는다 — 「제주특별자치도 제주시 한경면」 → 「제주특별자치도 제주시」,
 * 4토막 「충청북도 제천시 모산동, 비룡담저수지」 → 「충청북도 제천시」.
 *
 * ⚠️ 두 토막이 안 되면 그대로 쓴다. 1토막은 대개 광역시 이름이라 뜻이 통한다(「부산광역시 · 복국」).
 *    ⚠️ 다만 지역이 아닌 값도 드물게 온다(실측 400장 중 「신승반점」 1건 = 0.25%).
 *       지어내지 않고 온 값을 그대로 보여 준다.
 */
function captionFor(photo: Photo): string {
  const parts = (photo.region ?? "").trim().split(/\s+/).filter(Boolean);
  const place = parts.length >= 2 ? parts.slice(0, 2).join(" ") : parts.join(" ");
  return place ? `${place} · ${photo.title}` : photo.title;
}

/**
 * 쓸 사진을 고른다.
 *
 * **전국(region 없음) — 요청 두 번.** 서버가 제목순(arrange: "A")으로 주기 때문에 1쪽만
 * 받으면 **언제나 같은 12장**이다. 그래서 1쪽에서 totalPages 를 읽고 임의의 쪽을 한 번 더
 * 받는다(실측 510쪽 · 6,115장). ⚠️ 마지막 쪽은 뺀다 — 끝쪽은 12장이 안 찬다.
 *
 * **지역 — 요청 한 번.** 「내 작업 공간」이라 반복이 자연스럽고, 지역 검색이 느려
 * 요청을 늘리면 첫 장까지 1초를 넘긴다. ⚠️ **0장이면 전국으로 물러난다** — 가입 목록에
 * 없는 시/도이거나 관광공사에 사진이 없는 지자체가 실제로 있다(73절).
 *
 * ⚠️ 어느 쪽이든 **「사진 0장」 검사가 꼭 있어야 한다** — 범위를 넘긴 쪽은 오류가 아니라
 *    200 + 빈 목록으로 온다(실측). 실패만 보면 안 걸린다.
 */
async function pickPhotos(signal: AbortSignal, region?: string): Promise<Photo[]> {
  if (region) {
    try {
      const scoped = await fetchPhotos(1, { region }, signal);
      if (scoped.photos?.length) return shuffled(scoped.photos).slice(0, SLIDE_COUNT);
    } catch {
      // 지역 검색이 실패해도 전국으로 이어 간다.
    }
  }

  const first = await fetchPhotos(1, {}, signal);
  const pool = first.photos ?? [];
  // 지역에서 물러나 온 길이면 여기서 멈춘다 — 요청을 셋으로 늘리면 1초를 넘긴다.
  if (region) return shuffled(pool).slice(0, SLIDE_COUNT);

  const lastFullPage = Math.max(1, (first.totalPages ?? 1) - 1);
  if (lastFullPage > 1) {
    const page = 1 + Math.floor(Math.random() * lastFullPage);
    try {
      const random = await fetchPhotos(page, {}, signal);
      if (random.photos?.length) return shuffled(random.photos).slice(0, SLIDE_COUNT);
    } catch {
      // 두 번째는 없어도 된다. 첫 쪽으로 이어 간다 — 사진이 아예 없는 것보다 낫다.
    }
  }
  return shuffled(pool).slice(0, SLIDE_COUNT);
}

/**
 * 한 장이 실제로 뜰 때까지 기다린다. 크로스페이드가 빈 레이어로 번지지 않게 한다.
 * ⚠️ 실패해도 resolve 한다 — 한 장이 404 여도 나머지는 계속 돌아야 한다.
 *    gallery.ts 의 fillMissingSizes 가 같은 이유로 error 에서도 resolve 한다.
 */
function whenReady(image: HTMLImageElement): Promise<void> {
  if (image.complete && image.naturalWidth > 0) return Promise.resolve();
  return new Promise((resolve) => {
    image.addEventListener("load", () => resolve(), { once: true });
    image.addEventListener("error", () => resolve(), { once: true });
  });
}

export function startPhotoSlides(root: HTMLElement, options: PhotoSlidesOptions): void {
  const { prefix, screen, region } = options;
  const stage = root.querySelector<HTMLElement>(`.${prefix}__photos`);
  const foot = root.querySelector<HTMLElement>(`.${prefix}__foot`);
  const caption = root.querySelector<HTMLElement>(`.${prefix}__caption`);
  const dots = root.querySelector<HTMLElement>(`.${prefix}__dots`);
  if (!stage || !foot || !caption || !dots) return;

  const onScreen = (): boolean => document.documentElement.dataset.screen === screen;
  const controller = new AbortController();

  void pickPhotos(controller.signal, region)
    .then((photos) => {
      const usable = photos.filter((photo) => safeMediaUrl(photo.imageUrl));
      // 한 장도 못 받으면 아무것도 그리지 않는다. 사진 없는 랜딩이 그대로 남는다 — 71절.
      if (usable.length === 0) return;
      run(usable);
    })
    .catch(() => {
      // 사진을 못 받아도 랜딩은 그대로 선다. 배경과 어둠막 넷이 이미 글자를 받쳐 준다.
    });

  function run(photos: Photo[]): void {
    const layers = photos.map((photo) => {
      const image = document.createElement("img");
      image.className = `${prefix}__photo`;
      image.alt = "";
      // 장식이라 보조기기가 읽을 것이 없다. 컨테이너에 이미 aria-hidden 이 있다.
      image.decoding = "async";
      image.dataset.photoId = photo.id;
      stage!.append(image);
      return image;
    });

    // ⚠️ src 는 필요할 때만 채운다. 여섯 장을 한꺼번에 받으면 첫 화면에서 1.5MB 가 나간다
    //    (실측 평균 248KB/장). 지금 것과 다음 것만 있으면 크로스페이드가 끊기지 않는다.
    const fill = (index: number): void => {
      const image = layers[index];
      if (!image || image.src) return;
      const url = safeMediaUrl(photos[index].imageUrl);
      if (url) image.src = url;
    };

    if (photos.length > 1) {
      dots!.innerHTML = "";
      for (let index = 0; index < photos.length; index++) {
        const dot = document.createElement("span");
        dot.className = `${prefix}__dot`;
        dots!.append(dot);
      }
    }

    let current = 0;
    let timer: number | undefined;

    const show = (index: number): void => {
      current = index;
      layers.forEach((layer, position) => layer.classList.toggle(`${prefix}__photo--active`, position === index));
      [...dots!.children].forEach((dot, position) => dot.classList.toggle(`${prefix}__dot--active`, position === index));
      caption!.textContent = captionFor(photos[index]);
      fill((index + 1) % photos.length);
    };

    /**
     * 다음 장으로. ⚠️ 다음 장이 뜬 것을 확인하고 넘어간다 — 안 그러면 검은 화면으로 페이드된다.
     * 기다리는 동안 화면을 떠났으면 그대로 멈춘다.
     */
    const advance = async (): Promise<void> => {
      const next = (current + 1) % photos.length;
      fill(next);
      await whenReady(layers[next]);
      if (controller.signal.aborted || !onScreen()) return;
      show(next);
      schedule();
    };

    const schedule = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void advance(), SLIDE_DURATION_MS);
    };

    const stop = (): void => {
      window.clearTimeout(timer);
      timer = undefined;
    };

    // 첫 장은 뜨는 대로 보여 준다. 두 번째 장은 그때 미리 받아 둔다.
    fill(0);
    void whenReady(layers[0]).then(() => {
      if (controller.signal.aborted) return;
      show(0);
      foot!.hidden = false;
      // ⚠️ 움직임을 줄이라고 했으면 타이머를 아예 안 건다 — 첫 장만 두고 멈춘다.
      //    home.ts 의 startBrowseStory 는 채우기만 끄고 타이머는 계속 도는데, 그쪽을 따르지 않는다.
      if (reduceMotion.matches || photos.length < 2) return;
      if (onScreen()) schedule();
    });

    /**
     * ⚠️ 랜딩을 떠나면 멈추고 돌아오면 다시 건다.
     * startBrowseStory 에는 이 정리가 없어 화면을 떠난 뒤에도 타이머가 영원히 돈다.
     * navigate 는 요청일 뿐이고 main.ts 가 다른 화면으로 돌릴 수 있어, 한 박자 뒤에 확인한다.
     */
    window.addEventListener("promhub:navigate", () => {
      queueMicrotask(() => {
        if (!onScreen() || reduceMotion.matches || photos.length < 2) stop();
        else if (timer === undefined) schedule();
      });
    });

    // 설정을 도중에 바꿔도 따라간다. 켜면 멈추고, 끄면 다시 돈다.
    reduceMotion.addEventListener("change", () => {
      if (reduceMotion.matches) stop();
      else if (onScreen() && photos.length > 1 && timer === undefined) schedule();
    });
  }
}

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
