export type ContentBrief = {
  topic: string;
  audience: string;
  channel: string;
  tone: string;
  goal: string;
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
  provider: "gemini";
  model: string;
};

export type StudioConfig = {
  copywriting: { provider: string; model: string; ready: boolean };
  cardNews: { provider: string; model: string; ready: boolean };
  shortForm: { provider: string; environment: string; ready: boolean };
};

export type ModelAccessState = {
  oauthConfigured: boolean;
  authenticated: boolean;
  user?: { email: string; name?: string };
  model: string;
  allowedModels: string[];
};

export type GeneratedImage = {
  url: string;
  sourceUrl: string;
  provider: "pollinations";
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
