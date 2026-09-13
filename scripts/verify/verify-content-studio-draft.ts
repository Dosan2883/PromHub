import assert from "node:assert/strict";
import { loadStudioDraft, removeStudioDraft, saveStudioDraft } from "../../src/features/content-studio/content-studio-draft-store.ts";
import type { StudioDraftSnapshot } from "../../src/features/content-studio/types.ts";

const values = new Map<string, string>();
const storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => { values.set(key, value); },
  removeItem: (key) => { values.delete(key); },
};

const draft: StudioDraftSnapshot = {
  version: 1,
  savedAt: 1_789_200_000_000,
  brief: { topic: "가을 바다", audience: "혼자", tone: "간결하고 담백하게", goal: "방문하고 싶게 만들기", provider: "openai" },
  draft: {
    title: "가을 바다",
    content: "초안 본문",
    hashtags: ["#가을바다"],
    cardNewsPrompt: "autumn sea",
    cardNewsPromptKo: "가을 바다",
    shortFormScript: "바다를 만나 보세요.",
    provider: "openai",
    model: "test-model",
  },
  editor: {
    title: "편집한 제목",
    content: "편집한 본문",
    cardNewsPrompt: "편집한 프롬프트",
    shortFormScript: "편집한 대본",
    tags: ["#편집"],
  },
  author: "관광 담당자",
  factSource: "관광공사",
  selectedPhotos: [],
  cuts: [],
  imageCount: 3,
};

assert.equal(saveStudioDraft("user-a", draft, storage), true);
assert.deepEqual(loadStudioDraft("user-a", storage), draft);
assert.equal(loadStudioDraft("user-b", storage), undefined, "계정마다 임시저장본을 분리한다");

storage.setItem("promhub:content-studio-draft:v1:broken", "{not-json");
assert.equal(loadStudioDraft("broken", storage), undefined, "깨진 JSON은 없는 임시저장본으로 본다");

storage.setItem("promhub:content-studio-draft:v1:wrong-version", JSON.stringify({ ...draft, version: 2 }));
assert.equal(loadStudioDraft("wrong-version", storage), undefined, "다른 버전의 저장 형식은 복원하지 않는다");

removeStudioDraft("user-a", storage);
assert.equal(loadStudioDraft("user-a", storage), undefined);

console.log("콘텐츠 스튜디오 임시저장 검사 통과");
