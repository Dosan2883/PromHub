import type { DashboardStats } from "./types";

const MOCK_STATS: DashboardStats = {
  totalPosts: 18,
  totalViews: 24680,
  averageEngagementRate: 6.4,
  channels: [
    { id: "instagram", name: "인스타그램", posts: 9, views: 12840, engagementRate: 7.8, tone: "violet" },
    { id: "shortform", name: "숏폼 릴스·쇼츠", posts: 4, views: 7120, engagementRate: 9.1, tone: "pink" },
    { id: "kakao", name: "카카오톡 채널", posts: 3, views: 2960, engagementRate: 3.2, tone: "mint" },
    { id: "x", name: "X · 트위터", posts: 2, views: 1760, engagementRate: 2.5, tone: "amber" },
  ],
  trend: [
    { label: "8/12", views: 1120 },
    { label: "8/13", views: 1860 },
    { label: "8/14", views: 1540 },
    { label: "8/15", views: 2380 },
    { label: "8/16", views: 3010 },
    { label: "8/17", views: 2640 },
    { label: "8/18", views: 3420 },
  ],
  topPost: { title: "고창의 숨겨진 보물, 병바위", channel: "인스타그램 피드", views: 4210 },
};

/**
 * 실제 성과 데이터 API가 준비되면 이 함수 내부만 fetch 호출로 교체하면 된다.
 * 화면·타입은 이미 이 반환 형태를 기준으로 만들어져 있다.
 */
export async function fetchDashboardStats(): Promise<DashboardStats> {
  await new Promise((resolve) => window.setTimeout(resolve, 350));
  return MOCK_STATS;
}
