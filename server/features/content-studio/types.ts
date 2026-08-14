export type ContentBrief = {
  topic: string;
  audience: string;
  channel: string;
  tone: string;
  goal: string;
};

export type CopyProvider = "gemini" | "openai" | "anthropic";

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
};

export type PostMedia = {
  cardNewsImageUrl?: string;
  cardNewsImageUrls?: string[];
  shortFormVideoUrl?: string;
  shotstackRenderId?: string;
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
  return (candidate.provider === "gemini" || candidate.provider === "openai" || candidate.provider === "anthropic")
    && typeof candidate.model === "string"
    && typeof candidate.topic === "string"
    && typeof candidate.cardNewsPrompt === "string"
    && typeof candidate.shortFormScript === "string"
    && Array.isArray(candidate.hashtags)
    && candidate.hashtags.every((item) => typeof item === "string");
}

export function isPostMedia(value: unknown): value is PostMedia {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const fields = [candidate.cardNewsImageUrl, candidate.shortFormVideoUrl, candidate.shotstackRenderId];
  const hasValidImages = candidate.cardNewsImageUrls === undefined
    || (Array.isArray(candidate.cardNewsImageUrls) && candidate.cardNewsImageUrls.every((item) => typeof item === "string"));
  return fields.every((item) => item === undefined || typeof item === "string") && hasValidImages;
}
