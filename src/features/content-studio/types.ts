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

export type ProviderStatus = { id: string; provider: string; model: string; ready: boolean };

export type DetectedModel = { id: string; label: string };

export type ModelLookupResult = { provider: CopyProvider | CardNewsProvider; models: DetectedModel[] };

export type StudioConfig = {
  copywriting: ProviderStatus[];
  cardNews: ProviderStatus[];
  shortForm: { provider: string; environment: string; ready: boolean };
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
