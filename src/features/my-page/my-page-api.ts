import type { Post } from "../post-feed/types";
import { readJsonResponse } from "../api-client/json-response";

/** 누구 것인지는 서버가 로그인 정보로 정하므로 여기서 보내지 않는다. */
export async function fetchMyPosts(): Promise<Post[]> {
  const response = await fetch("/api/posts?mine=1&limit=100", {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const payload = await readJsonResponse<{ posts: Post[] }>(response, "내 홍보물을 불러오지 못했습니다.");
  return payload.posts;
}
