import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { GeneratedPostDetails, PostMedia } from "../content-studio/types.js";

export type StoredPost = {
  id: string;
  title: string;
  content: string;
  author: string;
  /** 탈퇴하면 지운다. 지운 뒤에는 이 글이 누구 것인지 알 수 없다. */
  creatorId?: string;
  creatorName: string;
  province: string;
  district: string;
  createdAt: string;
  deployment?: {
    channels: string[];
    publishedAt: string;
    results?: Array<{
      channel: string;
      platform: "instagram" | "youtube" | "facebook" | "x" | "promhub" | "manual";
      status: "published" | "failed" | "manual";
      message: string;
      remoteId?: string;
      remoteUrl?: string;
    }>;
  };
  generation?: GeneratedPostDetails;
  media?: PostMedia;
};

export function postsDataPath(dataDirectory: string): string {
  return join(dataDirectory, "posts.json");
}

export async function readPosts(dataDirectory: string): Promise<StoredPost[]> {
  const dataPath = postsDataPath(dataDirectory);
  try {
    const storedData = await readFile(dataPath, "utf8");
    const posts: unknown = JSON.parse(storedData);
    return Array.isArray(posts) ? (posts as StoredPost[]) : [];
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
}

export async function savePosts(dataDirectory: string, posts: StoredPost[]): Promise<void> {
  const dataPath = postsDataPath(dataDirectory);
  await mkdir(dirname(dataPath), { recursive: true });
  const temporaryPath = `${dataPath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(posts, null, 2), "utf8");
  await rename(temporaryPath, dataPath);
}
