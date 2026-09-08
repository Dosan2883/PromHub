import heroCardNews from "../../assets/hero-cardnews.jpg";
// 랜딩과 같은 슬라이드 모듈·같은 지역 매핑을 쓴다. 두 벌이 되면 갈라진다(40절) — 73절.
import { homeRegionFilter, regionSearchTerm } from "../gallery/region-data";
import { startPhotoSlides } from "../landing/photo-slides";
import type { HomeAuthDetail, HomeBrowsePhoto, HomeFormat, WorkflowStep } from "./types";

/**
 * 히어로와 캐러셀에 쓰는 사진.
 * heroCardNews는 관광공사 사진(고창 병바위)을 소재로 PromHub에서 만든 카드뉴스라 실제 자산이다.
 * shortStreet는 아직 Unsplash 임시 이미지이며, 실제 생성된 홍보물이 쌓이면
 * 캐러셀 목록을 그 게시물 API 응답으로 교체한다.
 */
const shortStreet = "https://images.unsplash.com/photo-1533050487297-09b450131914?auto=format&fit=crop&w=900&q=80";

const WORKFLOW_STEPS: WorkflowStep[] = [
  { id: "brief", index: "01", name: "주제 입력", description: "축제명과 타깃, 톤만 선택합니다" },
  { id: "generate", index: "02", name: "생성", description: "문구·카드뉴스·숏폼이 동시에 만들어집니다" },
  { id: "review", index: "03", name: "검수", description: "담당자가 수정하고 승인합니다" },
  { id: "publish", index: "04", name: "배포", description: "여러 채널로 한 번에 내보냅니다" },
];

const FORMATS: HomeFormat[] = [
  {
    id: "text",
    tone: "violet",
    icon: "text",
    title: "한 번에 완성되는<br>문구와 해시태그",
    description: "축제명만 입력해도 채널 톤에 맞춘 게시글 문구와 해시태그가 자동으로 만들어집니다.",
  },
  {
    id: "card-news",
    tone: "pink",
    icon: "image",
    title: "채널 규격에 맞춘<br>카드뉴스 이미지",
    description: "실제 한국관광공사 사진을 기반으로 2048×2048 정사각형 카드뉴스 이미지를 즉시 생성합니다.",
  },
  {
    id: "short-form",
    tone: "mint",
    icon: "play",
    title: "완성도 높은<br>9:16 숏폼 영상",
    description: "카드뉴스와 AI 대본을 이어 15초 분량의 9:16 숏폼 영상까지 자동으로 완성합니다.",
  },
];

const BROWSE_PHOTOS: HomeBrowsePhoto[] = [
  { id: "feed", src: heroCardNews, alt: "고창 병바위와 그 아래 한옥 정자", title: "고창의 숨겨진 보물, 병바위", tag: "카드뉴스" },
  { id: "short", src: shortStreet, alt: "해 질 무렵의 거리", title: "해 지는 순간의 야시장", tag: "숏폼" },
];

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function workflow(): string {
  const steps = WORKFLOW_STEPS.map((step) => `
              <li class="home-workflow__step">
                <span class="home-workflow__index">${escapeHtml(step.index)}</span>
                <span class="home-workflow__body">
                  <span class="home-workflow__name">${escapeHtml(step.name)}</span>
                  <span class="home-workflow__description">${escapeHtml(step.description)}</span>
                </span>
              </li>`).join("");

  return `
        <div class="home-workflow home-reveal home-reveal--3">
          <p class="home-workflow__label">WORKFLOW</p>
          <ol class="home-workflow__steps">${steps}
          </ol>
        </div>`;
}

/** 형식 카드 아이콘. 도형은 흰색 자식 span으로 조합해 기존 feature-card 아이콘과 같은 방식을 쓴다. */
function formatIcon(icon: HomeFormat["icon"]): string {
  if (icon === "text") {
    return `
          <span class="home-format__icon home-format__icon--text" aria-hidden="true">
            <span class="home-format__glyph"></span>
            <span class="home-format__glyph"></span>
            <span class="home-format__glyph"></span>
          </span>`;
  }
  if (icon === "image") {
    return `
          <span class="home-format__icon home-format__icon--image" aria-hidden="true">
            <span class="home-format__glyph"></span>
          </span>`;
  }
  return `
          <span class="home-format__icon home-format__icon--play" aria-hidden="true">
            <span class="home-format__glyph"></span>
          </span>`;
}

function formatCard(format: HomeFormat, position: number): string {
  return `
        <div class="home-format home-format--${escapeHtml(format.tone)} home-reveal home-reveal--${position}">
          <p class="home-format__title">${format.title}</p>
          <p class="home-format__description">${escapeHtml(format.description)}</p>
          ${formatIcon(format.icon)}
        </div>`;
}

const STORY_DURATION_MS = 3_000;

/** 상단 세그먼트 바. react-native-story-carousel의 진행바를 그대로 본떴다 — 스토리마다 칸 하나. */
function storySegments(): string {
  return BROWSE_PHOTOS.map(() => `
          <span class="home-story__segment"><span class="home-story__fill" data-story-fill></span></span>`).join("");
}

/** 스토리 아래 캡슐형 페이지 인디케이터. 활성 점만 길쭉한 알약 모양으로 늘어난다. */
function storyDots(): string {
  return BROWSE_PHOTOS.map((_, index) => `
          <span class="home-story-dots__dot" data-story-dot="${index}"></span>`).join("");
}

/**
 * react-native-story-carousel과 같은 동작을 순수 DOM으로 구현한다:
 * 한 번에 스토리 하나만 보여 주고, 그 스토리의 진행바가 다 채워지면 다음으로 넘어간다.
 * duration이 지나면 자동 재생, 마지막 다음은 첫 스토리로 돌아간다.
 */
function startBrowseStory(root: HTMLElement): void {
  const story = root.querySelector<HTMLElement>("[data-story]");
  const image = root.querySelector<HTMLImageElement>("[data-story-image]");
  const title = root.querySelector<HTMLElement>("[data-story-title]");
  const tag = root.querySelector<HTMLElement>("[data-story-tag]");
  const fills = Array.from(root.querySelectorAll<HTMLElement>("[data-story-fill]"));
  const dots = Array.from(root.querySelectorAll<HTMLElement>("[data-story-dot]"));
  if (!story || !image || !title || !tag || fills.length !== BROWSE_PHOTOS.length || fills.length === 0) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onHome = (): boolean => document.documentElement.dataset.screen === "home";
  let timer: number | undefined;
  let current = 0;

  const setFill = (index: number, width: "0%" | "100%", animated: boolean): void => {
    const fill = fills[index];
    fill.style.transition = animated ? `width ${STORY_DURATION_MS}ms linear` : "none";
    fill.style.width = width;
  };

  const activate = (index: number): void => {
    current = index;
    const photo = BROWSE_PHOTOS[index];
    image.src = photo.src;
    image.alt = photo.alt;
    title.textContent = photo.title;
    tag.textContent = photo.tag;

    fills.forEach((_, segmentIndex) => {
      if (segmentIndex < index) setFill(segmentIndex, "100%", false);
      else setFill(segmentIndex, "0%", false);
    });
    dots.forEach((dot, dotIndex) => { dot.classList.toggle("home-story-dots__dot--active", dotIndex === index); });

    if (reduceMotion) {
      setFill(index, "100%", false);
    } else {
      // 리플로우를 강제해 "0%"가 실제로 적용된 뒤에 "100%"로 트랜지션을 건다.
      void fills[index].offsetWidth;
      setFill(index, "100%", true);
    }

    window.clearTimeout(timer);
    // 홈을 떠난 뒤에는 예약하지 않는다 — 아래 navigate 리스너와 짝이다.
    if (onHome()) timer = window.setTimeout(() => activate((index + 1) % BROWSE_PHOTOS.length), STORY_DURATION_MS);
  };

  activate(0);

  /**
   * ⚠️ 원래 이 정리가 없어 홈을 떠난 뒤에도 3초마다 영원히 돌았다 — 73절.
   * 히어로 슬라이드는 「떠나면 멈춘다」를 통과 기준으로 세웠는데(72절) 같은 화면에
   * 안 멈추는 타이머가 남아 있으면 그 기준이 어긋난다. 그래서 여기서 함께 고친다.
   *
   * ⚠️ 이 섹션 자체(스토리 캐러셀)는 시안 E(형식 탭 + 캐러셀)가 들어올 자리라 그때 갈린다.
   *    지금은 **타이머 누수만** 막는다 — E 의 범위를 앞당기지 않는다.
   *
   * navigate 는 요청일 뿐이고 main.ts 가 다른 화면으로 돌릴 수 있어 한 박자 뒤에 확인한다.
   */
  window.addEventListener("promhub:navigate", () => {
    queueMicrotask(() => {
      if (onHome()) {
        if (timer === undefined) activate(current);
      } else {
        window.clearTimeout(timer);
        timer = undefined;
      }
    });
  });
}

/**
 * 스크롤 등장. 형식 카드가 뷰포트에 들어올 때 재생한다.
 * IntersectionObserver가 없거나 관찰이 끝내 발동하지 않아도 폴백 타이머가 전부 켜 준다.
 *
 * ⚠️ 히어로는 여기서 빠졌다(73절). 새 히어로는 랜딩과 같은 방식으로 CSS animation 이
 *    직접 건다(home-hero-enter · home-rise) — `.home-hero .home-reveal` 이 0개가 됐다.
 */
function revealOnScroll(root: HTMLElement): void {
  const cards = Array.from(root.querySelectorAll<HTMLElement>(".home-formats__grid .home-reveal"));
  const show = (element: HTMLElement): void => { element.dataset.revealed = "true"; };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    cards.forEach(show);
    return;
  }

  if (!("IntersectionObserver" in window)) {
    cards.forEach(show);
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
      observer.unobserve(entry.target);
      show(entry.target as HTMLElement);
    });
  }, { rootMargin: "0px 0px -6% 0px" });

  cards.forEach((card) => observer.observe(card));
  window.setTimeout(() => {
    cards.forEach(show);
    observer.disconnect();
  }, 1_800);
}

/**
 * 계정 상태를 화면에 반영한다. 홈 전체를 다시 그리지 않고 필요한 곳만 고쳐 쓴다 —
 * 다시 그리면 등장 애니메이션이 처음부터 재생되고 스크롤 위치도 흔들린다.
 *
 * ⚠️ CTA 문구 바꾸기가 없어졌다(73절). 시안이 히어로 단추를 「홍보물 만들기」·「워크스페이스 열기」
 *    **고정 문구 둘**로 정했고, 랜딩이 생겨 로그인 안 한 사람은 홈에 착지하지 않는다.
 *    ⚠️ 주소로 홈에 닿는 길은 남아 있지만 두 단추 다 게이트에 걸려 로그인으로 간다.
 */
function syncAuthUi(root: HTMLElement, role?: string): void {
  const performance = root.querySelector<HTMLElement>("[data-performance-section]");
  if (performance) performance.hidden = role !== "creator";
}

/**
 * 히어로에 걸 관광공사 검색어. 소속 지자체를 사진첩과 **같은 매핑**으로 옮긴다.
 *
 * ⚠️ user.province 를 그대로 넘기면 한 장도 안 나온다 — 가입 목록에는 실제와 다른 이름이 있다.
 *    실측: 「전남광주통합특별시 화순군」 0장 · 「전라남도 화순군」 166장(73절).
 * ⚠️ 매핑이 없는 시/도면 undefined 를 준다 — 그러면 슬라이드가 전국에서 뽑는다.
 */
function heroRegion(user?: HomeAuthDetail["user"]): string | undefined {
  const filter = homeRegionFilter(user?.province, user?.district);
  return filter ? regionSearchTerm(filter.region, filter.district) : undefined;
}

export function mountHome(root: HTMLElement): void {
  root.innerHTML = `
    <div class="home">
      <!-- 히어로 — 랜딩과 같은 4겹 레이어를 쓰되 높이가 680px 이고 어둠막이 한 단 옅다(시안 C).
           ⚠️ 로고 락업을 넣지 않는다 — 상단 바에 이미 로고가 있어 중복이 된다. -->
      <section class="home-hero" aria-labelledby="home-title">
        <div class="home-hero__photos" aria-hidden="true"></div>
        <div class="home-hero__scrim" aria-hidden="true"></div>
        <div class="home-hero__vignette" aria-hidden="true"></div>
        <div class="home-hero__tint" aria-hidden="true"></div>
        <div class="home-hero__inner home__band">
          <h1 class="home-hero__title" id="home-title">하나의 주제로<br>모든 채널을 채우다</h1>
          <p class="home-hero__lead">한국관광공사 관광 데이터를 기반으로 축제와 관광지 홍보물을 자동으로 만듭니다. 문구부터 카드뉴스, 숏폼까지 한 번에.</p>
          <div class="home-hero__actions">
            <button class="home-hero__cta home-hero__cta--primary" type="button" data-screen="studio">홍보물 만들기</button>
            <button class="home-hero__cta home-hero__cta--secondary" type="button" data-screen="deck">워크스페이스 열기</button>
          </div>
        </div>
        <!-- 캡션과 표시기 — photo-slides 가 채우고 hidden 을 푼다. 랜딩과 같은 구조다. -->
        <div class="home-hero__foot" hidden>
          <span class="home-hero__caption"></span>
          <div class="home-hero__dots" role="presentation"></div>
        </div>
      </section>

      <section class="home-generate home__band" aria-labelledby="home-generate-title">
        <div class="home-generate__intro">
          <h2 class="home-generate__title" id="home-generate-title">홍보물 제작하기</h2>
          <p class="home-generate__lead">축제나 관광지 이름만 입력하면 채널별 규격에 맞춘 문구·카드뉴스·숏폼 초안이 한 번에 완성됩니다. 검수 후 바로 배포하세요.</p>
        </div>
        ${workflow()}
      </section>

      <section class="home-formats home__band" aria-label="한 번에 만들어지는 세 가지 형식">
        <div class="home-formats__grid">${FORMATS.map((format, index) => formatCard(format, index)).join("")}
        </div>
      </section>

      <section class="home-browse home__band" aria-labelledby="home-browse-title">
        <h2 class="home-browse__title" id="home-browse-title">홍보물 둘러보기</h2>
        <button class="home-story" type="button" data-screen="feed" data-story aria-label="피드에서 모두 보기">
          <span class="home-story__progress">${storySegments()}
          </span>
          <img class="home-story__image" data-story-image src="" alt="" />
          <span class="home-story__scrim" aria-hidden="true"></span>
          <span class="home-story__caption">
            <span class="home-story__caption-title" data-story-title></span>
            <span class="home-story__caption-tag" data-story-tag></span>
          </span>
        </button>
        <span class="home-story-dots" data-story-dots role="presentation">${storyDots()}
        </span>
        <button class="home-browse__more" type="button" data-screen="feed">피드에서 모두 보기</button>
      </section>

      <section class="home-performance home__band" data-performance-section hidden>
        <button class="feature-card feature-card--mint home-performance__card" type="button" data-screen="dashboard">
          <span class="feature-card__head">
            <span class="feature-card__index">성과 대시보드</span>
            <span class="feature-card__arrow" aria-hidden="true">→</span>
          </span>
          <span class="feature-card__title">채널별 성과를 한눈에</span>
          <span class="feature-card__description">연결한 채널의 노출·좋아요·팔로워 추이를 날짜별로 모아 봅니다.</span>
          <span class="feature-card__foot">
            <span class="feature-card__chart" aria-hidden="true">
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
            </span>
            <span class="home-performance__more">더보기 →</span>
          </span>
        </button>
      </section>

      <footer class="home-foot">
        <div class="home-foot__inner home__band">
          <div>
            <span class="home-foot__brand">
              <span class="home-foot__mark" aria-hidden="true"></span>
              <span class="home-foot__name">PromHub</span>
            </span>
            <p class="home-foot__note">한국관광공사 오픈 API 연동</p>
          </div>
          <span class="home-foot__version">v0.9 BETA</span>
        </div>
      </footer>
    </div>`;

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    // <html>의 data-screen까지 올라가지 않도록 button으로 한정한다.
    const trigger = target?.closest<HTMLElement>("button[data-screen]");
    if (!trigger) return;

    const screen = trigger.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });

  // 홈은 한 번만 그려지고 계속 떠 있으므로, 로그인·로그아웃이 일어나면 여기서 고쳐 준다.
  // auth feature를 직접 import하지 않는다 — 판정에 필요한 값은 이 이벤트가 이미 싣고 온다.
  // 세션 복원(initAuthState)도 같은 이벤트를 쏘므로 첫 진입도 이 경로로 맞춰진다.
  // ⚠️ 히어로 사진은 소속 지자체로 거는데, 마운트 때는 아직 계정을 모른다 —
  //    이 파일은 auth-state 를 직접 import 하지 않고 이벤트로만 받는다(위 주석).
  //    그래서 계정이 처음 들어온 뒤에 한 번만 시작한다. 로그아웃했다 다시 로그인해도
  //    다시 걸지 않는다 — 사진층을 두 벌 만들게 된다.
  let slidesStarted = false;
  window.addEventListener("promhub:auth-changed", (event) => {
    const { user } = (event as CustomEvent<HomeAuthDetail>).detail ?? {};
    syncAuthUi(root, user?.role);
    if (slidesStarted || !user) return;
    slidesStarted = true;
    startPhotoSlides(root, { prefix: "home-hero", screen: "home", region: heroRegion(user) });
  });

  revealOnScroll(root);
  startBrowseStory(root);
}
