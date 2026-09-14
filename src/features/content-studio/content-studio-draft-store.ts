import type {
  ContentBrief,
  CopyProvider,
  PostImageSource,
  RenderStatus,
  StudioDraftSnapshot,
  StudioPhotoSelection,
} from "./types";

const DRAFT_KEY_PREFIX = "promhub:content-studio-draft:v1";
const MAX_TEXT_LENGTH = 20_000;
const MAX_ITEMS = 10;
const MAX_TEXT_ITEMS = 100;

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function draftKey(ownerId: string): string {
  return `${DRAFT_KEY_PREFIX}:${ownerId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown, maximum = MAX_TEXT_LENGTH): value is string {
  return typeof value === "string" && value.length <= maximum;
}

function isOptionalText(value: unknown, maximum = MAX_TEXT_LENGTH): value is string | undefined {
  return value === undefined || isText(value, maximum);
}

function isCopyProvider(value: unknown): value is CopyProvider {
  return value === "gemini" || value === "openai" || value === "anthropic";
}

function isStringArray(value: unknown, maximum = MAX_TEXT_ITEMS): value is string[] {
  return Array.isArray(value) && value.length <= maximum && value.every((item) => isText(item, 500));
}

function isPhoto(value: unknown): value is StudioPhotoSelection {
  return isRecord(value)
    && isText(value.title, 500)
    && isText(value.region, 500)
    && isText(value.imageUrl, 4_000)
    && isText(value.provider, 500);
}

function isImageSource(value: unknown): value is PostImageSource {
  return isRecord(value)
    && (value.kind === "tourism-api" || value.kind === "ai-generated")
    && isText(value.provider, 500)
    && isOptionalText(value.title, 500)
    && isOptionalText(value.location, 500);
}

function isBrief(value: unknown): value is ContentBrief {
  if (!isRecord(value)) return false;
  const source = value.sourcePhoto;
  return isText(value.topic)
    && isText(value.audience, 500)
    && isOptionalText(value.region, 500)
    && isOptionalText(value.knownFacts)
    && isText(value.tone, 500)
    && isText(value.goal, 500)
    && isCopyProvider(value.provider)
    && (source === undefined || (isRecord(source)
      && isText(source.title, 500)
      && isText(source.location, 500)
      && isText(source.provider, 500)));
}

function isGeneratedCopy(value: unknown): value is StudioDraftSnapshot["draft"] {
  if (!isRecord(value)) return false;
  const grounding = value.grounding;
  return isText(value.title)
    && isText(value.content)
    && isStringArray(value.hashtags)
    && isText(value.cardNewsPrompt)
    && isText(value.cardNewsPromptKo)
    // 예전 저장본의 숏폼 대본은 읽을 수만 있게 두고 새 저장 형식에서는 쓰지 않는다.
    && isOptionalText(value.shortFormScript)
    && isCopyProvider(value.provider)
    && isText(value.model, 500)
    && (grounding === undefined || (isRecord(grounding)
      && isStringArray(grounding.grounded)
      && isStringArray(grounding.missing)
      && typeof grounding.knownFacts === "boolean"));
}

function isRenderStatus(value: unknown): value is RenderStatus {
  return isRecord(value)
    && isText(value.id, 500)
    && isText(value.status, 500)
    && isOptionalText(value.url, 4_000)
    && isOptionalText(value.error);
}

function isStudioDraftSnapshot(value: unknown): value is StudioDraftSnapshot {
  if (!isRecord(value)) return false;
  return value.version === 1
    && typeof value.savedAt === "number"
    && Number.isFinite(value.savedAt)
    && isBrief(value.brief)
    && isGeneratedCopy(value.draft)
    && isRecord(value.editor)
    && isText(value.editor.title)
    && isText(value.editor.content)
    && isText(value.editor.cardNewsPrompt)
    && isOptionalText(value.editor.shortFormScript)
    && isStringArray(value.editor.tags)
    && isText(value.author, 500)
    && isText(value.factSource, 2_000)
    && Array.isArray(value.selectedPhotos)
    && value.selectedPhotos.length <= MAX_ITEMS
    && value.selectedPhotos.every(isPhoto)
    && Array.isArray(value.cuts)
    && value.cuts.length <= MAX_ITEMS
    && value.cuts.every((cut) => isRecord(cut) && isText(cut.url, 4_000) && isImageSource(cut.source))
    && isOptionalText(value.imageUrl, 4_000)
    && isOptionalText(value.shotstackImageUrl, 4_000)
    && (value.imageSource === undefined || isImageSource(value.imageSource))
    && (value.video === undefined || isRenderStatus(value.video))
    && (value.videoPicks === undefined || (Array.isArray(value.videoPicks)
      && value.videoPicks.length <= MAX_ITEMS
      && value.videoPicks.every((index) => Number.isInteger(index) && index >= 0 && index < MAX_ITEMS)))
    && typeof value.imageCount === "number"
    && Number.isInteger(value.imageCount)
    && value.imageCount >= 1
    && value.imageCount <= MAX_ITEMS;
}

export function loadStudioDraft(ownerId: string, storage: DraftStorage = window.localStorage): StudioDraftSnapshot | undefined {
  if (!ownerId) return undefined;
  try {
    const raw = storage.getItem(draftKey(ownerId));
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    return isStudioDraftSnapshot(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function saveStudioDraft(
  ownerId: string,
  draft: StudioDraftSnapshot,
  storage: DraftStorage = window.localStorage,
): boolean {
  if (!ownerId || !isStudioDraftSnapshot(draft)) return false;
  try {
    storage.setItem(draftKey(ownerId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function removeStudioDraft(ownerId: string, storage: DraftStorage = window.localStorage): void {
  if (!ownerId) return;
  try {
    storage.removeItem(draftKey(ownerId));
  } catch {
    // 저장소를 쓸 수 없는 브라우저에서는 현재 페이지의 작업 상태만 초기화한다.
  }
}
