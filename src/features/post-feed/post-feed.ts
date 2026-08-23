import { fetchPosts } from "./post-api";
import type { Post, PostPage } from "./types";

/** 카드 표시 상태. 강조 표시는 아직 쓰이지 않고 자리만 잡아 둔다. */
type PostCardState = { highlighted?: boolean };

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
  return `
    <article class="post-card"${state.highlighted ? ' data-highlight="true"' : ""}>
      ${imageUrl ? `<img class="post-card__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" loading="lazy" data-post-id="${escapeHtml(post.id)}" />` : ""}
      ${provenanceBadges(post)}
      ${creatorLabel(post) ? `<span class="post-card__region">${escapeHtml(creatorLabel(post)!)}</span>` : ""}
      <h2 class="post-card__title" data-post-id="${escapeHtml(post.id)}">${escapeHtml(post.title)}</h2>
      <p class="post-card__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
      <p class="post-card__content">${escapeHtml(post.content)}</p>
      <button class="post-card__open" type="button" data-post-id="${escapeHtml(post.id)}">자세히 보기</button>
    </article>`;
}

function emptyState(): string {
  return `
      <div class="feed-empty">
        <div class="feed-empty__slots" aria-hidden="true">
          <span class="feed-empty__slot feed-empty__slot--square">1 : 1</span>
          <span class="feed-empty__slot feed-empty__slot--vertical">9 : 16</span>
          <span class="feed-empty__slot feed-empty__slot--text">TXT</span>
        </div>
        <p class="feed-empty__title">아직 저장된 홍보물이 없습니다</p>
        <p class="feed-empty__hint">주제를 입력하면 문구·카드뉴스·숏폼이 만들어집니다. 저장한 홍보물이 여기에 쌓입니다.</p>
        <button class="feed-empty__cta" type="button" data-screen="studio">홍보물 만들기</button>
      </div>`;
}

function renderPosts(root: HTMLElement, postPage: PostPage): void {
  const isEmpty = postPage.posts.length === 0;
  root.innerHTML = `
    <section class="post-feed" aria-labelledby="page-title">
      <header class="feed-head">
        <div class="feed-head__id">
          <h1 class="feed-head__title" id="page-title">홍보물 피드</h1>
          <p class="feed-head__note">${isEmpty ? "저장된 홍보물 없음" : `저장된 홍보물 ${postPage.totalItems.toLocaleString("ko-KR")}개`}</p>
        </div>
        <button class="refresh-button" type="button">새로고침</button>
      </header>
      <div class="post-list" aria-live="polite">
        ${isEmpty ? emptyState() : postPage.posts.map((post) => postCard(post)).join("")}
      </div>
      ${isEmpty ? "" : `
      <nav class="pagination" aria-label="게시물 페이지">
        <button type="button" data-page="${postPage.page - 1}" ${postPage.page <= 1 ? "disabled" : ""}>이전</button>
        <span>${postPage.page} / ${postPage.totalPages}</span>
        <button type="button" data-page="${postPage.page + 1}" ${postPage.page >= postPage.totalPages ? "disabled" : ""}>다음</button>
      </nav>`}
    </section>`;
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

function openPostDialog(post: Post): void {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  const videoUrl = safeMediaUrl(post.media?.shortFormVideoUrl);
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
      ${imageUrl ? `<img class="post-dialog__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" />` : ""}
      <p class="post-dialog__content">${escapeHtml(post.content)}</p>
      ${hashtags.length ? `<div class="post-dialog__tags">${hashtags
        .map((tag) => `<span class="post-dialog__tag">${escapeHtml(tag)}</span>`)
        .join("")}</div>` : ""}
      ${videoUrl ? `<video class="post-dialog__video" src="${escapeHtml(videoUrl)}" controls></video>` : ""}
    </article>`;

  dialog.querySelector(".post-dialog__close")?.addEventListener("click", () => dialog.close());
  // 바깥 영역을 눌러도 닫는다. 내용 영역 클릭은 article에서 멈춘다.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function mountPostFeed(root: HTMLElement): void {
  let currentPage = 1;
  let lastPage: PostPage | undefined;

  /** 페이지네이션 버튼 값이 NaN·0·음수·마지막 페이지 초과로 새지 않게 가둔다. */
  const clampPage = (value: number): number => {
    if (!Number.isFinite(value)) return currentPage;
    const last = lastPage?.totalPages ?? Number.MAX_SAFE_INTEGER;
    return Math.min(Math.max(Math.trunc(value), 1), Math.max(last, 1));
  };

  const load = async (page = currentPage): Promise<void> => {
    const target = clampPage(page);
    root.innerHTML = '<p class="loading" role="status">게시물을 불러오는 중…</p>';
    try {
      const postPage = await fetchPosts(target);
      currentPage = postPage.page;
      lastPage = postPage;
      renderPosts(root, postPage);
    } catch (error) {
      renderError(root, error);
    }
  };

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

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
      void load(Number(page));
      return;
    }

    const postId = target.closest<HTMLElement>("[data-post-id]")?.dataset.postId;
    const post = lastPage?.posts.find((item) => item.id === postId);
    if (post) openPostDialog(post);
  });

  window.addEventListener("promhub:post-saved", () => void load(1));

  void load();
}
