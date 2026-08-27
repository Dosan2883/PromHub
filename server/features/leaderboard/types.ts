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
};
