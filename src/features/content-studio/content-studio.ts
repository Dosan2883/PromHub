import {
  fetchStudioConfig,
  fetchVideoStatus,
  generateCopy,
  generateImage,
  queueVideo,
  saveGeneratedPost,
} from "./content-studio-api";
import type { ContentBrief, GeneratedCopy, RenderStatus, StudioConfig } from "./types";

/** 화면 상단 4단계 표시. 각 단계의 상태는 draft / imageUrl / video 유무에서 파생된다. */
const STEP_NAMES = ["주제 입력", "생성", "검수", "배포"];

type StepState = "done" | "current" | "pending";

/** 진행 중인 작업. 스텝과 상태 배지를 함께 움직이기 위한 UI 전용 값이다. */
type BusyKind = "" | "copy" | "image" | "video";

/** 숏폼 폴링 주기와 최대 횟수. 경과 시간 표시가 이 값에서 파생되므로 함께 관리한다. */
const RENDER_POLL_INTERVAL_MS = 4_000;
const RENDER_MAX_POLLS = 45;

/** 우측 패널이 보여 줄 단계. 저장이 끝나면 publish로 넘어간다. */
type Phase = "empty" | "review" | "publish";

type ChannelAction = "copy-text" | "download-image" | "download-video";

type Channel = {
  id: string;
  name: string;
  note: string;
  spec: string;
  /** auto는 저장과 동시에 게시되는 자체 피드, manual은 파일을 받아 직접 올리는 채널. */
  mode: "auto" | "manual";
  actions: ChannelAction[];
  defaultSelected: boolean;
  /** 아직 제공하지 못하는 규격이면 사유를 적는다. */
  pending?: string;
};

const CHANNELS: Channel[] = [
  {
    id: "promhub",
    name: "자체 피드",
    note: "PromHub 홍보물 피드에 바로 올라갑니다",
    spec: "문구 + 이미지 + 영상",
    mode: "auto",
    actions: [],
    defaultSelected: true,
  },
  {
    id: "instagram-feed",
    name: "인스타그램 피드",
    note: "이미지를 내려받고 문구를 복사해 업로드",
    spec: "1080 × 1080 · JPG",
    mode: "manual",
    actions: ["download-image", "copy-text"],
    defaultSelected: true,
  },
  {
    id: "instagram-story",
    name: "인스타그램 스토리",
    note: "세로 규격 변환은 아직 준비 중이라 원본 이미지를 그대로 제공합니다",
    spec: "1080 × 1920 · JPG",
    mode: "manual",
    actions: ["download-image"],
    defaultSelected: false,
    pending: "규격 변환 준비 중",
  },
  {
    id: "shortform",
    name: "숏폼 (릴스 · 쇼츠)",
    note: "자막이 입혀진 완성본 영상",
    spec: "1080 × 1920 · MP4",
    mode: "manual",
    actions: ["download-video"],
    defaultSelected: true,
  },
];

const ACTION_LABELS: Record<ChannelAction, string> = {
  "copy-text": "문구 복사",
  "download-image": "이미지 내려받기",
  "download-video": "영상 내려받기",
};

/** Shotstack이 돌려주는 status 값을 진행 단계로 옮긴 목록. */
const RENDER_STAGES = [
  { id: "queued", name: "대기열 등록" },
  { id: "fetching", name: "소스 수집" },
  { id: "rendering", name: "장면 렌더링" },
  { id: "saving", name: "파일 저장" },
];

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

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
  for (let attempt = 0; attempt < RENDER_MAX_POLLS; attempt += 1) {
    if (current.status === "done" || current.status === "failed") return current;
    await new Promise<void>((resolve) => window.setTimeout(resolve, RENDER_POLL_INTERVAL_MS));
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

function stepMarkup(states: StepState[], backable: boolean): string {
  return STEP_NAMES.map((name, index) => {
    const label = backable && index === 2
      ? `<button class="studio-steps__name studio-steps__name--link" type="button" data-action="back-to-review">${escapeHtml(name)}</button>`
      : `<span class="studio-steps__name">${escapeHtml(name)}</span>`;
    return `
        <li class="studio-steps__item" data-state="${states[index] ?? "pending"}">
          <span class="studio-steps__mark">${String(index + 1).padStart(2, "0")}</span>
          ${label}
          <span class="studio-steps__line" aria-hidden="true"></span>
        </li>`;
  }).join("");
}

export function mountContentStudio(root: HTMLElement): void {
  root.innerHTML = `
    <section class="content-studio" aria-labelledby="studio-title">
      <header class="studio-head">
        <div class="studio-head__id">
          <h1 class="studio-head__title" id="studio-title">콘텐츠 스튜디오</h1>
          <p class="studio-head__topic">주제 하나로 문구 · 카드뉴스 · 숏폼까지</p>
        </div>
        <span class="studio-badge" data-kind="idle">IDLE · 시작 전</span>
      </header>

      <ol class="studio-steps"></ol>

      <div class="studio-body">
        <form class="brief-form">
          <p class="studio-eyebrow">01 · INPUT</p>
          <label class="field">
            <span>글 주제</span>
            <textarea name="topic" rows="3" required placeholder="예: 여름 밤바다 야시장 축제 홍보"></textarea>
          </label>
          <label class="field">
            <span>독자</span>
            <input name="audience" required value="브랜드의 잠재 고객" />
          </label>
          <div class="field-row">
            <label class="field">
              <span>채널</span>
              <select name="channel">
                <option>인스타그램</option>
                <option>블로그</option>
                <option>뉴스레터</option>
                <option>웹사이트</option>
              </select>
            </label>
            <label class="field">
              <span>말투</span>
              <select name="tone">
                <option>친근하고 설득력 있게</option>
                <option>전문적이고 신뢰감 있게</option>
                <option>재치 있고 경쾌하게</option>
                <option>간결하고 담백하게</option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>목표</span>
            <input name="goal" required value="관심과 행동 유도" />
          </label>
          <label class="field">
            <span>작성자</span>
            <input name="author" required value="PromHub AI" />
          </label>
          <p class="brief-form__divider" aria-hidden="true"></p>
          <button class="primary-action" type="submit">문구 만들기</button>
          <button class="ghost-action" type="button" data-action="regen-brief">수정 후 재생성</button>
          <p class="brief-form__hint">문구 → 카드뉴스 → 숏폼 순서로 진행됩니다</p>
          <p class="studio-status" hidden role="status"></p>
        </form>

        <section class="studio-output" aria-labelledby="draft-title">
          <div class="studio-output__head">
            <p class="studio-eyebrow studio-output__label">OUTPUT · 대기 중</p>
            <p class="studio-output__count">0 / 3 ASSETS</p>
          </div>

          <div class="studio-empty">
            <div class="studio-empty__slots">
              <div class="studio-slot studio-slot--square">
                <span class="studio-slot__box">1 : 1</span>
                <span class="studio-slot__name">카드뉴스 이미지</span>
              </div>
              <div class="studio-slot studio-slot--vertical">
                <span class="studio-slot__box">9 : 16</span>
                <span class="studio-slot__name">숏폼 영상</span>
              </div>
              <div class="studio-slot studio-slot--wide">
                <span class="studio-slot__box">16 : 7</span>
                <span class="studio-slot__name">배너 · 문구</span>
              </div>
            </div>
            <div class="studio-empty__note">
              <p class="studio-empty__title">주제를 입력하면 여기에 결과물이 만들어집니다</p>
              <p class="studio-empty__hint">문구는 즉시, 이미지는 약 30초, 숏폼은 최대 3분이 걸립니다</p>
            </div>
          </div>

          <div class="draft-panel" hidden>
            <p class="studio-eyebrow" id="draft-title">01 문구 · 편집 가능</p>
            <label class="field">
              <span>제목</span>
              <input class="draft-title" />
            </label>
            <label class="field">
              <span>본문</span>
              <textarea class="draft-content" rows="7"></textarea>
            </label>
            <div class="draft-tags">
              <span class="draft-tags__list"></span>
              <button class="draft-tags__add" type="button">+ 태그 추가</button>
              <input class="draft-tags__input" type="text" placeholder="태그 입력 후 Enter" hidden />
            </div>
            <p class="draft-tags__hint">태그를 ✕로 삭제하거나 추가할 수 있습니다. 저장 시 편집한 태그가 반영됩니다.</p>
            <details open>
              <summary>제작 프롬프트와 대본 · 편집 가능</summary>
              <div class="prompt-details">
                <div class="edit-block">
                  <div class="edit-block__head">
                    <span class="edit-block__label">카드뉴스 프롬프트</span>
                    <button class="edit-block__action" type="button" data-action="regen-prompt">수정 후 재생성</button>
                  </div>
                  <textarea class="draft-image-prompt" rows="3"></textarea>
                </div>
                <div class="edit-block">
                  <div class="edit-block__head">
                    <span class="edit-block__label">숏폼 대본</span>
                    <button class="edit-block__action" type="button" data-action="regen-script">수정 후 재렌더</button>
                  </div>
                  <textarea class="draft-script" rows="4"></textarea>
                </div>
                <p class="edit-block__hint">편집한 값은 저장에 반영됩니다. 이미 만들어진 이미지·영상은 그대로이며, 다시 만들려면 재생성이 필요합니다.</p>
              </div>
            </details>
            <div class="media-actions">
              <button type="button" data-action="image">카드뉴스 만들기</button>
              <button type="button" data-action="video" disabled>숏폼 만들기</button>
            </div>
            <div class="render-progress" hidden>
              <div class="render-progress__head">
                <p class="render-progress__title">Shotstack에서 영상을 렌더링하고 있습니다</p>
                <p class="render-progress__elapsed"></p>
              </div>
              <div class="render-progress__bar" aria-hidden="true"></div>
              <ul class="render-progress__stages"></ul>
            </div>
            <div class="media-preview" hidden>
              <div class="cut-grid"></div>
              <video class="generated-video" controls hidden></video>
            </div>
            <p class="media-status" hidden role="status"></p>
            <div class="studio-save">
              <p class="studio-save__note">저장하면 피드에 초안으로 등록됩니다.</p>
              <div class="studio-save__actions">
                <button class="feed-link" type="button" data-action="feed" hidden>홍보물 피드에서 확인하기 →</button>
                <button class="save-action" type="button" data-action="save" disabled>서버에 저장하기</button>
              </div>
            </div>
          </div>

          <div class="publish-panel" hidden>
            <div class="publish-panel__head">
              <p class="studio-eyebrow">04 · 배포</p>
              <button class="publish-panel__back" type="button" data-action="back-to-review">← 검수로 돌아가기</button>
            </div>

            <div class="publish-summary">
              <div class="publish-summary__text">
                <p class="studio-eyebrow">배포할 결과물</p>
                <p class="publish-summary__copy"></p>
                <div class="publish-summary__tags"></div>
              </div>
              <div class="publish-summary__thumbs"></div>
            </div>

            <div class="publish-channels__head">
              <p class="studio-eyebrow">채널 선택</p>
              <div class="publish-legend">
                <span class="publish-legend__item publish-legend__item--auto">즉시 게시</span>
                <span class="publish-legend__item">파일 준비됨 · 수동 업로드</span>
              </div>
            </div>
            <div class="publish-channels"></div>
            <p class="publish-note"></p>
            <div class="publish-actions"></div>
          </div>
        </section>
      </div>

      <details class="provider-panel">
        <summary class="provider-panel__summary">
          <span class="provider-panel__label">PROVIDER STATUS</span>
          <span class="provider-panel__count">확인 중…</span>
        </summary>
        <div class="provider-grid" aria-label="기본 AI 구성">
          <p class="provider-grid__loading">AI 구성을 확인하는 중입니다.</p>
        </div>
      </details>
    </section>`;

  const providerGrid = root.querySelector<HTMLElement>(".provider-grid");
  const providerPanel = root.querySelector<HTMLDetailsElement>(".provider-panel");
  const providerCount = root.querySelector<HTMLElement>(".provider-panel__count");
  const form = root.querySelector<HTMLFormElement>(".brief-form");
  const formStatus = root.querySelector<HTMLElement>(".studio-status");
  const draftPanel = root.querySelector<HTMLElement>(".draft-panel");
  const emptyPanel = root.querySelector<HTMLElement>(".studio-empty");
  const outputLabel = root.querySelector<HTMLElement>(".studio-output__label");
  const outputCount = root.querySelector<HTMLElement>(".studio-output__count");
  const headTopic = root.querySelector<HTMLElement>(".studio-head__topic");
  const badge = root.querySelector<HTMLElement>(".studio-badge");
  const stepItems = Array.from(root.querySelectorAll<HTMLElement>(".studio-steps__item"));
  const titleInput = root.querySelector<HTMLInputElement>(".draft-title");
  const contentInput = root.querySelector<HTMLTextAreaElement>(".draft-content");
  const mediaStatus = root.querySelector<HTMLElement>(".media-status");
  const mediaPreview = root.querySelector<HTMLElement>(".media-preview");
  const videoElement = root.querySelector<HTMLVideoElement>(".generated-video");
  const imageButton = root.querySelector<HTMLButtonElement>('[data-action="image"]');
  const videoButton = root.querySelector<HTMLButtonElement>('[data-action="video"]');
  const saveButton = root.querySelector<HTMLButtonElement>('[data-action="save"]');
  const feedLink = root.querySelector<HTMLButtonElement>('[data-action="feed"]');
  const tagList = root.querySelector<HTMLElement>(".draft-tags__list");
  const tagAdd = root.querySelector<HTMLButtonElement>(".draft-tags__add");
  const tagInput = root.querySelector<HTMLInputElement>(".draft-tags__input");
  const renderPanel = root.querySelector<HTMLElement>(".render-progress");
  const renderElapsed = root.querySelector<HTMLElement>(".render-progress__elapsed");
  const renderStages = root.querySelector<HTMLElement>(".render-progress__stages");
  const stepsList = root.querySelector<HTMLElement>(".studio-steps");
  const promptInput = root.querySelector<HTMLTextAreaElement>(".draft-image-prompt");
  const scriptInput = root.querySelector<HTMLTextAreaElement>(".draft-script");
  const cutGrid = root.querySelector<HTMLElement>(".cut-grid");
  const publishPanel = root.querySelector<HTMLElement>(".publish-panel");
  const publishCopy = root.querySelector<HTMLElement>(".publish-summary__copy");
  const publishTags = root.querySelector<HTMLElement>(".publish-summary__tags");
  const publishThumbs = root.querySelector<HTMLElement>(".publish-summary__thumbs");
  const publishChannels = root.querySelector<HTMLElement>(".publish-channels");
  const publishNote = root.querySelector<HTMLElement>(".publish-note");
  const publishActions = root.querySelector<HTMLElement>(".publish-actions");

  if (!providerGrid || !providerPanel || !providerCount || !form || !formStatus || !draftPanel
    || !emptyPanel || !outputLabel || !outputCount || !headTopic || !badge || !titleInput
    || !contentInput || !mediaStatus || !mediaPreview || !videoElement
    || !imageButton || !videoButton || !saveButton || !feedLink || !tagList || !tagAdd
    || !tagInput || !renderPanel || !renderElapsed || !renderStages || !stepsList
    || !promptInput || !scriptInput || !cutGrid || !publishPanel || !publishCopy
    || !publishTags || !publishThumbs || !publishChannels || !publishNote || !publishActions) {
    throw new Error("콘텐츠 스튜디오 화면을 초기화하지 못했습니다.");
  }

  let brief: ContentBrief | undefined;
  let draft: GeneratedCopy | undefined;
  let imageUrl: string | undefined;
  let shotstackImageUrl: string | undefined;
  let video: RenderStatus | undefined;
  let config: StudioConfig | undefined;
  let busy: BusyKind = "";
  let saved = false;
  /** 편집 가능한 해시태그. 초안 생성 시 AI 원본으로 초기화하고 저장 시 이 값을 보낸다. */
  let tags: string[] = [];
  /** 카드뉴스 컷. 서버가 여러 장을 주면 그대로 늘어난다. */
  let cuts: string[] = [];
  let phase: Phase = "empty";
  let published = false;
  const selected = new Set(CHANNELS.filter((channel) => channel.defaultSelected).map((channel) => channel.id));

  /**
   * 백엔드 API가 준비되면 이 함수들의 본문만 교체하면 된다.
   * 지금은 호출 지점만 만들어 두고 안내만 띄운다.
   */
  const notReady = (element: HTMLElement, label: string): void => {
    setStatus(element, `${label} 기능은 준비 중입니다. 백엔드 연동 후 사용할 수 있습니다.`);
  };
  const regenerateCut = (index: number): void => notReady(mediaStatus, `${index + 1}번 컷 재생성`);
  const uploadCut = (index: number): void => notReady(mediaStatus, `${index + 1}번 컷 이미지 교체`);
  const regenerateFromPrompt = (): void => notReady(mediaStatus, "프롬프트 수정 후 재생성");
  const rerenderFromScript = (): void => notReady(mediaStatus, "대본 수정 후 재렌더");
  const regenerateFromBrief = (): void => notReady(formStatus, "입력 수정 후 재생성");

  const copyToClipboard = async (text: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(mediaStatus, `${label}를 클립보드에 복사했습니다.`, "success");
    } catch {
      setStatus(mediaStatus, "클립보드 복사를 사용할 수 없는 환경입니다.", "error");
    }
  };

  /** 컷 단위 반복 렌더. 응답이 1건이면 1개만 그리고 CUT 라벨도 생략한다. */
  const renderCuts = (applySrc = true): void => {
    cutGrid.innerHTML = cuts.map((url, index) => `
      <figure class="cut">
        <img class="cut__image" alt="카드뉴스 ${index + 1}번째 컷"${applySrc ? ` src="${escapeHtml(url)}"` : ""} />
        <figcaption class="cut__meta">
          ${cuts.length > 1 ? `<span class="cut__label">CUT ${String(index + 1).padStart(2, "0")}</span>` : ""}
          <span class="cut__actions">
            <button class="cut__action" type="button" data-cut-action="regenerate" data-cut-index="${index}">재생성</button>
            <button class="cut__action" type="button" data-cut-action="upload" data-cut-index="${index}">업로드</button>
          </span>
        </figcaption>
      </figure>`).join("");
  };

  const channelAction = (channel: Channel, action: ChannelAction): string => {
    const label = ACTION_LABELS[action];
    if (action === "copy-text") {
      return `<button class="channel-row__action" type="button" data-copy="${escapeHtml(channel.id)}">${escapeHtml(label)}</button>`;
    }
    const url = action === "download-video" ? video?.url : cuts[0];
    if (!url) return `<span class="channel-row__action channel-row__action--off">파일 없음</span>`;
    return `<a class="channel-row__action" href="${escapeHtml(url)}" download target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`;
  };

  const renderChannels = (): void => {
    publishChannels.innerHTML = CHANNELS.map((channel) => {
      const isOn = selected.has(channel.id);
      const right = published
        ? `<span class="channel-row__result">${channel.mode === "auto" ? "게시 완료" : isOn ? "다운로드 준비됨 ↓" : ""}${channel.mode !== "auto" && !isOn ? `<button class="channel-row__action" type="button" data-prepare="${escapeHtml(channel.id)}">지금 준비하기</button>` : ""}</span>`
        : `<span class="channel-row__actions">${channel.actions.map((action) => channelAction(channel, action)).join("")}</span>`;
      const mark = published
        ? `<span class="channel-row__mark" data-done="${channel.mode === "auto" || isOn}">${channel.mode === "auto" ? "✓" : isOn ? "↓" : ""}</span>`
        : `<input class="channel-row__check" type="checkbox" id="channel-${escapeHtml(channel.id)}" data-channel="${escapeHtml(channel.id)}"${isOn ? " checked" : ""} />`;

      return `
        <div class="channel-row" data-mode="${channel.mode}" data-selected="${isOn}">
          ${mark}
          <span class="channel-row__body">
            <span class="channel-row__title">
              <label class="channel-row__name" for="channel-${escapeHtml(channel.id)}">${escapeHtml(channel.name)}</label>
              <span class="channel-row__badge" data-mode="${channel.mode}">${channel.mode === "auto" ? "즉시 게시" : "파일 준비됨"}</span>
              ${channel.pending ? `<span class="channel-row__pending">${escapeHtml(channel.pending)}</span>` : ""}
            </span>
            <span class="channel-row__note">${escapeHtml(channel.note)}</span>
          </span>
          <span class="channel-row__spec">${escapeHtml(channel.spec)}</span>
          ${right}
        </div>`;
    }).join("");
  };

  const renderPublish = (): void => {
    publishCopy.textContent = contentInput.value.trim() || draft?.content || "";
    publishTags.innerHTML = tags.map((tag) => `<span class="draft-tags__chip draft-tags__chip--plain">${escapeHtml(tag)}</span>`).join("");
    publishThumbs.innerHTML = [
      ...cuts.map((url, index) => `<span class="publish-thumb"><img src="${escapeHtml(url)}" alt="카드뉴스 ${index + 1}번째 컷" /></span>`),
      video?.url ? `<span class="publish-thumb publish-thumb--video"><video src="${escapeHtml(video.url)}" preload="metadata" muted playsinline></video></span>` : "",
    ].join("");

    renderChannels();

    const manualCount = CHANNELS.filter((channel) => channel.mode === "manual" && selected.has(channel.id)).length;
    publishNote.textContent = published
      ? `자체 피드 게시 완료 · 파일 ${manualCount}벌 준비됨. 내려받기는 새 탭에서 열립니다.`
      : `${selected.size}개 채널 선택됨 · 자체 피드만 자동 게시되고 나머지는 파일로 준비됩니다.`;

    publishActions.innerHTML = published
      ? `<button class="feed-link" type="button" data-action="feed">홍보물 피드에서 확인하기 →</button>
         <button class="save-action" type="button" data-action="restart">새 홍보물 만들기</button>`
      : `<button class="save-action" type="button" data-action="publish">선택한 채널로 배포</button>`;
  };

  const renderTags = (): void => {
    tagList.innerHTML = tags.map((tag, index) => `
      <span class="draft-tags__chip">${escapeHtml(tag)}<button class="draft-tags__remove" type="button" data-tag-index="${index}" aria-label="${escapeHtml(tag)} 삭제">✕</button></span>`).join("");
  };

  const commitTag = (): void => {
    const raw = tagInput.value.trim().replace(/^#+/, "").replace(/\s+/g, "");
    tagInput.value = "";
    if (!raw) return;
    const tag = `#${raw}`;
    if (tags.includes(tag)) return;
    tags.push(tag);
    renderTags();
  };

  tagList.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const button = target?.closest<HTMLElement>(".draft-tags__remove");
    if (!button) return;
    const index = Number(button.dataset.tagIndex);
    if (!Number.isInteger(index)) return;
    tags.splice(index, 1);
    renderTags();
  });

  tagAdd.addEventListener("click", () => {
    tagInput.hidden = false;
    tagInput.focus();
  });

  tagInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      tagInput.value = "";
      tagInput.hidden = true;
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitTag();
  });

  tagInput.addEventListener("blur", () => {
    commitTag();
    tagInput.hidden = true;
  });

  /** 폴링 횟수로 경과 시간을 계산하고 status를 진행 단계로 옮긴다. */
  const renderProgress = (status: string, polls: number): void => {
    const elapsed = Math.max(0, (polls - 1) * (RENDER_POLL_INTERVAL_MS / 1_000));
    const limit = RENDER_MAX_POLLS * (RENDER_POLL_INTERVAL_MS / 1_000);
    renderElapsed.textContent = `경과 ${formatClock(elapsed)} / 최대 ${formatClock(limit)}`;

    const index = RENDER_STAGES.findIndex((stage) => stage.id === status);
    renderStages.innerHTML = RENDER_STAGES.map((stage, order) => {
      const state = status === "done" ? "done"
        : index < 0 ? (order === 0 ? "active" : "pending")
          : order < index ? "done" : order === index ? "active" : "pending";
      return `<li class="render-progress__stage" data-state="${state}">${escapeHtml(stage.name)}</li>`;
    }).join("");
  };

  const stepStates = (): StepState[] => {
    if (phase === "publish") return ["done", "done", "done", "current"];
    if (saved) return ["done", "done", "done", "current"];
    if (!draft) return busy ? ["done", "current", "pending", "pending"] : ["current", "pending", "pending", "pending"];
    if (busy) return ["done", "current", "pending", "pending"];
    return ["done", "done", "current", "pending"];
  };

  const badgeState = (): { text: string; kind: string } => {
    if (busy === "copy") return { text: "GENERATING · 문구", kind: "busy" };
    if (busy === "image") return { text: "GENERATING · 카드뉴스", kind: "busy" };
    if (busy === "video") return { text: "RENDERING · 숏폼", kind: "busy" };
    if (published) return { text: "PUBLISHED · 배포 완료", kind: "saved" };
    if (saved) return { text: "SAVED · 피드 등록됨", kind: "saved" };
    if (!draft) return { text: "IDLE · 시작 전", kind: "idle" };
    if (imageUrl && video?.url) return { text: "READY · 저장 안 됨", kind: "ready" };
    return { text: "DRAFT · 저장 안 됨", kind: "draft" };
  };

  /** 화면 상단 표시와 결과 영역 메타를 현재 상태에 맞춰 다시 그린다. */
  const syncState = (): void => {
    stepStates().forEach((state, index) => {
      const item = stepItems[index];
      if (item) item.dataset.state = state;
    });

    const { text, kind } = badgeState();
    badge.textContent = text;
    badge.dataset.kind = kind;

    const assets = [draft, imageUrl, video?.url].filter(Boolean).length;
    outputLabel.textContent = assets === 0 ? "OUTPUT · 대기 중" : `OUTPUT · ${assets} / 3 완료`;
    outputCount.textContent = `${assets} / 3 ASSETS`;

    stepsList.innerHTML = stepMarkup(stepStates(), phase === "publish");
    emptyPanel.hidden = phase !== "empty";
    draftPanel.hidden = phase !== "review";
    publishPanel.hidden = phase !== "publish";
    renderPanel.hidden = busy !== "video";
    saveButton.disabled = !draft || busy === "video";
    if (phase === "publish") renderPublish();
  };

  void fetchStudioConfig()
    .then((loadedConfig) => {
      config = loadedConfig;
      renderProviderConfig(providerGrid, loadedConfig);
      const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submitButton) submitButton.disabled = !loadedConfig.copywriting.ready;

      const ready = [loadedConfig.copywriting.ready, loadedConfig.cardNews.ready, loadedConfig.shortForm.ready]
        .filter(Boolean).length;
      providerCount.textContent = ready === 3 ? "3개 연결됨" : `${ready} / 3 연결됨 · 설정이 필요합니다`;
      if (ready < 3) {
        providerPanel.classList.add("provider-panel--warn");
        providerPanel.open = true;
      }
    })
    .catch((error) => {
      providerGrid.textContent = errorMessage(error);
      providerGrid.classList.add("provider-grid--error");
      providerCount.textContent = "연결 확인 실패";
      providerPanel.classList.add("provider-panel--warn");
      providerPanel.open = true;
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
    busy = "copy";
    saved = false;
    syncState();
    setStatus(formStatus, "Gemini가 문구와 제작 대본을 작성하고 있습니다.");
    try {
      draft = await generateCopy(brief);
      imageUrl = undefined;
      shotstackImageUrl = undefined;
      video = undefined;
      titleInput.value = draft.title;
      contentInput.value = draft.content;
      headTopic.textContent = brief.topic;
      tags = [...draft.hashtags];
      renderTags();
      tagInput.hidden = true;
      promptInput.value = draft.cardNewsPrompt;
      scriptInput.value = draft.shortFormScript;
      cuts = [];
      renderCuts();
      phase = "review";
      published = false;
      // 새 초안이므로 앞선 초안의 카드뉴스·숏폼 결과를 화면에서 모두 지운다.
      mediaPreview.hidden = true;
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
      busy = "";
      syncState();
    }
  });

  imageButton.addEventListener("click", async () => {
    if (!draft) return;
    imageButton.disabled = true;
    busy = "image";
    syncState();
    setStatus(mediaStatus, "Pollinations.ai가 카드뉴스 이미지를 만들고 있습니다.");
    try {
      const generated = await generateImage(draft.cardNewsPrompt);
      imageUrl = generated.url;
      shotstackImageUrl = generated.sourceUrl;
      mediaPreview.hidden = false;
      cuts = [generated.url];
      renderCuts(false);
      const target = cutGrid.querySelector<HTMLImageElement>(".cut__image");
      if (target) await displayGeneratedImage(target, generated.url);
      videoButton.disabled = !(config?.shortForm.ready ?? true);
      setStatus(mediaStatus, "카드뉴스 이미지가 완성되었습니다.", "success");
    } catch (error) {
      setStatus(mediaStatus, errorMessage(error), "error");
    } finally {
      imageButton.disabled = !(config?.cardNews.ready ?? true);
      busy = "";
      syncState();
    }
  });

  videoButton.addEventListener("click", async () => {
    if (!draft || !shotstackImageUrl) return;
    videoButton.disabled = true;
    busy = "video";
    syncState();
    setStatus(mediaStatus, "Shotstack 렌더를 요청하고 있습니다.");
    try {
      const queued = await queueVideo({
        title: titleInput.value.trim() || draft.title,
        script: draft.shortFormScript,
        imageUrl: shotstackImageUrl,
      });
      let polls = 0;
      renderProgress(queued.status, 1);
      video = await waitForVideo(queued, (status) => {
        video = status;
        polls += 1;
        renderProgress(status.status, polls);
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
      busy = "";
      syncState();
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
          cardNewsPrompt: promptInput.value.trim() || draft.cardNewsPrompt,
          shortFormScript: scriptInput.value.trim() || draft.shortFormScript,
          hashtags: tags,
        },
        media: {
          ...(imageUrl ? { cardNewsImageUrl: imageUrl } : {}),
          ...(video?.url ? { shortFormVideoUrl: video.url } : {}),
          ...(video?.id ? { shotstackRenderId: video.id } : {}),
        },
      });
      setStatus(mediaStatus, "서버에 저장했습니다. 홍보물 피드 화면에서 확인할 수 있습니다.", "success");
      feedLink.hidden = false;
      saved = true;
      phase = "publish";
      window.dispatchEvent(new CustomEvent("promhub:post-saved"));
    } catch (error) {
      setStatus(mediaStatus, errorMessage(error), "error");
    } finally {
      saveButton.disabled = false;
      syncState();
    }
  });

  const resetStudio = (): void => {
    brief = undefined;
    draft = undefined;
    imageUrl = undefined;
    shotstackImageUrl = undefined;
    video = undefined;
    cuts = [];
    tags = [];
    saved = false;
    published = false;
    phase = "empty";
    form.reset();
    titleInput.value = "";
    contentInput.value = "";
    promptInput.value = "";
    scriptInput.value = "";
    renderCuts();
    renderTags();
    videoElement.removeAttribute("src");
    videoElement.load();
    videoElement.hidden = true;
    mediaPreview.hidden = true;
    mediaStatus.hidden = true;
    formStatus.hidden = true;
    feedLink.hidden = true;
    tagInput.hidden = true;
    videoButton.disabled = true;
    imageButton.disabled = !(config?.cardNews.ready ?? true);
    headTopic.textContent = "주제 하나로 문구 · 카드뉴스 · 숏폼까지";
    syncState();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    const cutButton = target.closest<HTMLElement>("[data-cut-action]");
    if (cutButton) {
      const index = Number(cutButton.dataset.cutIndex);
      if (cutButton.dataset.cutAction === "regenerate") regenerateCut(index);
      else uploadCut(index);
      return;
    }

    const copyButton = target.closest<HTMLElement>("[data-copy]");
    if (copyButton) {
      void copyToClipboard(contentInput.value.trim() || draft?.content || "", "문구");
      return;
    }

    const prepareButton = target.closest<HTMLElement>("[data-prepare]");
    if (prepareButton) {
      const id = prepareButton.dataset.prepare;
      if (id) selected.add(id);
      renderPublish();
      return;
    }

    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "back-to-review") {
      phase = "review";
      published = false;
      syncState();
      draftPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (action === "publish") {
      published = true;
      renderPublish();
      syncState();
      setStatus(mediaStatus, "자체 피드에 게시했습니다. 나머지 채널은 파일로 준비되었습니다.", "success");
    } else if (action === "restart") {
      resetStudio();
    } else if (action === "regen-prompt") {
      regenerateFromPrompt();
    } else if (action === "regen-script") {
      rerenderFromScript();
    } else if (action === "regen-brief") {
      regenerateFromBrief();
    }
  });

  publishChannels.addEventListener("change", (event) => {
    const target = event.target instanceof HTMLInputElement ? event.target : undefined;
    const id = target?.dataset.channel;
    if (!id) return;
    if (target.checked) selected.add(id);
    else selected.delete(id);
    renderPublish();
  });

  syncState();
}
