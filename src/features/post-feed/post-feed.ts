import { fetchPosts } from "./post-api";
import type { Post, PostPage } from "./types";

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

function postCard(post: Post): string {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  return `
    <article class="post-card">
      <p class="post-card__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
      ${post.generation ? '<span class="ai-badge">GEMINI GENERATED</span>' : ""}
      ${imageUrl ? `<img class="post-card__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" loading="lazy" />` : ""}
      <h2>${escapeHtml(post.title)}</h2>
      <p class="post-card__content">${escapeHtml(post.content)}</p>
      <button class="post-card__open" type="button" data-post-id="${escapeHtml(post.id)}">자세히 보기</button>
    </article>`;
}

function renderPosts(root: HTMLElement, postPage: PostPage): void {
  root.innerHTML = `
    <section class="post-feed" aria-labelledby="page-title">
      <header class="post-feed__header">
        <div>
          <p class="eyebrow">PROMHUB</p>
          <h1 id="page-title">저장된 게시물</h1>
          <p class="post-feed__summary">서버에 저장된 ${postPage.totalItems.toLocaleString("ko-KR")}개의 게시물을 확인하세요.</p>
        </div>
        <button class="refresh-button" type="button">새로고침</button>
      </header>
      <div class="post-list" aria-live="polite">
        ${postPage.posts.length === 0 ? '<p class="empty-state">아직 저장된 게시물이 없습니다.</p>' : postPage.posts.map(postCard).join("")}
      </div>
      <nav class="pagination" aria-label="게시물 페이지">
        <button type="button" data-page="${postPage.page - 1}" ${postPage.page <= 1 ? "disabled" : ""}>이전</button>
        <span>${postPage.page} / ${postPage.totalPages}</span>
        <button type="button" data-page="${postPage.page + 1}" ${postPage.page >= postPage.totalPages ? "disabled" : ""}>다음</button>
      </nav>
    </section>`;
}

function renderError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  root.innerHTML = `
    <section class="notice" role="alert">
      <p class="eyebrow">CONNECTION ERROR</p>
      <h1>게시물을 불러올 수 없습니다.</h1>
      <p>${escapeHtml(message)}</p>
      <button class="refresh-button" type="button">다시 시도</button>
    </section>`;
}

function openPostDialog(post: Post): void {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  const videoUrl = safeMediaUrl(post.media?.shortFormVideoUrl);
  const dialog = document.createElement("dialog");
  dialog.className = "post-dialog";
  dialog.innerHTML = `
    <article>
      <button class="post-dialog__close" type="button" aria-label="닫기">×</button>
      <p class="post-card__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
      <h2>${escapeHtml(post.title)}</h2>
      ${imageUrl ? `<img class="post-dialog__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" />` : ""}
      <p class="post-dialog__content">${escapeHtml(post.content)}</p>
      ${post.generation?.hashtags.length ? `<p class="post-dialog__hashtags">${escapeHtml(post.generation.hashtags.join("  "))}</p>` : ""}
      ${videoUrl ? `<video class="post-dialog__video" src="${escapeHtml(videoUrl)}" controls></video>` : ""}
    </article>`;
  dialog.querySelector("button")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function mountPostFeed(root: HTMLElement): void {
  let currentPage = 1;
  let lastPage: PostPage | undefined;

  const load = async (page = currentPage): Promise<void> => {
    root.innerHTML = '<p class="loading" role="status">게시물을 불러오는 중…</p>';
    try {
      const postPage = await fetchPosts(page);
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

    if (target.classList.contains("refresh-button")) {
      void load();
      return;
    }

    const page = target.dataset.page;
    if (page) {
      void load(Number(page));
      return;
    }

    const postId = target.dataset.postId;
    const post = lastPage?.posts.find((item) => item.id === postId);
    if (post) openPostDialog(post);
  });

  window.addEventListener("promhub:post-saved", () => void load(1));

  void load();
}
