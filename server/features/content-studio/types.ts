export type ContentBrief = {
  topic: string;
  audience: string;
  channel: string;
  tone: string;
  goal: string;
};

export type GeneratedCopy = {
  title: string;
  content: string;
  hashtags: string[];
  cardNewsPrompt: string;
  shortFormScript: string;
  provider: "gemini";
  model: string;
};

export type GeneratedPostDetails = {
  provider: "gemini";
  model: string;
  topic: string;
  cardNewsPrompt: string;
  shortFormScript: string;
  hashtags: string[];
};

export type PostMedia = {
  cardNewsImageUrl?: string;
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
  return candidate.provider === "gemini"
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
  return [candidate.cardNewsImageUrl, candidate.shortFormVideoUrl, candidate.shotstackRenderId]
    .every((item) => item === undefined || typeof item === "string");
}
