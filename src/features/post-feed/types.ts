export type Post = {
  id: string;
  title: string;
  content: string;
  author: string;
  creatorName?: string;
  province?: string;
  district?: string;
  createdAt: string;
  updatedAt?: string;
  generation?: {
    provider: "gemini" | "openai" | "anthropic";
    model: string;
    topic: string;
    cardNewsPrompt: string;
    shortFormScript: string;
    hashtags: string[];
  };
  media?: {
    cardNewsImageUrl?: string;
    shortFormVideoUrl?: string;
    shotstackRenderId?: string;
    imageSource?: {
      kind: "tourism-api" | "ai-generated";
      provider: string;
      title?: string;
      location?: string;
    };
  };
};

export type PostPage = {
  posts: Post[];
  page: number;
  totalPages: number;
  totalItems: number;
};
