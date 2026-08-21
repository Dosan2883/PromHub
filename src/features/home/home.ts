import heroCardNews from "../../assets/hero-cardnews.jpg";
import { fetchRecentPosts } from "./home-api";
import type { HomeCard, HomeCardFoot, HomeCardIcon, HomeDashboardSummary, HomeMockup, HomePhotoId, HomePhotoMockup, HomePost, WorkflowStep } from "./types";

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
    status: "preparing",
    primary: false,
    screen: "dashboard",
    authGated: true,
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
            ${isReady
              ? '<span class="feature-card__arrow" aria-hidden="true">→</span>'
              : `<span class="feature-card__badge">${card.authGated ? "로그인 필요" : "준비 중"}</span>`}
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

const numberFormatter = new Intl.NumberFormat("ko-KR");
const dateFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : dateFormatter.format(date);
}

/** post-feed와 별개 feature라 안전 검증 로직을 이곳에도 다시 둔다. */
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

function leaderboardBody(summary: HomeDashboardSummary | undefined): string {
  if (!summary) {
    return '<p class="home-leaderboard__loading" role="status">성과 데이터를 불러오는 중…</p>';
  }
  const max = Math.max(...summary.trend.map((point) => point.views), 1);
  return `
      <div class="home-leaderboard__stats">
        <span class="home-leaderboard__stat"><strong>${numberFormatter.format(summary.totalViews)}</strong><small>누적 노출</small></span>
        <span class="home-leaderboard__stat"><strong>${summary.averageEngagementRate}%</strong><small>평균 참여율</small></span>
      </div>
      <div class="home-leaderboard__trend" role="img" aria-label="최근 ${summary.trend.length}일 노출 추이">${summary.trend.map((point) => `
        <span class="home-leaderboard__bar" style="height: ${Math.round((point.views / max) * 100)}%"></span>`).join("")}
      </div>`;
}

function myPostsBody(posts: HomePost[]): string {
  if (posts.length === 0) {
    return '<p class="home-my-posts__empty">아직 만든 홍보물이 없습니다. 홍보물을 만들면 여기에 모입니다.</p>';
  }
  return posts.map((post) => {
    const imageUrl = safeMediaUrl(post.cardNewsImageUrl);
    return `
      <article class="home-my-posts__item">
        ${imageUrl
          ? `<img class="home-my-posts__thumb" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
          : '<span class="home-my-posts__thumb home-my-posts__thumb--empty" aria-hidden="true"></span>'}
        <span class="home-my-posts__body">
          <span class="home-my-posts__title">${escapeHtml(post.title)}</span>
          <span class="home-my-posts__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</span>
        </span>
      </article>`;
  }).join("");
}

function myPostsError(): string {
  return '<p class="home-my-posts__empty">홍보물을 불러오지 못했습니다.</p>';
}

export function mountHome(root: HTMLElement): void {
  root.innerHTML = `
    <div class="home">
      <section class="home-hero home__band" aria-labelledby="home-title">
        <div class="home-hero__text">
          <p class="home-hero__greeting" hidden></p>
          <p class="home-hero__eyebrow home-reveal home-reveal--0">TOURISM PROMOTION SUITE</p>
          <h1 class="home-hero__title home-reveal home-reveal--1" id="home-title">홍보물 1건으로<br>여러 채널을 한 번에</h1>
          <p class="home-hero__lead home-reveal home-reveal--2">축제나 관광지 주제만 입력하면 채널별 규격에 맞춘 문구와 카드뉴스, 숏폼 초안이 함께 만들어집니다. 검수하고 바로 배포하세요.</p>
          <div class="home-hero__actions home-reveal home-reveal--3">
            <button class="home-hero__cta" type="button" data-screen="studio">홍보물 만들기</button>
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

      <section class="home-panels home__band" hidden>
        <article class="home-leaderboard">
          <div class="home-leaderboard__head">
            <h2 class="home-leaderboard__title">성과 리더보드</h2>
            <button class="home-leaderboard__more" type="button" data-screen="dashboard">더보기 →</button>
          </div>
          <div class="home-leaderboard__body">${leaderboardBody(undefined)}</div>
        </article>

        <article class="home-my-posts">
          <div class="home-my-posts__head">
            <h2 class="home-my-posts__title">내 홍보글</h2>
            <button class="home-my-posts__more" type="button" data-screen="feed">전체 보기 →</button>
          </div>
          <div class="home-my-posts__list"><p class="home-my-posts__loading" role="status">불러오는 중…</p></div>
        </article>
      </section>

      <section class="home-features home__band" aria-labelledby="home-features-title">
        <div class="home-features__head">
          <h2 class="home-features__title" id="home-features-title">기능</h2>
          <p class="home-features__count">04 ITEMS · 02 COMING</p>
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
    const message = card?.authGated
      ? "로그인 후 이용할 수 있는 기능입니다. 우측 상단의 Login 버튼을 눌러 주세요."
      : `${label} 기능은 준비 중입니다. 준비가 끝나는 대로 이 화면에서 바로 이용할 수 있습니다.`;
    window.dispatchEvent(new CustomEvent("promhub:notice", { detail: { message } }));
  });

  const greeting = root.querySelector<HTMLElement>(".home-hero__greeting");
  const featuresGrid = root.querySelector<HTMLElement>(".home-features__grid");
  const panels = root.querySelector<HTMLElement>(".home-panels");
  const leaderboardBodyEl = root.querySelector<HTMLElement>(".home-leaderboard__body");
  const myPostsListEl = root.querySelector<HTMLElement>(".home-my-posts__list");

  /** authGated 카드(대시보드)만 로그인 여부에 따라 status를 다시 계산해 그려 넣는다. */
  const renderFeatureCards = (loggedIn: boolean): void => {
    if (!featuresGrid) return;
    const cards = HOME_CARDS.map((card) => (
      card.authGated ? { ...card, status: loggedIn ? "ready" as const : "preparing" as const } : card
    ));
    featuresGrid.innerHTML = cards.map(featureCard).join("");
    // 재렌더 시점에는 이미 첫 스크롤 등장 연출이 끝난 뒤라, 새 카드도 곧장 보이는 상태로 둔다.
    featuresGrid.querySelectorAll<HTMLElement>(".home-reveal").forEach((element) => { element.dataset.revealed = "true"; });
  };

  let isLoggedIn = false;
  let latestSummary: HomeDashboardSummary | undefined;
  /** 로그인/로그아웃을 빠르게 오가도 늦게 도착한 응답이 최신 상태를 덮어쓰지 않도록 요청마다 번호를 매긴다. */
  let postsRequestId = 0;

  const loadMyPosts = async (): Promise<void> => {
    if (!myPostsListEl) return;
    const requestId = ++postsRequestId;
    myPostsListEl.innerHTML = '<p class="home-my-posts__loading" role="status">불러오는 중…</p>';
    try {
      const posts = await fetchRecentPosts();
      if (requestId !== postsRequestId) return;
      myPostsListEl.innerHTML = myPostsBody(posts);
    } catch {
      if (requestId !== postsRequestId) return;
      myPostsListEl.innerHTML = myPostsError();
    }
  };

  window.addEventListener("promhub:auth-changed", (event) => {
    const detail = (event as CustomEvent<{ loggedIn?: boolean; name?: string }>).detail;
    isLoggedIn = Boolean(detail?.loggedIn);

    if (greeting) {
      if (isLoggedIn && detail?.name) {
        greeting.textContent = `${detail.name}님, 안녕하세요`;
        greeting.hidden = false;
      } else {
        greeting.textContent = "";
        greeting.hidden = true;
      }
    }

    renderFeatureCards(isLoggedIn);

    if (panels) panels.hidden = !isLoggedIn;
    if (isLoggedIn) {
      if (leaderboardBodyEl) leaderboardBodyEl.innerHTML = leaderboardBody(latestSummary);
      void loadMyPosts();
    }
  });

  window.addEventListener("promhub:dashboard-stats", (event) => {
    const detail = (event as CustomEvent<HomeDashboardSummary>).detail;
    if (!detail) return;
    latestSummary = detail;
    if (isLoggedIn && leaderboardBodyEl) leaderboardBodyEl.innerHTML = leaderboardBody(latestSummary);
  });

  window.addEventListener("promhub:post-saved", () => {
    if (isLoggedIn) void loadMyPosts();
  });

  revealOnScroll(root);
}
