export type CopyProvider = "gemini" | "openai" | "anthropic";

export type CardNewsProvider = "pollinations" | "openai" | "gemini";

export type ContentBrief = {
  topic: string;
  audience: string;
  channel: string;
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

export type GeneratedCopy = {
  title: string;
  content: string;
  hashtags: string[];
  cardNewsPrompt: string;
  shortFormScript: string;
  provider: CopyProvider;
  model: string;
};

export type GeneratedPostDetails = {
  provider: CopyProvider;
  model: string;
  topic: string;
  cardNewsPrompt: string;
  shortFormScript: string;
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
    && typeof candidate.shortFormScript === "string"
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
