import type { Post, PostPage } from "./types";
import { readJsonResponse } from "../api-client/json-response";

const POST_API_PATH = "/api/posts";

/** 한 페이지에 보일 기본 개수. 화면에서 바꿀 수 있고, 서버는 100까지 받는다. */
export const POSTS_PER_PAGE = 12;

type PostListPayload =
  | Post[]
  | {
      posts: Post[];
      page?: number;
      totalPages?: number;
      totalItems?: number;
    };

export type PostQuery = { keyword?: string; field?: string; from?: string; to?: string; has?: string; limit?: number; mine?: boolean };

export async function fetchPosts(page: number, signal?: AbortSignal, filters: PostQuery = {}): Promise<PostPage> {
  const { keyword = "", field = "all", from = "", to = "", has = "", limit = POSTS_PER_PAGE, mine = false } = filters;
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (keyword) query.set("keyword", keyword);
  if (keyword && field !== "all") query.set("field", field);
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (has) query.set("has", has);
  if (mine) query.set("mine", "1");
  const response = await fetch(`${POST_API_PATH}?${query.toString()}`, {
    headers: { Accept: "application/json" },
    signal,
  });

  const payload = await readJsonResponse<PostListPayload>(response, "게시물을 불러오지 못했습니다.");

  if (Array.isArray(payload)) {
    return { posts: payload, page, totalPages: 1, totalItems: payload.length };
  }

  return {
    posts: payload.posts,
    page: payload.page ?? page,
    totalPages: payload.totalPages ?? 1,
    totalItems: payload.totalItems ?? payload.posts.length,
  };
}
