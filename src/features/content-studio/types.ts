export type CopyProvider = "gemini" | "openai" | "anthropic";

export type CardNewsProvider = "pollinations" | "openai" | "gemini";

export type CardNewsEditorOpenInput = {
  cutIndex: number;
  imageUrl: string;
  guides: Array<{
    id: string;
    label: string;
    width: number;
    height: number;
    position: number;
  }>;
};

export type CardNewsEditorSaveInput = {
  cutIndex: number;
  image: string;
};

export type CardNewsEditorCropChangeInput = {
  cutIndex: number;
  guideId: string;
  position: number;
};

export type CardNewsEditorController = {
  open(input: CardNewsEditorOpenInput): Promise<void>;
  close(): void;
};

export type ContentBrief = {
  topic: string;
  audience: string;
  /**
   * 담당자의 지자체. 사진 없이 주제만 적었을 때 서버가 **그 이름을 어느 지역에서 찾을지**
   * 가리는 데만 쓴다 — 없으면 안 찾는다(이름만으로 찾으면 엉뚱한 곳이 걸린다).
   */
  region?: string;
  /**
   * 담당자가 직접 적어 넣은 사실. 관광정보 DB 에 없는 곳(「신창동유적지」처럼)을
   * 다룰 유일한 근거다 — 서버가 이것을 공식 설명보다 먼저 따르게 시킨다.
   */
  knownFacts?: string;
  tone: string;
  goal: string;
  provider: CopyProvider;
  sourcePhoto?: {
    title: string;
    location: string;
    provider: string;
  };
};

export type GeneratedCopy = {
  title: string;
  content: string;
  hashtags: string[];
  cardNewsPrompt: string;
  /** 같은 장면을 한국어로 옮긴 것. 화면에 보이고 고치는 값이다 — 그림 AI 에는 영어를 보낸다. */
  cardNewsPromptKo: string;
  shortFormScript: string;
  provider: CopyProvider;
  model: string;
  /** 서버가 근거를 댔는지. 화면이 이걸 보고 사실 확인 안내를 띄운다. */
  grounding?: { grounded: string[]; missing: string[]; knownFacts: boolean };
};

export type ProviderStatus = { id: string; provider: string; model: string; ready: boolean };

export type DetectedModel = { id: string; label: string };

export type ModelLookupResult = { provider: CopyProvider | CardNewsProvider; models: DetectedModel[] };

export type StudioConfig = {
  copywriting: ProviderStatus[];
  cardNews: ProviderStatus[];
  /** size는 렌더 출력 규격. 브라우저가 이 규격으로 미리 잘라야 렌더가 다시 자르지 않는다. */
  shortForm: {
    provider: string;
    environment: string;
    ready: boolean;
    size?: { width: number; height: number };
  };
};

export type GeneratedImage = {
  url: string;
  sourceUrl: string;
  provider: CardNewsProvider;
  model: string;
};

export type RenderStatus = {
  id: string;
  status: string;
  url?: string;
  error?: string;
};

export type PublishResult = {
  channel: string;
  platform: "instagram" | "youtube" | "facebook" | "x" | "promhub" | "manual";
  status: "published" | "failed" | "manual";
  message: string;
  remoteId?: string;
  remoteUrl?: string;
};

export type PublishResponse = {
  publishedAt: string;
  results: PublishResult[];
};

export type StudioPhotoSelection = {
  title: string;
  region: string;
  imageUrl: string;
  provider: string;
};

export type PostImageSource = {
  kind: "tourism-api" | "ai-generated";
  provider: string;
  title?: string;
  location?: string;
};
