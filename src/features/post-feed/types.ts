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
  /** 배포한 적이 있으면 채널과 시각이 들어온다. 없으면 아직 초안이다. */
  deployment?: {
    channels: string[];
    publishedAt: string;
  };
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
    /** 만들 때 담은 컷 전부. 첫 컷이 cardNewsImageUrl의 원본이다. */
    cardNewsImageUrls?: string[];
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
