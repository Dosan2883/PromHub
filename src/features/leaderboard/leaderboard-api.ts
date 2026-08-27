import { readJsonResponse } from "../api-client/json-response";
import type { DeployedPostMetric, LeaderboardData, SocialPlatform } from "./types";

const LEADERBOARD_API_PATH = "/api/leaderboard";

export async function fetchLeaderboard(days: number, signal?: AbortSignal): Promise<LeaderboardData> {
  const response = await fetch(`${LEADERBOARD_API_PATH}?days=${days}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });

  return readJsonResponse<LeaderboardData>(response, "성과 데이터를 불러오지 못했습니다.");
}

export async function fetchLeaderboardPost(postId: string, signal?: AbortSignal): Promise<DeployedPostMetric> {
  const response = await fetch(`${LEADERBOARD_API_PATH}/posts/${encodeURIComponent(postId)}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });

  return readJsonResponse<DeployedPostMetric>(response, "배포 글 본문을 불러오지 못했습니다.");
}

export async function beginSocialConnection(platform: SocialPlatform): Promise<string> {
  const response = await fetch(`${LEADERBOARD_API_PATH}/connections/${platform}/authorize`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const payload = await readJsonResponse<{ authorizationUrl: string }>(response, "SNS 연결을 시작하지 못했습니다.");
  return payload.authorizationUrl;
}

export async function disconnectSocialAccount(platform: SocialPlatform): Promise<void> {
  const response = await fetch(`${LEADERBOARD_API_PATH}/connections/${platform}`, {
    method: "DELETE",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  await readJsonResponse<{ ok: boolean }>(response, "SNS 연결을 해제하지 못했습니다.");
}
