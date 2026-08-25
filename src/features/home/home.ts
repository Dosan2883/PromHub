import heroCardNews from "../../assets/hero-cardnews.jpg";
import type { HomeAuthDetail, HomeCard, HomeCardFoot, HomeCardIcon, HomeMockup, HomePhotoId, HomePhotoMockup, WorkflowStep } from "./types";

/**
 * 목업 사진.
 * feed는 사진첩의 관광공사 사진(고창 병바위)을 소재로 PromHub에서 만든 카드뉴스다.
 * import로 걸어야 빌드 때 해시 파일명으로 번들되어 배포 후에도 살아 있다.
 * short는 아직 Unsplash 임시 이미지이며, 숏폼 결과물이 나오면 같은 방식으로 교체한다.
 */
const MOCKUP_IMAGES: Record<HomePhotoId, string> = {
  feed: heroCardNews,
  short: "https://images.unsplash.com/photo-1533050487297-09b450131914?auto=format&fit=crop&w=900&q=80",
};

/**
 * 목업에 들어가는 더미 문구. "GANGNEUNG · 1/6" 같은 값은 실제 데이터가 아니라 시안용 라벨이며,
 * 관광 데이터 연동 시 이 배열을 API 응답으로 교체한다.
 */
const MOCKUPS: HomeMockup[] = [
  {
    kind: "photo",
    id: "feed",
    imageUrl: MOCKUP_IMAGES.feed,
    imageAlt: "고창 병바위와 그 아래 한옥 정자",
    label: "GOCHANG · 1/3",
    spec: "1080×1080",
    headline: ["고창의 숨겨진", "보물, 병바위"],
    sub: "바위 아래 정자에서 쉬어 가는 여름 산책길",
    captionName: "인스타그램 피드",
    ratio: "1:1",
    source: "한국관광공사 실사진 기반",
  },
  {
    kind: "photo",
    id: "short",
    imageUrl: MOCKUP_IMAGES.short,
    imageAlt: "해 질 무렵의 거리",
    label: "0:00 / 0:22 · 1080×1920",
    headline: ["해 지는 순간에만", "열리는 야시장"],
    captionName: "숏폼",
    ratio: "9:16",
    progress: 3,
  },
  {
    kind: "text",
    id: "text",
    label: "GENERATED TEXT",
    badge: "KO",
    body: "해가 지면 바다가 켜집니다. 파도 소리 옆에서 열리는 여름 야시장, 8월의 저녁을 이곳에서 보내보세요.",
    tags: [
      { label: "#여름밤바다", tone: "violet" },
      { label: "#야시장", tone: "pink" },
      { label: "#로컬푸드", tone: "mint" },
      { label: "#8월여행", tone: "amber" },
    ],
    captionName: "문구 · 해시태그",
    ratio: "TXT",
  },
];

const WORKFLOW_STEPS: WorkflowStep[] = [
  { id: "brief", index: "01", name: "주제 입력", description: "축제명과 타깃, 톤만 선택합니다" },
  { id: "generate", index: "02", name: "생성", description: "문구·카드뉴스·숏폼이 동시에 만들어집니다" },
  { id: "review", index: "03", name: "검수", description: "담당자가 수정하고 승인합니다" },
  { id: "publish", index: "04", name: "배포", description: "여러 채널로 한 번에 내보냅니다" },
];

const HOME_CARDS: HomeCard[] = [
  {
    id: "studio",
    index: "01 · 주력",
    title: "홍보물 만들기",
    description: "주제만 입력하면 문구·카드뉴스·숏폼을 자동 생성합니다.",
    icon: "plus",
    tone: "violet",
    status: "ready",
    primary: true,
    screen: "studio",
    foot: { kind: "tags", tags: ["문구", "카드뉴스", "숏폼"] },
  },
  {
    id: "feed",
    index: "02",
    title: "홍보물 피드",
    description: "저장된 홍보물 모아보기.",
    icon: "grid",
    tone: "pink",
    status: "ready",
    primary: false,
    screen: "feed",
    foot: { kind: "swatches" },
  },
  {
    id: "dashboard",
    index: "03",
    title: "성과 대시보드",
    description: "채널별 노출과 반응 추이.",
    icon: "bars",
    tone: "mint",
    status: "ready",
    primary: false,
    screen: "dashboard",
    foot: { kind: "chart" },
  },
  {
    id: "tourism-data",
    index: "04",
    title: "관광 데이터",
    description: "관광공사 실사진과 오디오 해설.",
    icon: "ring",
    tone: "amber",
    status: "ready",
    primary: false,
    screen: "gallery",
    foot: { kind: "label", text: "KTO OPEN API" },
  },
];

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function headline(lines: string[]): string {
  return lines.map(escapeHtml).join("<br>");
}

function mockupImage(mockup: HomePhotoMockup): string {
  return `<img class="home-mock__image" src="${escapeHtml(mockup.imageUrl)}" alt="${escapeHtml(mockup.imageAlt)}" loading="lazy" />`;
}

function mockupCaption(mockup: HomeMockup): string {
  const source = mockup.kind === "photo" ? mockup.source : undefined;
  const meta = source
    ? `
            <span class="home-mock__meta">
              <span class="home-mock__source">${escapeHtml(source)}</span>
              <span class="home-mock__ratio">${escapeHtml(mockup.ratio)}</span>
            </span>`
    : `<span class="home-mock__ratio">${escapeHtml(mockup.ratio)}</span>`;

  return `
          <figcaption class="home-mock__caption">
            <span class="home-mock__name">${escapeHtml(mockup.captionName)}</span>${meta}
          </figcaption>`;
}

function mockup(item: HomeMockup, position: number): string {
  const reveal = `home-reveal home-reveal--${position}`;

  if (item.kind === "photo" && item.id === "short") {
    const bars = Array.from({ length: item.progress ?? 3 }, (_, index) =>
      `<span class="home-mock__bar ${index === 0 ? "home-mock__bar--on" : ""}"></span>`).join("");
    return `
        <figure class="home-mock home-mock--short ${reveal}">
          <div class="home-mock__frame">
            ${mockupImage(item)}
            <span class="home-mock__progress" aria-hidden="true">${bars}</span>
            <div class="home-mock__body">
              <span class="home-mock__time">${escapeHtml(item.label)}</span>
              <p class="home-mock__headline">${headline(item.headline)}</p>
            </div>
          </div>${mockupCaption(item)}
        </figure>`;
  }

  if (item.kind === "text") {
    const chips = item.tags
      .map((tag) => `<span class="home-mock__tag" data-tone="${escapeHtml(tag.tone)}">${escapeHtml(tag.label)}</span>`)
      .join("");
    return `
        <figure class="home-mock home-mock--text ${reveal}">
          <div class="home-mock__card">
            <div class="home-mock__top">
              <span class="home-mock__label home-mock__label--accent">${escapeHtml(item.label)} · ${item.body.length}자</span>
              <span class="home-mock__badge">${escapeHtml(item.badge)}</span>
            </div>
            <p class="home-mock__text">${escapeHtml(item.body)}</p>
            <div class="home-mock__tags">${chips}</div>
          </div>${mockupCaption(item)}
        </figure>`;
  }

  return `
        <figure class="home-mock home-mock--feed ${reveal}">
          <div class="home-mock__frame">
            ${mockupImage(item)}
            <div class="home-mock__top">
              <span class="home-mock__label">${escapeHtml(item.label)}</span>
              ${item.spec ? `<span class="home-mock__spec">${escapeHtml(item.spec)}</span>` : ""}
            </div>
            <div class="home-mock__body">
              <p class="home-mock__headline">${headline(item.headline)}</p>
              ${item.sub ? `<p class="home-mock__sub">${escapeHtml(item.sub)}</p>` : ""}
            </div>
          </div>${mockupCaption(item)}
        </figure>`;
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
        <div class="home-workflow home-reveal home-reveal--4">
          <p class="home-workflow__label">WORKFLOW</p>
          <ol class="home-workflow__steps">${steps}
          </ol>
        </div>`;
}

/** 원형 아이콘. 도형 개수만 다르고 모양은 CSS가 만든다. */
const ICON_GLYPHS: Record<HomeCardIcon, number> = { plus: 2, grid: 4, bars: 3, ring: 1 };

function cardIcon(icon: HomeCardIcon): string {
  const glyphs = Array.from({ length: ICON_GLYPHS[icon] }, () => '<span class="feature-card__glyph"></span>').join("");
  return `<span class="feature-card__icon feature-card__icon--${escapeHtml(icon)}" aria-hidden="true">${glyphs}</span>`;
}

function cardFoot(foot: HomeCardFoot): string {
  if (foot.kind === "tags") {
    return `<span class="feature-card__tags">${foot.tags
      .map((tag) => `<span class="feature-card__tag">${escapeHtml(tag)}</span>`)
      .join("")}</span>`;
  }
  if (foot.kind === "swatches") {
    return `
            <span class="feature-card__swatches" aria-hidden="true">${MOCKUPS
              .filter((item) => item.kind === "photo")
              .map((item) => `
              <span class="feature-card__swatch"><img src="${escapeHtml(item.imageUrl)}" alt="" loading="lazy" /></span>`)
              .join("")}
            </span>`;
  }
  if (foot.kind === "chart") {
    return `
            <span class="feature-card__chart" aria-hidden="true">
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
            </span>`;
  }
  return `<span class="feature-card__label">${escapeHtml(foot.text)}</span>`;
}

/**
 * 히어로 주 버튼 문구. 누르면 로그인 화면으로 간다는 사실을 이름이 미리 말한다.
 * "만들기"라고 해 놓고 로그인이 나오면 어긋나 보이고, 네비게이션에 없는
 * 메뉴가 홈에만 있는 것도 모순처럼 읽힌다.
 */
const CTA_LABEL = {
  creator: "홍보물 만들기",
  guest: "로그인하고 시작하기",
} as const;

/**
 * 계정 상태를 화면에 반영한다. 홈 전체를 다시 그리지 않고 두 곳만 고쳐 쓴다 —
 * 다시 그리면 등장 애니메이션이 처음부터 재생되고 스크롤 위치도 흔들린다.
 */
function syncAuthUi(root: HTMLElement, role?: string): void {
  const isCreator = role === "creator";
  const cta = root.querySelector<HTMLElement>(".home-hero__cta");
  if (cta) cta.textContent = isCreator ? CTA_LABEL.creator : CTA_LABEL.guest;

  const badge = root.querySelector<HTMLElement>("[data-auth-badge]");
  if (badge) badge.hidden = isCreator;

  const dashboardCard = root.querySelector<HTMLElement>('[data-card-id="dashboard"]');
  if (dashboardCard) dashboardCard.hidden = role !== "creator";

  const featureCount = root.querySelector<HTMLElement>(".home-features__count");
  if (featureCount) featureCount.textContent = role === "creator" ? "04 ITEMS · ALL READY" : "03 ITEMS · ALL READY";
}

function featureCard(card: HomeCard, position: number): string {
  const isReady = card.status === "ready";
  const modifiers = [
    `feature-card--${card.tone}`,
    card.primary ? "feature-card--primary" : "",
    isReady ? "" : "feature-card--preparing",
  ].filter(Boolean).join(" ");

  return `
        <button
          class="feature-card ${modifiers} home-reveal home-reveal--${position}"
          type="button"
          data-card-id="${escapeHtml(card.id)}"
          data-status="${escapeHtml(card.status)}"
          ${isReady && card.screen ? `data-screen="${escapeHtml(card.screen)}"` : ""}
          ${isReady ? "" : 'aria-disabled="true"'}>
          <span class="feature-card__head">
            ${cardIcon(card.icon)}
            ${card.screen === "studio"
              ? '<span class="feature-card__badge" data-auth-badge hidden>로그인 필요</span>'
              : ""}
            ${isReady
              ? '<span class="feature-card__arrow" aria-hidden="true">→</span>'
              : '<span class="feature-card__badge">준비 중</span>'}
          </span>
          <span class="feature-card__id">
            <span class="feature-card__index">${escapeHtml(card.index)}</span>
            <span class="feature-card__title">${escapeHtml(card.title)}</span>
          </span>
          <span class="feature-card__description">${escapeHtml(card.description)}</span>
          <span class="feature-card__foot">${cardFoot(card.foot)}</span>
        </button>`;
}

/**
 * 스크롤 등장. 히어로는 즉시, 기능 카드는 뷰포트에 들어올 때 재생한다.
 * IntersectionObserver가 없거나 관찰이 끝내 발동하지 않아도 폴백 타이머가 전부 켜 준다.
 */
function revealOnScroll(root: HTMLElement): void {
  const hero = Array.from(root.querySelectorAll<HTMLElement>(".home-hero .home-reveal"));
  const cards = Array.from(root.querySelectorAll<HTMLElement>(".home-features__grid .home-reveal"));
  const show = (element: HTMLElement): void => { element.dataset.revealed = "true"; };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    [...hero, ...cards].forEach(show);
    return;
  }

  hero.forEach(show);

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

export function mountHome(root: HTMLElement): void {
  root.innerHTML = `
    <div class="home">
      <section class="home-hero home__band" aria-labelledby="home-title">
        <div class="home-hero__text">
          <p class="home-hero__eyebrow home-reveal home-reveal--0">TOURISM PROMOTION SUITE</p>
          <h1 class="home-hero__title home-reveal home-reveal--1" id="home-title">홍보물 1건으로<br>여러 채널을 한 번에</h1>
          <p class="home-hero__lead home-reveal home-reveal--2">축제나 관광지 주제만 입력하면 채널별 규격에 맞춘 문구와 카드뉴스, 숏폼 초안이 함께 만들어집니다. 검수하고 바로 배포하세요.</p>
          <div class="home-hero__actions home-reveal home-reveal--3">
            <button class="home-hero__cta" type="button" data-screen="studio">${escapeHtml(CTA_LABEL.guest)}</button>
            <button class="home-hero__link" type="button" data-screen="feed">저장된 홍보물 보기</button>
          </div>
          ${workflow()}
        </div>

        <div class="home-gallery">
          <div class="home-gallery__rail" aria-hidden="true">
            <span class="home-gallery__dot"></span>
            <span class="home-gallery__axis">1 SOURCE → 3 FORMATS</span>
          </div>
          <div class="home-gallery__grid">${MOCKUPS.map((item, index) => mockup(item, index + 5)).join("")}
          </div>
        </div>
      </section>

      <section class="home-features home__band" aria-labelledby="home-features-title">
        <div class="home-features__head">
          <h2 class="home-features__title" id="home-features-title">기능</h2>
          <p class="home-features__count">04 ITEMS · ALL READY</p>
        </div>
        <div class="home-features__grid">${HOME_CARDS.map(featureCard).join("")}
        </div>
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
    const trigger = target?.closest<HTMLElement>("button[data-screen], button[data-card-id]");
    if (!trigger) return;

    const screen = trigger.dataset.screen;
    if (screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
      return;
    }

    const card = HOME_CARDS.find((item) => item.id === trigger.dataset.cardId);
    const label = card?.title ?? trigger.textContent?.trim() ?? "이 기능";
    const message = `${label} 기능은 준비 중입니다. 준비가 끝나는 대로 이 화면에서 바로 이용할 수 있습니다.`;
    window.dispatchEvent(new CustomEvent("promhub:notice", { detail: { message } }));
  });

  // 홈은 한 번만 그려지고 계속 떠 있으므로, 로그인·로그아웃이 일어나면 여기서 고쳐 준다.
  // auth feature를 직접 import하지 않는다 — 판정에 필요한 값은 이 이벤트가 이미 싣고 온다.
  // 세션 복원(initAuthState)도 같은 이벤트를 쏘므로 첫 진입도 이 경로로 맞춰진다.
  window.addEventListener("promhub:auth-changed", (event) => {
    const { user } = (event as CustomEvent<HomeAuthDetail>).detail ?? {};
    syncAuthUi(root, user?.role);
  });

  revealOnScroll(root);
}
