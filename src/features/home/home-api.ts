import type { HomePost } from "./types";
import { readJsonResponse } from "../api-client/json-response";

const POST_API_PATH = "/api/posts";

/** 홈 미리보기라 넉넉히 부르지 않는다. 최신 몇 건만 보여준다. */
const RECENT_POSTS_LIMIT = 4;

type RawPost = {
  id: string;
  title: string;
  author: string;
  createdAt: string;
  media?: { cardNewsImageUrl?: string };
};

type PostListPayload = RawPost[] | { posts: RawPost[] };

function toHomePost(post: RawPost): HomePost {
  return {
    id: post.id,
    title: post.title,
    author: post.author,
    createdAt: post.createdAt,
    cardNewsImageUrl: post.media?.cardNewsImageUrl,
  };
}

export async function fetchRecentPosts(signal?: AbortSignal): Promise<HomePost[]> {
  const response = await fetch(`${POST_API_PATH}?page=1&limit=${RECENT_POSTS_LIMIT}`, {
    headers: { Accept: "application/json" },
    signal,
  });

  const payload = await readJsonResponse<PostListPayload>(response, "홍보물을 불러오지 못했습니다.");
  const posts = Array.isArray(payload) ? payload : payload.posts;
  return posts.map(toHomePost);
}
