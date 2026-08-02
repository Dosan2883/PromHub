import type { Post, PostPage } from "./types";

const POST_API_PATH = "/api/posts";

type PostListPayload =
  | Post[]
  | {
      posts: Post[];
      page?: number;
      totalPages?: number;
      totalItems?: number;
    };

export async function fetchPosts(page: number, signal?: AbortSignal): Promise<PostPage> {
  const response = await fetch(`${POST_API_PATH}?page=${page}&limit=10`, {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    throw new Error(`게시물을 불러오지 못했습니다. (${response.status})`);
  }

  const payload: PostListPayload = await response.json();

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
