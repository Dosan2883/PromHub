import { POSTS_PER_PAGE, fetchPosts } from "./post-api";
import { setBookmark } from "./bookmark-api";
import { getCurrentUser, setCurrentUser } from "../auth/auth-state";
import type { Post, PostPage } from "./types";

/** 카드 표시 상태. 강조 표시는 아직 쓰이지 않고 자리만 잡아 둔다. */
type PostCardState = { highlighted?: boolean; compact?: boolean };

/** 앱 하단 탭바의 글/숏폼/사진첩이 같은 피드를 서로 다른 기준으로 걸러서 보여준다. */
type FeedMode = "all" | "video" | "image";

type FeedOptions = { mode?: FeedMode };

const FEED_COPY: Record<FeedMode, { title: string; empty: string; hint: string; note: (count: number) => string }> = {
  all: {
    title: "홍보물 피드",
    empty: "아직 저장된 홍보물이 없습니다",
    hint: "주제를 입력하면 문구·카드뉴스·숏폼이 만들어집니다. 저장한 홍보물이 여기에 쌓입니다.",
    note: (count) => (count === 0 ? "저장된 홍보물 없음" : `저장된 홍보물 ${count.toLocaleString("ko-KR")}개`),
  },
  video: {
    title: "숏폼 모아보기",
    empty: "아직 저장된 숏폼 영상이 없습니다",
    hint: "홍보물 만들기에서 숏폼 영상을 만들어 저장하면 여기 모아서 볼 수 있습니다.",
    note: (count) => (count === 0 ? "저장된 숏폼 영상 없음" : `저장된 숏폼 영상 ${count.toLocaleString("ko-KR")}개`),
  },
  image: {
    title: "사진첩",
    empty: "아직 저장된 카드뉴스 이미지가 없습니다",
    hint: "홍보물 만들기에서 카드뉴스 이미지를 만들어 저장하면 여기 모아서 볼 수 있습니다.",
    note: (count) => (count === 0 ? "저장된 사진 없음" : `저장된 사진 ${count.toLocaleString("ko-KR")}개`),
  },
};

/** 검색 범위. 「제주」가 지역인지 글에 나온 말인지에 따라 찾고 싶은 것이 달라진다. */
const SEARCH_FIELDS: Array<[string, string]> = [
  ["all", "전체"],
  ["content", "글 내용"],
  ["municipality", "제작 지자체"],
  ["creator", "제작자"],
];

/** 한 페이지에 몇 개를 볼지. 서버 상한(100) 안에서 고른다. */
const PAGE_SIZES = [10, 20, 30, 40, 50];

const SEARCH_PLACEHOLDERS: Record<string, string> = {
  // 고르는 칸에 적힌 말과 맞춘다. 「지역」은 촬영지인지 소속인지 갈려서 쓰지 않기로 한 말이다.
  all: "지자체·제작자·글 내용으로 찾기",
  content: "제목·본문·해시태그로 찾기",
  municipality: "시·도 또는 시·군·구로 찾기",
  creator: "제작자 이름으로 찾기",
};

function matchesMode(post: Post, mode: FeedMode): boolean {
  if (mode === "video") return Boolean(post.media?.shortFormVideoUrl);
  if (mode === "image") return Boolean(post.media?.cardNewsImageUrl);
  return true;
}

const dateFormatter = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : dateFormatter.format(date);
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

function municipalityLabel(post: Post): string | undefined {
  return post.province && post.district ? `${post.province} ${post.district}` : undefined;
}

/** 누가(로그인 이름) · 어느 지자체 소속인지를 한 배지에 라벨과 함께 보여준다. */
function creatorLabel(post: Post): string | undefined {
  const region = municipalityLabel(post);
  if (post.creatorName && region) return `제작자: ${post.creatorName} · 소속: ${region}`;
  if (post.creatorName) return `제작자: ${post.creatorName}`;
  return region ? `소속: ${region}` : undefined;
}

/**
 * 문구 생성 제공자의 표시명. 옆의 이미지 배지가 "Pollinations.ai"처럼 정돈된 표기를 쓰므로
 * 여기도 대문자 약칭 대신 공식 표기를 쓴다.
 * 스튜디오의 제공자 선택(content-studio.ts의 PROVIDER_LABELS)과 같은 값이어야 한다.
 * 기능 간 직접 import를 하지 않는 규칙이라 각자 두되 값만 맞춘다.
 */
const COPY_PROVIDER_LABELS: Record<string, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

/** 지금 로그인한 사람이 이 홍보물을 관심에 담아 뒀는지. */
function isBookmarked(postId: string): boolean {
  return (getCurrentUser()?.bookmarks ?? []).includes(postId);
}

function bookmarkLabel(on: boolean): string {
  return on ? "관심" : "관심 추가";
}

/** 관심 버튼 한 벌. 모달과 카드가 같은 마크업을 쓴다 — 한쪽만 고쳐지는 일을 막는다. */
function bookmarkButton(postId: string, extraClass = ""): string {
  const on = isBookmarked(postId);
  return `<button class="post-bookmark${extraClass ? ` ${extraClass}` : ""}" type="button" data-bookmark="${escapeHtml(postId)}" data-on="${on}" aria-pressed="${on}">`
    + `<span class="post-bookmark__mark" aria-hidden="true">${on ? "★" : "☆"}</span>${escapeHtml(bookmarkLabel(on))}</button>`;
}

/** 눌린 버튼 하나를 지금 상태에 맞춰 다시 칠한다. */
function paintBookmarkButton(button: HTMLElement, on: boolean): void {
  button.dataset.on = String(on);
  button.setAttribute("aria-pressed", String(on));
  button.innerHTML = `<span class="post-bookmark__mark" aria-hidden="true">${on ? "★" : "☆"}</span>${escapeHtml(bookmarkLabel(on))}`;
}

/**
 * 관심을 뒤집고 로그인 정보를 갱신한다. 실패해도 조용히 둔다 —
 * 부가 기능이라 화면을 막을 일이 아니고, 다시 누르면 재시도된다.
 */
async function toggleBookmark(button: HTMLElement, postId: string): Promise<void> {
  const next = button.dataset.on !== "true";
  button.setAttribute("disabled", "");
  try {
    const bookmarks = await setBookmark(postId, next);
    const user = getCurrentUser();
    if (user) setCurrentUser({ ...user, bookmarks });
    paintBookmarkButton(button, next);
    // 관심목록을 열어 둔 화면이 옛 목록을 들고 있으므로 다시 받게 한다.
    window.dispatchEvent(new CustomEvent("promhub:bookmark-changed"));
  } catch (error) {
    // 조용히 넘기면 눌러도 반응이 없는 것처럼 보인다. 안 된 이유를 알려 준다.
    window.dispatchEvent(new CustomEvent("promhub:notice", {
      detail: { message: error instanceof Error && error.message ? error.message : "관심을 바꾸지 못했습니다." },
    }));
  } finally {
    button.removeAttribute("disabled");
  }
}

function provenanceBadges(post: Post): string {
  const source = post.media?.imageSource;
  const imageLabel = source?.kind === "tourism-api"
    // provider 값이 "한국관광공사 관광사진 API"로 끝나 접두어에 API를 또 붙이면 겹친다.
    ? `원본 사진 · ${source.provider}${source.location ? ` · ${source.location}` : ""}`
    : source?.kind === "ai-generated"
      ? `AI 생성 이미지 · ${source.provider}`
      : "";
  // 모르는 제공자면 이름을 붙이지 않는다. 특정 이름을 기본값으로 두면
  // 지금 고치는 것과 같은 종류의 거짓 표기가 다시 생긴다. "AI 문구"만으로도 사실이다.
  const copyProvider = post.generation ? COPY_PROVIDER_LABELS[post.generation.provider] : undefined;
  const copyLabel = copyProvider ? `AI 문구 · ${copyProvider}` : "AI 문구";

  if (!imageLabel && !post.generation) return "";
  return `
      <div class="post-provenance" aria-label="홍보물 제작 출처">
        ${imageLabel ? `<span class="post-provenance__badge" data-kind="${source?.kind ?? ""}">${escapeHtml(imageLabel)}</span>` : ""}
        ${post.generation ? `<span class="post-provenance__badge" data-kind="ai-copy">${escapeHtml(copyLabel)}</span>` : ""}
      </div>`;
}

/**
 * 카드 렌더. state는 나중에 "방금 저장한 홍보물" 강조 같은 표시를 붙이기 위한 자리이며,
 * 지금은 호출부에서 아무것도 넘기지 않는다.
 */
function postCard(post: Post, state: PostCardState = {}): string {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  if (state.compact) {
    return `
    <article class="post-card post-card--compact">
      ${imageUrl ? `<img class="post-card__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" loading="lazy" data-post-id="${escapeHtml(post.id)}" />` : ""}
      <h2 class="post-card__title" data-post-id="${escapeHtml(post.id)}">${escapeHtml(post.title)}</h2>
    </article>`;
  }
  return `
    <article class="post-card"${state.highlighted ? ' data-highlight="true"' : ""}>
      ${imageUrl ? `<img class="post-card__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" loading="lazy" data-post-id="${escapeHtml(post.id)}" />` : ""}
      ${provenanceBadges(post)}
      ${creatorLabel(post) ? `<span class="post-card__region">${escapeHtml(creatorLabel(post)!)}</span>` : ""}
      <h2 class="post-card__title" data-post-id="${escapeHtml(post.id)}">${escapeHtml(post.title)}</h2>
      <p class="post-card__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
      <p class="post-card__content">${escapeHtml(post.content)}</p>
      <div class="post-card__actions">
        <button class="post-card__open" type="button" data-post-id="${escapeHtml(post.id)}">자세히 보기</button>
        ${getCurrentUser() ? bookmarkButton(post.id, "post-bookmark--sm") : ""}
      </div>
    </article>`;
}

function emptyState(mode: FeedMode): string {
  const copy = FEED_COPY[mode];
  return `
      <div class="feed-empty">
        <div class="feed-empty__slots" aria-hidden="true">
          <span class="feed-empty__slot feed-empty__slot--square">1 : 1</span>
          <span class="feed-empty__slot feed-empty__slot--vertical">9 : 16</span>
          <span class="feed-empty__slot feed-empty__slot--text">TXT</span>
        </div>
        <p class="feed-empty__title">${escapeHtml(copy.empty)}</p>
        <p class="feed-empty__hint">${escapeHtml(copy.hint)}</p>
        <button class="feed-empty__cta" type="button" data-screen="studio">홍보물 만들기</button>
      </div>`;
}

/**
 * 검색 상자는 한 번만 그리고 그대로 둔다.
 * 목록을 다시 그릴 때 함께 새로 만들면 타이핑 중에 입력칸이 사라져 글자가 먹히지 않는다.
 * 그래서 결과만 갈아 끼우고 이 상자는 건드리지 않는다.
 */
function renderShell(root: HTMLElement, mode: FeedMode, field: string, keyword: string, from: string, to: string, pageSize: number): void {
  root.innerHTML = `
    <section class="post-feed" aria-labelledby="page-title">
      <header class="feed-head">
        <div class="feed-head__id">
          <h1 class="feed-head__title" id="page-title">${escapeHtml(FEED_COPY[mode].title)}</h1>
          <!-- 검색 결과를 소리로 알리는 자리. 목록에 붙이면 카드 30장을 통째로 읽어 못 쓴다.
               이 문구는 다시 만들지 않고 글자만 바꾸므로 낭독기가 변화를 알아챈다. -->
          <p class="feed-head__note" role="status"></p>
        </div>
        <button class="refresh-button" type="button">새로고침</button>
      </header>
      <form class="feed-search" role="search">
        <select class="feed-search__field" aria-label="검색 범위">${SEARCH_FIELDS
    .map(([value, label]) => `<option value="${value}"${value === field ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("")}
        </select>
        <input
          class="feed-search__input"
          type="search"
          name="keyword"
          value="${escapeHtml(keyword)}"
          placeholder="${escapeHtml(SEARCH_PLACEHOLDERS[field] ?? SEARCH_PLACEHOLDERS.all)}"
          aria-label="홍보물 검색" />
        <button class="feed-search__wipe" type="button" data-keyword-clear aria-label="검색어 지우기" hidden>×</button>
        <span class="feed-search__dates">
          <!-- 「부터·까지」는 날짜 뒤에 온다. 한국어에서는 「8월 1일부터」처럼 뒤에 붙는 말이라
               앞에 두면 영어 어순이 되어 읽기가 걸린다. -->
          <label class="feed-search__date">
            <input class="feed-search__from" type="date" value="${escapeHtml(from)}"${to ? ` max="${escapeHtml(to)}"` : ""} aria-label="시작 날짜" />
            <span>부터</span>
          </label>
          <label class="feed-search__date">
            <input class="feed-search__to" type="date" value="${escapeHtml(to)}"${from ? ` min="${escapeHtml(from)}"` : ""} aria-label="종료 날짜" />
            <span>까지</span>
          </label>
          <button class="feed-search__clear" type="button" data-search-clear hidden>날짜 지우기</button>
        </span>
        <!-- 검색 줄에 둔다. 목록 끝에 두면 누를 때마다 목록 길이가 달라져 화면이 뛴다 —
             여기라면 이미 맨 위라 움직일 곳이 없다. 결과가 없을 때도 사라지지 않는다.
             label 로 감싸지 않는다. 라벨은 받은 클릭을 안쪽 컨트롤로 다시 넘겨,
             select 를 직접 누르면 열린 목록이 그 두 번째 클릭에 곧바로 닫힌다. -->
        <span class="feed-search__size">
          <span class="feed-search__size-label" aria-hidden="true">한 페이지에</span>
          <select class="feed-search__size-select" aria-label="한 페이지에 볼 개수">${PAGE_SIZES
    .map((size) => `<option value="${size}"${size === pageSize ? " selected" : ""}>${size}개</option>`)
    .join("")}
          </select>
        </span>
      </form>
      <div class="feed-results"></div>
    </section>`;
}

function renderPosts(root: HTMLElement, postPage: PostPage, mode: FeedMode, keyword = "", field = "all"): void {
  const copy = FEED_COPY[mode];
  const filteredPosts = postPage.posts.filter((post) => matchesMode(post, mode));
  const isEmpty = filteredPosts.length === 0;
  const results = root.querySelector<HTMLElement>(".feed-results");
  if (!results) return;
  const note = root.querySelector<HTMLElement>(".feed-head__note");
  // 페이지에 온 것이 아니라 조건에 맞는 전체 개수를 보여준다.
  if (note) note.textContent = copy.note(postPage.totalItems);
  const clear = root.querySelector<HTMLElement>("[data-search-clear]");
  // 「날짜 지우기」는 날짜만 맡는다. 검색어는 그 옆의 × 가 지운다.
  if (clear) clear.hidden = !root.querySelector<HTMLInputElement>(".feed-search__from")?.value
    && !root.querySelector<HTMLInputElement>(".feed-search__to")?.value;
  const wipe = root.querySelector<HTMLElement>("[data-keyword-clear]");
  if (wipe) wipe.hidden = !keyword;
  const input = root.querySelector<HTMLInputElement>(".feed-search__input");
  if (input) input.placeholder = SEARCH_PLACEHOLDERS[field] ?? SEARCH_PLACEHOLDERS.all;
  results.innerHTML = `
      <div class="post-list"${mode !== "all" ? ' data-mode="' + mode + '"' : ""} aria-live="polite">
        ${isEmpty
    ? (keyword
      ? `<p class="feed-search__none" role="status">「${escapeHtml(keyword)}」에 해당하는 홍보물이 없습니다.</p>`
      : (root.querySelector<HTMLInputElement>(".feed-search__from")?.value || root.querySelector<HTMLInputElement>(".feed-search__to")?.value
        ? '<p class="feed-search__none" role="status">고른 기간에 만든 홍보물이 없습니다.</p>'
        : emptyState(mode)))
    : filteredPosts.map((post) => postCard(post, { compact: mode !== "all" })).join("")}
      </div>
      ${isEmpty ? "" : `
      <nav class="pagination" aria-label="게시물 페이지">
        <button type="button" data-page="${postPage.page - 1}" ${postPage.page <= 1 ? "disabled" : ""}>이전</button>
        <span>${postPage.page} / ${postPage.totalPages}</span>
        <button type="button" data-page="${postPage.page + 1}" ${postPage.page >= postPage.totalPages ? "disabled" : ""}>다음</button>
      </nav>`}`;
}

function renderError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  root.innerHTML = `
    <section class="notice" role="alert">
      <p class="notice__label">CONNECTION ERROR</p>
      <h1 class="notice__title">홍보물을 불러올 수 없습니다</h1>
      <p>${escapeHtml(message)}</p>
      <button class="refresh-button" type="button">다시 시도</button>
    </section>`;
}

/**
 * 게시물 하나를 모달로 펼친다. 피드와 마이페이지가 같은 모달을 쓴다 —
 * 같은 게시물이 자리에 따라 다르게 보이면 안 되고, 두 벌로 두면 한쪽만 고쳐진다.
 */
/**
 * 카드뉴스는 여러 장이 한 묶음이라 좌우로 넘겨 본다.
 * 한 장뿐이면 넘길 것이 없으므로 지금까지처럼 사진 하나만 둔다.
 *
 * 넘기기는 CSS scroll-snap 에 맡긴다 — 손가락으로 밀기, 휠, 키보드가 모두 브라우저 기본 동작으로
 * 따라오고, 자바스크립트로 위치를 계산하지 않아 화면 폭이 바뀌어도 어긋나지 않는다.
 */
function carouselMarkup(cuts: string[], title: string): string {
  if (cuts.length === 0) return "";
  if (cuts.length === 1) {
    return `<img class="post-dialog__image" src="${escapeHtml(cuts[0])}" alt="${escapeHtml(title)} 카드뉴스" />`;
  }
  return `
      <div class="carousel" data-carousel>
        <div class="carousel__track" data-carousel-track>${cuts
    .map((url, index) => `
          <img class="carousel__item" src="${escapeHtml(url)}" alt="${escapeHtml(title)} 카드뉴스 ${index + 1}번째" ${index === 0 ? "" : 'loading="lazy"'} />`)
    .join("")}
        </div>
        <button class="carousel__arrow carousel__arrow--prev" type="button" data-carousel-step="-1" aria-label="이전 사진">‹</button>
        <button class="carousel__arrow carousel__arrow--next" type="button" data-carousel-step="1" aria-label="다음 사진">›</button>
        <div class="carousel__dots" role="tablist" aria-label="사진 넘기기">${cuts
    .map((_, index) => `
          <button class="carousel__dot" type="button" role="tab" data-carousel-go="${index}" aria-label="${index + 1}번째 사진" aria-selected="${index === 0}"></button>`)
    .join("")}
        </div>
        <span class="carousel__count" data-carousel-count>1 / ${cuts.length}</span>
      </div>`;
}

/** 넘길 때마다 점과 숫자를 실제 스크롤 위치에 맞춘다. 손가락으로 민 것도 여기로 들어온다. */
function wireCarousel(root: ParentNode): void {
  const carousel = root.querySelector<HTMLElement>("[data-carousel]");
  const track = carousel?.querySelector<HTMLElement>("[data-carousel-track]");
  if (!carousel || !track) return;
  const items = [...track.children];
  const dots = [...carousel.querySelectorAll<HTMLElement>("[data-carousel-go]")];
  const count = carousel.querySelector<HTMLElement>("[data-carousel-count]");
  const total = items.length;
  let current = 0;

  const paint = (): void => {
    dots.forEach((dot, index) => dot.setAttribute("aria-selected", String(index === current)));
    if (count) count.textContent = `${current + 1} / ${total}`;
    carousel.querySelector("[data-carousel-step='-1']")?.toggleAttribute("disabled", current === 0);
    carousel.querySelector("[data-carousel-step='1']")?.toggleAttribute("disabled", current === total - 1);
  };

  /**
   * "instant" 로 못 박는다. "smooth" 는 애니메이션을 끈 환경에서 조용히 무시되어
   * 화살표를 눌러도 아무 일이 없고, "auto" 는 CSS 값을 따르므로 같은 함정에 빠진다.
   * 손가락으로 미는 것은 브라우저가 알아서 부드럽게 하므로 여기서 잃을 것이 없다.
   */
  const goTo = (index: number): void => {
    current = Math.min(Math.max(index, 0), total - 1);
    track.scrollTo({ left: current * track.clientWidth, behavior: "instant" });
    paint();
  };

  carousel.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const step = target?.closest<HTMLElement>("[data-carousel-step]")?.dataset.carouselStep;
    if (step) {
      goTo(current + Number(step));
      return;
    }
    const go = target?.closest<HTMLElement>("[data-carousel-go]")?.dataset.carouselGo;
    if (go) goTo(Number(go));
  });

  /**
   * 손가락으로 민 경우를 따라잡는다. scroll 이벤트 대신 지금 어느 장이 보이는지를 본다 —
   * scroll 이벤트는 환경에 따라 오지 않는 일이 있고, 스크롤 위치를 폭으로 나누는 계산은
   * 폭이 0이거나 바뀌는 순간 어긋난다.
   */
  const moveTo = (index: number): void => {
    if (index < 0 || index >= total || index === current) return;
    current = index;
    paint();
  };

  const watcher = new IntersectionObserver((entries) => {
    const shown = entries.find((entry) => entry.isIntersecting);
    if (shown) moveTo(items.indexOf(shown.target));
  }, { root: track, threshold: 0.6 });
  items.forEach((item) => watcher.observe(item));

  // 관찰자와 스크롤 둘 다 본다. 어느 한쪽이 오지 않는 환경이 있어 하나에만 기대지 않는다.
  track.addEventListener("scroll", () => {
    const width = track.clientWidth;
    if (width > 0) moveTo(Math.round(track.scrollLeft / width));
  }, { passive: true });

  paint();
}

export function openPostDialog(post: Post): void {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  const videoUrl = safeMediaUrl(post.media?.shortFormVideoUrl);
  // 대표 이미지는 첫 컷에 출처를 새겨 넣은 것이므로 첫 컷 자리에는 대표를 놓고 나머지를 잇는다.
  // 그러지 않으면 같은 사진이 출처 있는 것과 없는 것으로 두 번 나온다.
  const extraCuts = (post.media?.cardNewsImageUrls ?? [])
    .slice(imageUrl ? 1 : 0)
    .map((url) => safeMediaUrl(url))
    .filter((url): url is string => Boolean(url));
  const cuts = imageUrl ? [imageUrl, ...extraCuts] : extraCuts;
  const hashtags = post.generation?.hashtags ?? [];
  const dialog = document.createElement("dialog");
  dialog.className = "post-dialog";
  dialog.innerHTML = `
    <article class="post-dialog__body">
      <header class="post-dialog__head">
        <div class="post-dialog__id">
          ${provenanceBadges(post)}
          ${creatorLabel(post) ? `<span class="post-dialog__region">${escapeHtml(creatorLabel(post)!)}</span>` : ""}
          <h2 class="post-dialog__title">${escapeHtml(post.title)}</h2>
          <p class="post-dialog__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
        </div>
        <button class="post-dialog__close" type="button" aria-label="닫기">×</button>
      </header>
      ${carouselMarkup(cuts, post.title)}
      <p class="post-dialog__content">${escapeHtml(post.content)}</p>
      ${hashtags.length ? `<div class="post-dialog__tags">${hashtags
        .map((tag) => `<span class="post-dialog__tag">${escapeHtml(tag)}</span>`)
        .join("")}</div>` : ""}
      ${videoUrl ? `<video class="post-dialog__video" src="${escapeHtml(videoUrl)}" controls></video>` : ""}
      ${getCurrentUser() ? `
      <div class="post-dialog__actions">${bookmarkButton(post.id)}</div>` : ""}
    </article>`;

  wireCarousel(dialog);

  dialog.querySelector<HTMLButtonElement>("[data-bookmark]")?.addEventListener("click", (event) => {
    void toggleBookmark(event.currentTarget as HTMLElement, post.id);
  });

  dialog.querySelector(".post-dialog__close")?.addEventListener("click", () => dialog.close());
  // 바깥 영역을 눌러도 닫는다. 내용 영역 클릭은 article에서 멈춘다.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function mountPostFeed(root: HTMLElement, options: FeedOptions = {}): void {
  const mode = options.mode ?? "all";
  let currentPage = 1;
  let lastPage: PostPage | undefined;

  /** 페이지네이션 버튼 값이 NaN·0·음수·마지막 페이지 초과로 새지 않게 가둔다. */
  const clampPage = (value: number): number => {
    if (!Number.isFinite(value)) return currentPage;
    const last = lastPage?.totalPages ?? Number.MAX_SAFE_INTEGER;
    return Math.min(Math.max(Math.trunc(value), 1), Math.max(last, 1));
  };

  /**
   * 레일의 「내 피드 / 전체 피드」 갈래. "all" 모드(홍보물 피드)에서만 뜻이 있다 —
   * 숏폼·사진첩 탭은 이 갈래를 모른 채 지금처럼 전체를 본다.
   */
  let feedScope: "mine" | "all" = "all";

  /** 검색어와 뒤질 범위. 범위는 SEARCH_FIELDS 의 값 중 하나다. */
  let keyword = "";
  let searchField = "all";
  let fromDate = "";
  let toDate = "";
  let pageSize = POSTS_PER_PAGE;
  let searchTimer = 0;
  /** 진행 중인 요청. 빨리 치면 늦게 온 옛 응답이 새 결과를 덮어쓴다. */
  let inFlight: AbortController | undefined;

  /**
   * 화면에서 고른 날짜(그 지역의 하루)를 실제 시각으로 바꾼다.
   * 날짜 글자를 그대로 서버에 넘기면 시간대가 어긋나, 화면에 8월 31일로 보이는 글이
   * UTC 로는 8월 30일이라 빠지는 일이 생긴다. 끝날은 그날을 포함하도록 하루 뒤 0시를 보낸다.
   */
  const dayStart = (value: string, plusDays = 0): string => {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day + plusDays).toISOString();
  };

  const load = async (page = currentPage): Promise<void> => {
    const target = clampPage(page);
    // 껍데기(제목·검색 상자)는 없을 때만 만든다. 매번 다시 그리면 타이핑이 끊긴다.
    if (!root.querySelector(".feed-results")) renderShell(root, mode, searchField, keyword, fromDate, toDate, pageSize);
    const results = root.querySelector<HTMLElement>(".feed-results");
    if (results) {
      // 결과를 비우면 문서가 짧아진다. 그러면 브라우저가 스크롤을 갈 데까지 끌어당겨,
      // 맨 아래에서 개수를 바꾼 사람이 맨 위로 튕겨 나간다. 자리를 잡아 두어 보던 곳에 머물게 한다.
      results.style.minHeight = `${results.offsetHeight}px`;
      results.innerHTML = '<p class="loading" role="status">게시물을 불러오는 중…</p>';
    }
    inFlight?.abort();
    const controller = new AbortController();
    inFlight = controller;
    try {
      const postPage = await fetchPosts(target, controller.signal, {
        keyword,
        field: searchField,
        from: dayStart(fromDate),
        to: dayStart(toDate, 1),
        has: mode === "all" ? "" : mode,
        limit: pageSize,
        mine: mode === "all" && feedScope === "mine",
      });
      currentPage = postPage.page;
      lastPage = postPage;
      renderPosts(root, postPage, mode, keyword, searchField);
      // 레일 드롭다운으로 고른 갈래를 제목에 그대로 반영한다 — "all" 모드에만 있는 개념이다.
      if (mode === "all") {
        const titleEl = root.querySelector<HTMLElement>(".feed-head__title");
        if (titleEl) titleEl.textContent = feedScope === "mine" ? "내 피드" : "전체 피드";
      }
    } catch (error) {
      // 새 검색이 앞선 요청을 끊은 것은 오류가 아니다. 화면은 새 요청이 채운다.
      if (controller.signal.aborted) return;
      renderError(root, error);
    } finally {
      // 뒤이은 요청이 잡아 둔 자리는 그쪽이 풀게 둔다. 여기서 풀면 그 사이에 화면이 주저앉는다.
      if (results && inFlight === controller) results.style.minHeight = "";
    }
  };

  /**
   * 페이지를 넘겼으면 처음부터 보여준다.
   * 목록이 아니라 구역 맨 위를 잡는다 — 목록에 맞추면 제목과 검색 상자가 위로 잘려 나간다.
   */
  const showFromTop = (): void => {
    root.querySelector(".post-feed")?.scrollIntoView({ block: "start", behavior: "instant" });
  };

  /**
   * 카드는 로그인 정보가 오기 전에 그려진다. 관심 버튼은 로그인한 사람에게만 붙으므로,
   * 로그인 상태가 바뀌면 다시 그려야 버튼이 나타나고 사라진다.
   */
  window.addEventListener("promhub:auth-changed", () => {
    // 내 피드를 보던 중 로그아웃하면 다음 새로고침·페이지 넘김에서 401로 걸린다.
    // 로그인이 필요 없는 전체 피드로 미리 되돌린다.
    if (mode === "all" && feedScope === "mine" && !getCurrentUser()) {
      feedScope = "all";
      void load(1);
      return;
    }
    if (lastPage) renderPosts(root, lastPage, mode, keyword, searchField);
  });

  // 레일(rail.ts)이 「내 피드 / 전체 피드」를 고르면 쏘는 신호. 숏폼·사진첩 탭은 이 갈래가 없다.
  if (mode === "all") {
    window.addEventListener("promhub:feed-scope-selected", (event) => {
      const scope = (event as CustomEvent<{ scope?: unknown }>).detail?.scope;
      if ((scope !== "mine" && scope !== "all") || scope === feedScope) return;
      feedScope = scope;
      window.clearTimeout(searchTimer);
      void load(1);
    });
  }

  // 글자마다 서버를 부르지 않고 잠깐 모았다 보낸다. 사진첩 검색과 같은 방식이다.
  const onKeywordChanged = (target: HTMLInputElement, immediate: boolean): void => {
    keyword = target.value.trim();
    // 결과를 기다리지 않고 바로 보인다. 지울 것이 있는데 지우는 단추가 늦게 뜨면 어색하다.
    const wipe = root.querySelector<HTMLElement>("[data-keyword-clear]");
    if (wipe) wipe.hidden = !keyword;
    window.clearTimeout(searchTimer);
    if (immediate) void load(1);
    else searchTimer = window.setTimeout(() => void load(1), 300);
  };

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("feed-search__input")) return;
    onKeywordChanged(target, false);
  });

  // 엔터·Esc 가 보내는 이벤트(브라우저가 그리는 ✕ 는 CSS 로 감춰 우리 것을 쓴다).
  // 뜻이 분명한 동작이라 기다리지 않고 바로 찾는다.
  root.addEventListener("search", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("feed-search__input")) return;
    onKeywordChanged(target, true);
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.classList.contains("feed-search__size-select")) {
      // 한 페이지 개수가 바뀌면 지금 페이지 번호는 뜻이 달라진다. 첫 페이지부터 다시 본다.
      pageSize = Number(target.value) || POSTS_PER_PAGE;
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }

    if (target instanceof HTMLSelectElement && target.classList.contains("feed-search__field")) {
      searchField = target.value;
      // 범위를 바꾸는 것은 뜻이 분명한 동작이라 기다리지 않고 바로 찾는다.
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }
    if (!(target instanceof HTMLInputElement)) return;
    const fromBox = root.querySelector<HTMLInputElement>(".feed-search__from");
    const toBox = root.querySelector<HTMLInputElement>(".feed-search__to");
    if (!fromBox || !toBox) return;

    if (target === fromBox) {
      fromDate = target.value;
      // 끝날이 시작날보다 앞이면 뒤집힌 기간이 된다. 끝날을 시작날에 맞춰 끌어올린다.
      if (toDate && fromDate && toDate < fromDate) {
        toDate = fromDate;
        toBox.value = fromDate;
      }
    } else if (target === toBox) {
      toDate = target.value;
      if (fromDate && toDate && toDate < fromDate) {
        fromDate = toDate;
        fromBox.value = toDate;
      }
    } else {
      return;
    }

    // 달력에서 애초에 못 고르게 막는다. 고친 뒤에 알리는 것보다 낫다.
    toBox.min = fromDate;
    fromBox.max = toDate;

    window.clearTimeout(searchTimer);
    void load(1);
  });

  // 엔터로 새로고침하며 화면이 다시 뜨는 것을 막는다.
  root.addEventListener("submit", (event) => {
    if ((event.target as HTMLElement).classList.contains("feed-search")) {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      void load(1);
    }
  });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest("[data-keyword-clear]")) {
      keyword = "";
      const box = root.querySelector<HTMLInputElement>(".feed-search__input");
      if (box) {
        box.value = "";
        box.focus();
      }
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }

    if (target.closest("[data-search-clear]")) {
      fromDate = "";
      toDate = "";
      for (const box of root.querySelectorAll<HTMLInputElement>(".feed-search__from, .feed-search__to")) {
        box.value = "";
        box.removeAttribute("min");
        box.removeAttribute("max");
      }
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }

    if (target.closest(".refresh-button")) {
      void load();
      return;
    }

    // <html>에도 data-screen이 붙어 있어 selector를 button으로 좁힌다. 안 그러면 모든 클릭이 여기서 끝난다.
    const screen = target.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
      return;
    }

    const page = target.closest<HTMLElement>("[data-page]")?.dataset.page;
    if (page) {
      // 넘김 단추는 맨 아래에 있어, 그대로 두면 새 페이지의 마지막 카드부터 보게 된다.
      void load(Number(page)).then(showFromTop);
      return;
    }

    // 관심 버튼이 카드 안에 있어, 자세히 보기보다 먼저 잡지 않으면 모달이 함께 열린다.
    const bookmarkButtonElement = target.closest<HTMLElement>("[data-bookmark]");
    if (bookmarkButtonElement?.dataset.bookmark) {
      void toggleBookmark(bookmarkButtonElement, bookmarkButtonElement.dataset.bookmark);
      return;
    }

    const postId = target.closest<HTMLElement>("[data-post-id]")?.dataset.postId;
    const post = lastPage?.posts.find((item) => item.id === postId);
    if (post) openPostDialog(post);
  });

  window.addEventListener("promhub:post-saved", () => void load(1));

  void load();
}
