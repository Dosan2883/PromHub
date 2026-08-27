export type SocialPlatform = "instagram" | "youtube" | "facebook" | "x";

export type LeaderboardMetric = "views" | "likes" | "followers";

export type SocialAccount = {
  platform: SocialPlatform;
  name: string;
  handle: string;
  connected: boolean;
  configured: boolean;
  connectedAt?: string;
  statusMessage?: string;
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

export type LeaderboardSummary = {
  totalViews: number;
  totalLikes: number;
  totalFollowers: number;
  viewChange: number;
  likeChange: number;
  followerChange: number;
};

export type LeaderboardData = {
  source: "demo" | "live";
  generatedAt: string;
  periodDays: number;
  accounts: SocialAccount[];
  summary: LeaderboardSummary;
  trends: SocialTrend[];
  posts: DeployedPostMetric[];
};
