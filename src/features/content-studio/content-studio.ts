import {
  fetchStudioConfig,
  fetchVideoStatus,
  generateCopy,
  generateImage,
  queueVideo,
  saveGeneratedPost,
} from "./content-studio-api";
import type { ContentBrief, GeneratedCopy, RenderStatus, StudioConfig } from "./types";

function fieldValue(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "요청 중 알 수 없는 오류가 발생했습니다.";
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

function serviceState(ready: boolean): string {
  return ready ? "연결 준비됨" : "API 키 필요";
}

function renderProviderConfig(root: HTMLElement, config: StudioConfig): void {
  root.innerHTML = `
    <article class="provider-card">
      <span class="provider-card__number">01</span>
      <strong>${escapeHtml(config.copywriting.provider)}</strong>
      <small>문구 · ${escapeHtml(config.copywriting.model)}</small>
      <span class="provider-state" data-ready="${config.copywriting.ready}">${serviceState(config.copywriting.ready)}</span>
    </article>
    <article class="provider-card">
      <span class="provider-card__number">02</span>
      <strong>${escapeHtml(config.cardNews.provider)}</strong>
      <small>카드뉴스 · ${escapeHtml(config.cardNews.model)}</small>
      <span class="provider-state" data-ready="${config.cardNews.ready}">${serviceState(config.cardNews.ready)}</span>
    </article>
    <article class="provider-card">
      <span class="provider-card__number">03</span>
      <strong>${escapeHtml(config.shortForm.provider)}</strong>
      <small>숏폼 · ${escapeHtml(config.shortForm.environment)}</small>
      <span class="provider-state" data-ready="${config.shortForm.ready}">${serviceState(config.shortForm.ready)}</span>
    </article>`;
}

async function waitForVideo(
  initial: RenderStatus,
  onUpdate: (status: RenderStatus) => void,
): Promise<RenderStatus> {
  let current = initial;
  onUpdate(current);
  for (let attempt = 0; attempt < 45; attempt += 1) {
    if (current.status === "done" || current.status === "failed") return current;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 4_000));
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

export function mountContentStudio(root: HTMLElement): void {
  root.innerHTML = `
    <section class="content-studio" aria-labelledby="studio-title">
      <header class="studio-hero">
        <div>
          <p class="eyebrow">AI CONTENT STUDIO</p>
          <h1 id="studio-title">아이디어를<br><em>게시물로.</em></h1>
        </div>
        <p class="studio-hero__intro">주제만 입력하면 카피부터 카드뉴스, 세로형 숏폼까지 하나의 흐름으로 제작하고 서버에 저장합니다.</p>
      </header>

      <div class="provider-grid" aria-label="기본 AI 구성">
        <p class="provider-grid__loading">AI 구성을 확인하는 중입니다.</p>
      </div>

      <div class="studio-workspace">
        <form class="brief-form">
          <div class="section-heading">
            <span>BRIEF</span>
            <h2>어떤 글을 만들까요?</h2>
          </div>
          <label class="field field--wide">
            <span>글 주제</span>
            <textarea name="topic" rows="3" required placeholder="예: 여름 시즌 신메뉴 출시를 알리는 인스타그램 게시물"></textarea>
          </label>
          <div class="field-row">
            <label class="field">
              <span>독자</span>
              <input name="audience" required value="브랜드의 잠재 고객" />
            </label>
            <label class="field">
              <span>채널</span>
              <select name="channel">
                <option>인스타그램</option>
                <option>블로그</option>
                <option>뉴스레터</option>
                <option>웹사이트</option>
              </select>
            </label>
          </div>
          <div class="field-row">
            <label class="field">
              <span>말투</span>
              <select name="tone">
                <option>친근하고 설득력 있게</option>
                <option>전문적이고 신뢰감 있게</option>
                <option>재치 있고 경쾌하게</option>
                <option>간결하고 담백하게</option>
              </select>
            </label>
            <label class="field">
              <span>목표</span>
              <input name="goal" required value="관심과 행동 유도" />
            </label>
          </div>
          <label class="field field--author">
            <span>저장할 작성자</span>
            <input name="author" required value="PromHub AI" />
          </label>
          <button class="primary-action" type="submit">Gemini로 글 만들기 <span>↗</span></button>
          <p class="studio-status" hidden role="status"></p>
        </form>

        <section class="draft-panel" aria-labelledby="draft-title" hidden>
          <div class="section-heading">
            <span>DRAFT</span>
            <h2 id="draft-title">생성된 콘텐츠</h2>
          </div>
          <label class="field field--wide">
            <span>제목</span>
            <input class="draft-title" />
          </label>
          <label class="field field--wide">
            <span>본문</span>
            <textarea class="draft-content" rows="10"></textarea>
          </label>
          <p class="draft-hashtags"></p>
          <details>
            <summary>AI가 만든 제작 프롬프트와 대본</summary>
            <div class="prompt-details">
              <p><strong>카드뉴스</strong><span class="draft-image-prompt"></span></p>
              <p><strong>숏폼 대본</strong><span class="draft-script"></span></p>
            </div>
          </details>
          <div class="media-actions">
            <button type="button" data-action="image">카드뉴스 만들기</button>
            <button type="button" data-action="video" disabled>숏폼 만들기</button>
          </div>
          <div class="media-preview" hidden>
            <img class="generated-image" alt="Pollinations.ai로 만든 카드뉴스 이미지" />
            <video class="generated-video" controls hidden></video>
          </div>
          <p class="media-status" hidden role="status"></p>
          <button class="save-action" type="button" data-action="save">서버에 저장하기</button>
          <button class="feed-link" type="button" data-action="feed" hidden>홍보물 피드에서 확인하기 <span aria-hidden="true">→</span></button>
        </section>
      </div>
    </section>`;

  const providerGrid = root.querySelector<HTMLElement>(".provider-grid");
  const form = root.querySelector<HTMLFormElement>(".brief-form");
  const formStatus = root.querySelector<HTMLElement>(".studio-status");
  const draftPanel = root.querySelector<HTMLElement>(".draft-panel");
  const titleInput = root.querySelector<HTMLInputElement>(".draft-title");
  const contentInput = root.querySelector<HTMLTextAreaElement>(".draft-content");
  const mediaStatus = root.querySelector<HTMLElement>(".media-status");
  const mediaPreview = root.querySelector<HTMLElement>(".media-preview");
  const imageElement = root.querySelector<HTMLImageElement>(".generated-image");
  const videoElement = root.querySelector<HTMLVideoElement>(".generated-video");
  const imageButton = root.querySelector<HTMLButtonElement>('[data-action="image"]');
  const videoButton = root.querySelector<HTMLButtonElement>('[data-action="video"]');
  const saveButton = root.querySelector<HTMLButtonElement>('[data-action="save"]');
  const feedLink = root.querySelector<HTMLButtonElement>('[data-action="feed"]');

  if (!providerGrid || !form || !formStatus || !draftPanel || !titleInput || !contentInput
    || !mediaStatus || !mediaPreview || !imageElement || !videoElement || !imageButton
    || !videoButton || !saveButton || !feedLink) {
    throw new Error("콘텐츠 스튜디오 화면을 초기화하지 못했습니다.");
  }

  let brief: ContentBrief | undefined;
  let draft: GeneratedCopy | undefined;
  let imageUrl: string | undefined;
  let shotstackImageUrl: string | undefined;
  let video: RenderStatus | undefined;
  let config: StudioConfig | undefined;

  void fetchStudioConfig()
    .then((loadedConfig) => {
      config = loadedConfig;
      renderProviderConfig(providerGrid, loadedConfig);
      const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submitButton) submitButton.disabled = !loadedConfig.copywriting.ready;
    })
    .catch((error) => {
      providerGrid.textContent = errorMessage(error);
      providerGrid.classList.add("provider-grid--error");
    });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const data = new FormData(form);
    brief = {
      topic: fieldValue(data, "topic"),
      audience: fieldValue(data, "audience"),
      channel: fieldValue(data, "channel"),
      tone: fieldValue(data, "tone"),
      goal: fieldValue(data, "goal"),
    };

    if (submitButton) submitButton.disabled = true;
    setStatus(formStatus, "Gemini가 문구와 제작 대본을 작성하고 있습니다.");
    try {
      draft = await generateCopy(brief);
      imageUrl = undefined;
      shotstackImageUrl = undefined;
      video = undefined;
      titleInput.value = draft.title;
      contentInput.value = draft.content;
      const hashtags = root.querySelector<HTMLElement>(".draft-hashtags");
      const imagePrompt = root.querySelector<HTMLElement>(".draft-image-prompt");
      const script = root.querySelector<HTMLElement>(".draft-script");
      if (hashtags) hashtags.textContent = draft.hashtags.join("  ");
      if (imagePrompt) imagePrompt.textContent = draft.cardNewsPrompt;
      if (script) script.textContent = draft.shortFormScript;
      draftPanel.hidden = false;
      // 새 초안이므로 앞선 초안의 카드뉴스·숏폼 결과를 화면에서 모두 지운다.
      mediaPreview.hidden = true;
      imageElement.removeAttribute("src");
      videoElement.removeAttribute("src");
      videoElement.load();
      videoElement.hidden = true;
      mediaStatus.hidden = true;
      feedLink.hidden = true;
      videoButton.disabled = true;
      imageButton.disabled = !(config?.cardNews.ready ?? true);
      setStatus(formStatus, "초안이 완성되었습니다. 내용을 다듬거나 바로 저장할 수 있습니다.", "success");
      draftPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      setStatus(formStatus, errorMessage(error), "error");
    } finally {
      if (submitButton) submitButton.disabled = !(config?.copywriting.ready ?? true);
    }
  });

  imageButton.addEventListener("click", async () => {
    if (!draft) return;
    imageButton.disabled = true;
    setStatus(mediaStatus, "Pollinations.ai가 카드뉴스 이미지를 만들고 있습니다.");
    try {
      const generated = await generateImage(draft.cardNewsPrompt);
      imageUrl = generated.url;
      shotstackImageUrl = generated.sourceUrl;
      mediaPreview.hidden = false;
      await displayGeneratedImage(imageElement, generated.url);
      videoButton.disabled = !(config?.shortForm.ready ?? true);
      setStatus(mediaStatus, "카드뉴스 이미지가 완성되었습니다.", "success");
    } catch (error) {
      setStatus(mediaStatus, errorMessage(error), "error");
    } finally {
      imageButton.disabled = !(config?.cardNews.ready ?? true);
    }
  });

  videoButton.addEventListener("click", async () => {
    if (!draft || !shotstackImageUrl) return;
    videoButton.disabled = true;
    setStatus(mediaStatus, "Shotstack 렌더를 요청하고 있습니다.");
    try {
      const queued = await queueVideo({
        title: titleInput.value.trim() || draft.title,
        script: draft.shortFormScript,
        imageUrl: shotstackImageUrl,
      });
      video = await waitForVideo(queued, (status) => {
        video = status;
        const detail = status.error ? ` · ${status.error}` : "";
        setStatus(mediaStatus, `Shotstack 렌더 상태: ${status.status}${detail}`);
      });
      if (video.status === "done" && video.url) {
        videoElement.src = video.url;
        videoElement.hidden = false;
        mediaPreview.hidden = false;
        setStatus(mediaStatus, "숏폼 동영상이 완성되었습니다.", "success");
      } else if (video.status === "failed") {
        const detail = video.error ? ` ${video.error}` : "";
        setStatus(mediaStatus, `Shotstack 동영상 렌더에 실패했습니다.${detail}`, "error");
      } else {
        setStatus(mediaStatus, "렌더가 계속 진행 중입니다. 잠시 후 다시 시도해 주세요.");
      }
    } catch (error) {
      setStatus(mediaStatus, errorMessage(error), "error");
    } finally {
      videoButton.disabled = !(config?.shortForm.ready ?? true);
    }
  });

  feedLink.addEventListener("click", () => {
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "feed" } }));
  });

  saveButton.addEventListener("click", async () => {
    if (!draft || !brief) return;
    const author = fieldValue(new FormData(form), "author");
    saveButton.disabled = true;
    setStatus(mediaStatus, "생성한 글을 서버에 저장하고 있습니다.");
    try {
      await saveGeneratedPost({
        title: titleInput.value.trim() || draft.title,
        content: contentInput.value.trim() || draft.content,
        author,
        generation: {
          provider: "gemini",
          model: draft.model,
          topic: brief.topic,
          cardNewsPrompt: draft.cardNewsPrompt,
          shortFormScript: draft.shortFormScript,
          hashtags: draft.hashtags,
        },
        media: {
          ...(imageUrl ? { cardNewsImageUrl: imageUrl } : {}),
          ...(video?.url ? { shortFormVideoUrl: video.url } : {}),
          ...(video?.id ? { shotstackRenderId: video.id } : {}),
        },
      });
      setStatus(mediaStatus, "서버에 저장했습니다. 홍보물 피드 화면에서 확인할 수 있습니다.", "success");
      feedLink.hidden = false;
      window.dispatchEvent(new CustomEvent("promhub:post-saved"));
    } catch (error) {
      setStatus(mediaStatus, errorMessage(error), "error");
    } finally {
      saveButton.disabled = false;
    }
  });
}
