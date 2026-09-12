export type SocialPlatform = "instagram" | "youtube" | "facebook" | "x";

export type LeaderboardPost = {
  id: string;
  creatorId?: string;
  title: string;
  content: string;
  author: string;
  createdAt: string;
  deployment?: {
    channels: string[];
    publishedAt: string;
    results?: Array<{
      channel: string;
      platform: SocialPlatform | "promhub" | "manual";
      status: "published" | "failed" | "manual";
      remoteId?: string;
      remoteUrl?: string;
    }>;
  };
  media?: {
    cardNewsImageUrl?: string;
    shortFormVideoUrl?: string;
  };
};

export type TrendPoint = {
  date: string;
  views: number;
  likes: number;
  followers: number;
};

export type SocialTrend = {
  platform: SocialPlatform;
  points: TrendPoint[];
};

export type SocialAccount = {
  platform: SocialPlatform;
  name: string;
  handle: string;
  connected: boolean;
  configured: boolean;
  connectedAt?: string;
  statusMessage?: string;
};

export type DeployedPostMetric = {
  id: string;
  title: string;
  content: string;
  author: string;
  createdAt: string;
  imageUrl?: string;
  videoUrl?: string;
  platforms: SocialPlatform[];
  views: number;
  likes: number;
  /** 실제로 올라간 게시물 주소. 배포에 성공한 채널만 들어온다. */
  links?: Array<{ platform: SocialPlatform; url: string }>;
  /**
   * 이 조회수·좋아요가 어디서 왔는지. "estimated" 는 metricFor() 가 글 id 를 해시해
   * 지어낸 값이고, 실제 SNS 지표가 아니다. 화면은 이 값을 보고 "예시" 표시를 붙인다 —
   * 실제 지표 경로가 생겨 "measured" 를 보내기 시작하면 표시가 저절로 빠진다.
   */
  metricsSource: "estimated" | "measured";
};
