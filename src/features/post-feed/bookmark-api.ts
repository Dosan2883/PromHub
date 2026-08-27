import { readJsonResponse } from "../api-client/json-response";

/**
 * 관심을 켜고 끈다. 돌려받은 목록으로 로그인 정보를 갱신해 두면
 * 다른 화면이 다시 물어보지 않아도 지금 상태를 안다.
 */
export async function setBookmark(postId: string, bookmarked: boolean): Promise<string[]> {
  const response = await fetch(`/api/posts/${encodeURIComponent(postId)}/bookmark`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Accept": "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ bookmarked }),
  });
  const payload = await readJsonResponse<{ bookmarks: string[] }>(response, "관심을 바꾸지 못했습니다.");
  return payload.bookmarks;
}
