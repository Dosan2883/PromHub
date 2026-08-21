export type DashboardTone = "violet" | "pink" | "mint" | "amber";

export type ChannelStat = {
  id: string;
  name: string;
  posts: number;
  views: number;
  engagementRate: number;
  tone: DashboardTone;
};

export type TrendPoint = {
  label: string;
  views: number;
};

export type TopPost = {
  title: string;
  channel: string;
  views: number;
};

export type DashboardStats = {
  totalPosts: number;
  totalViews: number;
  averageEngagementRate: number;
  channels: ChannelStat[];
  trend: TrendPoint[];
  topPost: TopPost;
};
