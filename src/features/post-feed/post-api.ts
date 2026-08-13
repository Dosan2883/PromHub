import type { Post, PostPage } from "./types";
import { readJsonResponse } from "../api-client/json-response";

const POST_API_PATH = "/api/posts";

/** 한 페이지에 담는 게시물 수. 카드가 3열 그리드라 12개면 4행이 딱 맞는다. */
const POSTS_PER_PAGE = 12;

type PostListPayload =
  | Post[]
  | {
      posts: Post[];
      page?: number;
      totalPages?: number;
      totalItems?: number;
    };

export async function fetchPosts(page: number, signal?: AbortSignal): Promise<PostPage> {
  const response = await fetch(`${POST_API_PATH}?page=${page}&limit=${POSTS_PER_PAGE}`, {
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
