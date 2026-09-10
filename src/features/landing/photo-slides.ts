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
  /**
   * 한 바퀴를 다 돌면 새 사진으로 갈아 끼운다.
   * ⚠️ **홈만 켠다.** 랜딩은 한 바퀴(73초) 안에 대개 떠나고, 무엇보다 미결
   *    「로그인해도 랜딩이 사진을 받는다」가 **「한 번 낭비」에서 「계속 낭비」로** 커진다 — 78절.
   */
  refresh?: boolean;
};

/** 한 장이 화면에 머무는 시간. 시안 heroIntervalSec 기본 6초.
 *  ⚠️ CSS 가 아니라 타이머 값이라 토큰이 아니다.
 *  ⚠️ 예전에 home.ts 의 STORY_DURATION_MS 를 짝으로 들었는데 **그것은 79절에서 사라졌다** —
 *     시안 E 에 자동 넘김이 없어 둘러보기 캐러셀이 타이머를 아예 안 쓴다. 이제 이 값이 하나뿐이다. */
const SLIDE_DURATION_MS = 6_000;

/**
 * 화면에 올릴 장수. 받은 것이 이보다 적으면 온 만큼만 쓴다.
 *
 * ⚠️ **시안은 「현재 6장」인데 12장을 쓴다 — 시안을 안 따른 자리(78절).**
 *    서버가 한 쪽에 **12장**을 주는데(`gallery-api.ts` `ITEMS_PER_PAGE`) 6장만 쓰면
 *    **받은 것의 절반을 버린다.** 12장으로 올리면 **요청을 하나도 안 늘리고** 한 바퀴가
 *    36.5초 → 약 73초가 되고, 그만큼 갈아 끼우기도 뜸해진다.
 *    ⚠️ 점도 12개가 된다 — 실측 224px, 390 에서 발 영역 350px 이라 들어간다.
 */
const SLIDE_COUNT = 12;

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

/**
 * 처음 고른 것과 **갈아 끼울 때 쓸 질의**를 함께 들고 다닌다.
 * ⚠️ `region` 은 넘겨받은 값이 아니라 **실제로 사진이 나온 질의**다 —
 *    지역이 0장이라 전국으로 물러났으면 여기 `undefined` 가 들어간다.
 */
type Picked = { photos: Photo[]; region?: string; totalPages: number };

/**
 * 임의 쪽. ⚠️ **마지막 쪽은 뺀다** — 끝쪽은 12장이 안 차서 뽑을 것이 모자란다.
 * ⚠️ 첫 고르기와 갈아 끼우기가 **같은 규칙을 쓴다.** 두 벌로 두면 갈라진다(40절).
 * 쪽이 하나뿐이면 1 을 준다 — 부르는 쪽이 「새 사진이 있을 수 없다」로 읽는다.
 */
function randomPage(totalPages: number): number {
  const lastFullPage = Math.max(1, totalPages - 1);
  if (lastFullPage <= 1) return 1;
  return 1 + Math.floor(Math.random() * lastFullPage);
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
async function pickPhotos(signal: AbortSignal, region?: string): Promise<Picked> {
  if (region) {
    try {
      const scoped = await fetchPhotos(1, { region }, signal);
      if (scoped.photos?.length) {
        return { photos: shuffled(scoped.photos).slice(0, SLIDE_COUNT), region, totalPages: scoped.totalPages ?? 1 };
      }
    } catch {
      // 지역 검색이 실패해도 전국으로 이어 간다.
    }
  }

  const first = await fetchPhotos(1, {}, signal);
  const pool = first.photos ?? [];
  const totalPages = first.totalPages ?? 1;
  // ⚠️ 지역에서 물러나 온 길이면 여기서 멈추고 **전국을 쓴 질의로 적어 돌려준다** —
  //    갈아 끼우기도 전국으로 가야 한다. 요청을 셋으로 늘리면 1초를 넘긴다.
  if (region) return { photos: shuffled(pool).slice(0, SLIDE_COUNT), totalPages };

  const page = randomPage(totalPages);
  if (page > 1) {
    try {
      const random = await fetchPhotos(page, {}, signal);
      if (random.photos?.length) return { photos: shuffled(random.photos).slice(0, SLIDE_COUNT), totalPages };
    } catch {
      // 두 번째는 없어도 된다. 첫 쪽으로 이어 간다 — 사진이 아예 없는 것보다 낫다.
    }
  }
  return { photos: shuffled(pool).slice(0, SLIDE_COUNT), totalPages };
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

/**
 * ⚠️⚠️ **정리(teardown)를 돌려준다 — 87절.**
 *
 * 이 함수는 **한 번 부르는 것을 전제로** 만들어졌다. 랜딩(`mountLanding`)과 홈은 마운트 때
 * 한 번만 부르므로 그 전제가 깨진 적이 없었다. **인증 화면은 다르다** — `auth.ts` 의
 * `render()` 가 `root.innerHTML` 을 통째로 갈고 **다섯 자리에서 불린다**(부팅 때만 두 번).
 *
 * ⚠️ 안의 가드(`if (started || pending) return`)는 **호출마다 새로 만들어지는 클로저**라
 *    **호출끼리는 안 막는다.** 그대로 두면 부팅 때 관광 사진 요청이 두 배가 되고
 *    `promhub:navigate` 리스너가 쌓인다.
 *
 * ⚠️ **새로 만드는 것이 아니라 밖으로 내주는 것이다** — `stop()`(타이머)과 `pending?.abort()`
 *    (떠 있는 요청)는 78절이 이미 안에 갖고 있었다. 여기서는 **리스너 둘까지** 함께 거둔다.
 *
 * **정리하는 것 넷** — ⑴ 넘김 타이머 ⑵ `promhub:navigate` 리스너
 * ⑶ 떠 있는 요청(`AbortController`) ⑷ `prefers-reduced-motion` 리스너.
 * ⚠️ ⑷ 는 `run()` 안에서 걸리므로 **사진이 오기 전에 정리하면 아직 없다** — 그때는 건너뛴다.
 *
 * ⚠️ **랜딩과 홈은 반환값을 안 받는다.** 안 부르면 예전과 똑같이 돈다 — 동작 0 변화다.
 */
export function startPhotoSlides(root: HTMLElement, options: PhotoSlidesOptions): () => void {
  const { prefix, screen, region, refresh } = options;
  const stage = root.querySelector<HTMLElement>(`.${prefix}__photos`);
  const foot = root.querySelector<HTMLElement>(`.${prefix}__foot`);
  const caption = root.querySelector<HTMLElement>(`.${prefix}__caption`);
  const dots = root.querySelector<HTMLElement>(`.${prefix}__dots`);
  // ⚠️ 자리가 없으면 아무것도 안 걸었으므로 **거둘 것도 없는 정리**를 돌려준다.
  //    `undefined` 를 돌려주면 부르는 쪽마다 검사가 생긴다.
  if (!stage || !foot || !caption || !dots) return () => {};

  const onScreen = (): boolean => document.documentElement.dataset.screen === screen;

  /**
   * ⚠️ 요청마다 새 컨트롤러다. 예전에는 하나를 만들어 두고 **`abort()` 를 아무도 안 불렀다**
   *    (전수 0건 — 저장소의 다른 여섯 곳은 `pending?.abort()` 를 쓴다). 78절.
   */
  let pending: AbortController | undefined;
  /** run() 이 돌았는가. 떠났다 돌아왔을 때 **다시 받을지**를 이것으로 가른다. */
  let started = false;
  /** run() 이 채운다 — 바깥 리스너가 타이머를 멈추고 다시 걸 수 있게. */
  let onNavigate: (() => void) | undefined;
  /** run() 이 채운다 — 정리가 타이머를 끌 수 있게. 사진이 오기 전에는 undefined 다. */
  let onStop: (() => void) | undefined;
  /** run() 이 채운다 — 정리가 reduced-motion 리스너를 뗄 수 있게. 이름이 있어야 뗀다. */
  let onReduceMotion: (() => void) | undefined;

  const load = (): void => {
    if (started || pending) return;
    const controller = new AbortController();
    pending = controller;
    void pickPhotos(controller.signal, region)
      .then((picked) => {
        const usable = picked.photos.filter((photo) => safeMediaUrl(photo.imageUrl));
        // 한 장도 못 받으면 아무것도 그리지 않는다. 사진 없는 랜딩이 그대로 남는다 — 71절.
        if (usable.length === 0) return;
        started = true;
        run(usable, picked);
      })
      .catch(() => {
        // 사진을 못 받아도 랜딩은 그대로 선다. 배경과 어둠막 넷이 이미 글자를 받쳐 준다.
      })
      .finally(() => {
        if (pending === controller) pending = undefined;
      });
  };

  /**
   * ⚠️⚠️ **이 리스너는 run() 밖에 있어야 한다.** 예전에는 run() 안이라
   *    **사진이 오기 전에는 리스너가 아예 없었다** — 그러면 첫 요청을 끊을 수도,
   *    돌아왔을 때 다시 받을 수도 없다. 78절.
   * navigate 는 요청일 뿐이고 main.ts 가 다른 화면으로 돌릴 수 있어 한 박자 뒤에 확인한다.
   */
  const handleNavigate = (): void => {
    queueMicrotask(() => {
      if (!onScreen()) {
        // ⚠️ 떠나면 뜬 요청을 끊는다. 갈아 끼우기가 들어오면서 요청이 되풀이되기 때문이다.
        pending?.abort();
        pending = undefined;
        onNavigate?.();
        return;
      }
      // ⚠️ 끊고 돌아왔는데 사진이 없으면 다시 받는다. **끊기만 하면 회귀다** —
      //    돌아와도 사진이 영영 없다. 재시도가 짝이다(78절 ㉢).
      if (!started) { load(); return; }
      onNavigate?.();
    });
  };
  window.addEventListener("promhub:navigate", handleNavigate);

  load();

  return (): void => {
    window.removeEventListener("promhub:navigate", handleNavigate);
    if (onReduceMotion) reduceMotion.removeEventListener("change", onReduceMotion);
    pending?.abort();
    pending = undefined;
    onStop?.();
  };

  function run(photos: Photo[], picked: Picked): void {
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
    /** 요청이 떠 있는 동안에는 새로 안 건다 — 안 그러면 느린 응답에서 요청이 쌓인다. */
    let refreshing = false;
    /** 두 걸음 중 **미룬 한 장**. 응답이 왔을 때 활성이던 슬롯과 그때의 새 목록이다. */
    let pendingSwap: { photos: Photo[]; index: number } | undefined;

    /**
     * 한 슬롯을 갈아 끼운다.
     *
     * ⚠️ **`photos[i]` 와 `layers[i].src` 를 한 문장 안에서 함께 바꾼다.** 따로 바꾸면
     *    한 프레임 동안 **다른 사진의 캡션**이 뜬다 — `show()` 가 `captionFor(photos[index])` 를 읽기 때문이다.
     * ⚠️ **`removeAttribute("src")` 를 쓰지 않는다.** 지우면 그 사이에 **빈칸인 순간**이 생긴다.
     *    바로 대입하면 없다(실측: 대입 직후 `complete` 참 유지).
     * ⚠️ 아직 안 채운 슬롯은 `src` 를 안 건드린다 — `fill()` 이 **새 `photos[i]`** 로 채운다.
     */
    const swapSlot = (index: number, photo: Photo): void => {
      const url = safeMediaUrl(photo.imageUrl);
      if (!url) return;
      photos[index] = photo;
      layers[index].dataset.photoId = photo.id;
      if (layers[index].src) layers[index].src = url;
    };

    /**
     * 두 걸음 갈아 끼우기 — **첫 걸음**.
     *
     * ⚠️⚠️ **왜 두 걸음인가.** 한 걸음으로 전부 바꾸면 **보고 있는 장을 건드리게 된다.**
     *    `src` 를 대입하는 순간 화면이 그 자리에서 갈아 끼워지고, **크로스페이드도
     *    캡션 짝맞춤도 없어진다.** 그래서 활성 슬롯만 남겨 두고, 그 장이 **내려간 뒤에** 바꾼다.
     *    ⚠️ 복잡해 보인다고 한 걸음으로 되돌리지 말 것 — 그것이 이 구조의 이유다. 78절.
     *
     * ⚠️ 규칙을 「마지막 슬롯을 뺀 나머지」가 아니라 **「지금 활성인 슬롯을 뺀 나머지」**로 적는다.
     *    그러면 응답이 6초를 넘겨 와도, 한 바퀴를 더 돌아 와도 저절로 맞는다.
     */
    const swapInto = (next: Photo[]): void => {
      for (let index = 0; index < photos.length && index < next.length; index++) {
        if (index === current) {
          pendingSwap = { photos: next, index };
          continue;
        }
        swapSlot(index, next[index]);
      }
    };

    /**
     * 한 바퀴를 다 돌 무렵 새 사진을 미리 받는다.
     *
     * ⚠️ **임의 쪽을 부른다.** `page=1` 만 부르면 서버가 제목순이라 **언제나 같은 12장**이다 —
     *    전주시 786장·66쪽, 제주시 1,490장·125쪽인데 첫 12장만 보고 있었다(78절).
     *    쪽만 바꾸는 것이라 **요청 수는 그대로**다.
     * ⚠️ **「사진 0장」 검사가 꼭 있어야 한다** — 범위 밖 쪽은 오류가 아니라 **200 + 빈 목록**이다(72절).
     * ⚠️ 새 목록도 `safeMediaUrl` 로 거른다. 안 거르면 `src` 가 안 채워지는데,
     *    **`src` 없는 `<img>` 는 `complete: true · naturalWidth: 0`** 이라 `whenReady` 가 영영 안 풀린다.
     */
    const refreshPhotos = async (): Promise<void> => {
      if (!refresh || refreshing || pending || picked.totalPages <= 1) return;
      refreshing = true;
      const controller = new AbortController();
      pending = controller;
      try {
        const page = randomPage(picked.totalPages);
        const next = await fetchPhotos(page, picked.region ? { region: picked.region } : {}, controller.signal);
        const usable = (next.photos ?? []).filter((photo) => safeMediaUrl(photo.imageUrl));
        if (usable.length === 0) return;
        swapInto(shuffled(usable));
      } catch {
        // 실패해도 옛 목록으로 계속 돈다. 다음 바퀴에서 다시 건다.
      } finally {
        if (pending === controller) pending = undefined;
        refreshing = false;
      }
    };

    const show = (index: number): void => {
      current = index;
      layers.forEach((layer, position) => layer.classList.toggle(`${prefix}__photo--active`, position === index));
      [...dots!.children].forEach((dot, position) => dot.classList.toggle(`${prefix}__dot--active`, position === index));
      caption!.textContent = captionFor(photos[index]);
      fill((index + 1) % photos.length);
      // ⚠️ 마지막 장에서 미리 받는다 — 6초 창이 왕복(지역 545ms + 이미지 83ms)의 10배다.
      //    reduced-motion 이면 타이머가 없어 여기 영영 못 오고, 그래서 재요청도 0 이다.
      if (index === photos.length - 1) void refreshPhotos();
    };

    /**
     * 다음 장으로. ⚠️ 다음 장이 뜬 것을 확인하고 넘어간다 — 안 그러면 검은 화면으로 페이드된다.
     * 기다리는 동안 화면을 떠났으면 그대로 멈춘다.
     */
    const advance = async (): Promise<void> => {
      const next = (current + 1) % photos.length;
      fill(next);
      await whenReady(layers[next]);
      if (!onScreen()) return;
      show(next);
      // 두 걸음 중 **두 번째 걸음** — 미뤄 둔 그 한 장이 이제 활성이 아니므로 바꾼다.
      if (pendingSwap && pendingSwap.index !== current) {
        const replacement = pendingSwap.photos[pendingSwap.index];
        if (replacement) swapSlot(pendingSwap.index, replacement);
        pendingSwap = undefined;
      }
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
    // 정리가 이 타이머까지 끌 수 있게 밖으로 올린다(87절).
    onStop = stop;

    // 첫 장은 뜨는 대로 보여 준다. 두 번째 장은 그때 미리 받아 둔다.
    fill(0);
    void whenReady(layers[0]).then(() => {
      show(0);
      foot!.hidden = false;
      // ⚠️ 움직임을 줄이라고 했으면 타이머를 아예 안 건다 — 첫 장만 두고 멈춘다.
      //    (예전에 home.ts 의 startBrowseStory 를 「그렇게 안 하는 쪽」으로 들었으나 79절에서 사라졌다.)
      if (reduceMotion.matches || photos.length < 2) return;
      if (onScreen()) schedule();
    });

    /**
     * ⚠️ 랜딩을 떠나면 멈추고 돌아오면 다시 건다.
     * ⚠️⚠️ 여기 「startBrowseStory 에는 이 정리가 없다」고 적혀 있었는데 **이미 틀린 말이었다** —
     *    73절이 그쪽에도 같은 정리를 넣었다. 그 뒤로 고쳐 적지 않아 남아 있었다(70절 「밀렸다 vs 틀렸다」).
     *    그리고 79절에서 startBrowseStory 자체가 사라졌다.
     * ⚠️ 리스너 자체는 **바깥**에 있다(요청을 끊으려면 사진이 오기 전에도 있어야 한다).
     *    여기서는 타이머 조작만 넘겨 준다.
     */
    onNavigate = (): void => {
      if (!onScreen() || reduceMotion.matches || photos.length < 2) stop();
      else if (timer === undefined) schedule();
    };

    // 설정을 도중에 바꿔도 따라간다. 켜면 멈추고, 끄면 다시 돈다.
    // ⚠️ 이름을 준다 — 익명이면 정리가 뗄 수 없다(87절).
    onReduceMotion = (): void => {
      if (reduceMotion.matches) stop();
      else if (onScreen() && photos.length > 1 && timer === undefined) schedule();
    };
    reduceMotion.addEventListener("change", onReduceMotion);
  }
}

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
