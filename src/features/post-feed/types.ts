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
    /**
     * 채널별 배포 결과. **서버는 예전부터 보내고 있었는데 여기 적어 두지 않아 안 보였다.**
     * `remoteUrl` 은 실제로 올라간 게시물 주소다 — 인스타는 permalink 를 조회해 넣고
     * X·유튜브는 조립해 넣는다(social-publishing.ts).
     */
    results?: Array<{
      channel: string;
      platform: string;
      status: "published" | "failed" | "manual";
      remoteUrl?: string;
    }>;
  };
  generation?: {
    provider: "gemini" | "openai" | "anthropic";
    model: string;
    topic: string;
    cardNewsPrompt: string;
    shortFormScript: string;
    hashtags: string[];
    /**
     * 만들 때 고른 관광 사진.
     * ⚠️ **서버는 처음부터 보내고 있었다**(`server/features/content-studio/types.ts:13`).
     *    여기 선언이 없어 **조용히 버려지고 있었다** — 95절에서 상세 「정보」 표가 쓰려고 더했다.
     * ⚠️ `others` 는 함께 담은 나머지 사진이다. 서버 주석이 이유를 적는다 —
     *    「여러 곳을 담았는데 첫 곳만 알리면 글과 사진이 어긋난다」.
     */
    sourcePhoto?: {
      title: string;
      location: string;
      provider: string;
      others?: { title: string; location: string }[];
    };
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
