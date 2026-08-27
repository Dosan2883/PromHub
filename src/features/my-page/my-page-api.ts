import type { Post } from "../post-feed/types";
import { readJsonResponse } from "../api-client/json-response";

/** 누구 것인지는 서버가 로그인 정보로 정하므로 여기서 보내지 않는다. */
async function fetchOwnPosts(filter: "mine" | "bookmarked", failureMessage: string): Promise<Post[]> {
  const response = await fetch(`/api/posts?${filter}=1&limit=100`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const payload = await readJsonResponse<{ posts: Post[] }>(response, failureMessage);
  return payload.posts;
}

export function fetchMyPosts(): Promise<Post[]> {
  return fetchOwnPosts("mine", "내 홍보물을 불러오지 못했습니다.");
}

export function fetchBookmarkedPosts(): Promise<Post[]> {
  return fetchOwnPosts("bookmarked", "관심 홍보물을 불러오지 못했습니다.");
}
