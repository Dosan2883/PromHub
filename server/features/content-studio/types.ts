export type CopyProvider = "gemini" | "openai" | "anthropic";

export type CardNewsProvider = "pollinations" | "openai" | "gemini";

export type ContentBrief = {
  topic: string;
  audience: string;
  /**
   * 담당자의 지자체("전남광주통합특별시 광산구"). 사진 없이 주제만 적었을 때
   * **그 이름을 어느 지역에서 찾을지** 가리는 데만 쓴다 — 없으면 안 찾는다.
   * ⚠️ 이름만으로 찾으면 엉뚱한 곳이 걸린다. 실측: 「무등산」 → 강남의 같은 이름 고깃집.
   */
  region?: string;
  /**
   * 담당자가 직접 적어 넣은 사실.
   *
   * ⚠️ 관광정보 DB 에 없는 곳을 다룰 **유일한 길**이다 — 「신창동유적지」처럼 이름이
   *    안 잡히는 장소가 실제로 있고, 그때는 AI 에게 줄 근거가 이것뿐이다.
   * ⚠️ 바깥에서 온 글이 아니라 **사람이 쓴 글**이지만, 그 안의 지시문은 따르지 않게
   *    못 박는다(placeOverviews 와 같은 취급).
   */
  knownFacts?: string;
  /** 관광공사가 쓴 공식 설명. 서버가 채운다 — 화면이 보내는 값이 아니다. */
  placeOverviews?: Array<{ title: string; overview: string }>;
  tone: string;
  goal: string;
  provider: CopyProvider;
  sourcePhoto?: {
    title: string;
    location: string;
    provider: string;
    /** 함께 담은 나머지 사진. 여러 곳을 담았는데 첫 곳만 알리면 글과 사진이 어긋난다. */
    others?: { title: string; location: string }[];
  };
};

/**
 * 문구를 만들 때 **근거가 있었는지**. 모델이 준 값이 아니라 서버가 아는 사실이다.
 * 화면은 이걸 보고 「확인된 정보가 없으니 사실 확인이 필요하다」를 담당자에게 알린다.
 */
export type CopyGrounding = {
  /** 관광공사 공식 설명을 찾은 이름 */
  grounded: string[];
  /** 못 찾은 이름 — 이게 비어 있지 않으면 지어냈을 수 있다 */
  missing: string[];
  /** 담당자가 사실을 직접 적어 넣었는가 */
  knownFacts: boolean;
};

export type GeneratedCopy = {
  title: string;
  content: string;
  hashtags: string[];
  cardNewsPrompt: string;
  /** 같은 장면을 한국어로 옮긴 것. 화면에 보이고 고치는 값이다 — 그림 AI 에는 영어를 보낸다. */
  cardNewsPromptKo: string;
  provider: CopyProvider;
  model: string;
  grounding?: CopyGrounding;
};

export type GeneratedPostDetails = {
  provider: CopyProvider;
  model: string;
  topic: string;
  cardNewsPrompt: string;
  /** 예전 게시물 호환용. 새 홍보물은 완성된 숏폼 파일만 저장한다. */
  shortFormScript?: string;
  hashtags: string[];
  sourcePhoto?: ContentBrief["sourcePhoto"];
};

export type PostImageSource = {
  kind: "tourism-api" | "ai-generated";
  provider: string;
  title?: string;
  location?: string;
};

export type PostMedia = {
  cardNewsImageUrl?: string;
  cardNewsImageUrls?: string[];
  shortFormVideoUrl?: string;
  shotstackRenderId?: string;
  imageSource?: PostImageSource;
};

export type ShotstackRenderStatus = {
  id: string;
  status: string;
  url?: string;
  error?: string;
};

export function isGeneratedPostDetails(value: unknown): value is GeneratedPostDetails {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const sourcePhoto = candidate.sourcePhoto as Record<string, unknown> | undefined;
  const hasValidSourcePhoto = sourcePhoto === undefined || (
    sourcePhoto !== null
    && typeof sourcePhoto === "object"
    && [sourcePhoto.title, sourcePhoto.location, sourcePhoto.provider]
      .every((item) => typeof item === "string")
  );
  return (candidate.provider === "gemini" || candidate.provider === "openai" || candidate.provider === "anthropic")
    && typeof candidate.model === "string"
    && typeof candidate.topic === "string"
    && typeof candidate.cardNewsPrompt === "string"
    && (candidate.shortFormScript === undefined || typeof candidate.shortFormScript === "string")
    && Array.isArray(candidate.hashtags)
    && candidate.hashtags.every((item) => typeof item === "string")
    && hasValidSourcePhoto;
}

export function isPostMedia(value: unknown): value is PostMedia {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const fields = [candidate.cardNewsImageUrl, candidate.shortFormVideoUrl, candidate.shotstackRenderId];
  const hasValidImages = candidate.cardNewsImageUrls === undefined
    || (Array.isArray(candidate.cardNewsImageUrls) && candidate.cardNewsImageUrls.every((item) => typeof item === "string"));
  const imageSource = candidate.imageSource as Record<string, unknown> | undefined;
  const hasValidImageSource = imageSource === undefined || (
    imageSource !== null
    && typeof imageSource === "object"
    && (imageSource.kind === "tourism-api" || imageSource.kind === "ai-generated")
    && typeof imageSource.provider === "string"
    && [imageSource.title, imageSource.location]
      .every((item) => item === undefined || typeof item === "string")
  );
  return fields.every((item) => item === undefined || typeof item === "string")
    && hasValidImages
    && hasValidImageSource;
}
