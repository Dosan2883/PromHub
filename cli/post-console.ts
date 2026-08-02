import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Post = {
  id: string;
  title: string;
  content: string;
  author: string;
  createdAt: string;
};

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const dataPath = join(currentDirectory, "..", "data", "posts.json");

async function readPosts(): Promise<Post[]> {
  try {
    const rawData = await readFile(dataPath, "utf8");
    const posts: unknown = JSON.parse(rawData);
    return Array.isArray(posts) ? posts as Post[] : [];
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
}

async function savePosts(posts: Post[]): Promise<void> {
  await mkdir(dirname(dataPath), { recursive: true });
  const temporaryPath = `${dataPath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(posts, null, 2), "utf8");
  await rename(temporaryPath, dataPath);
}

function printPosts(posts: Post[]): void {
  console.log("\n=== PromHub 저장 게시물 ===");
  if (posts.length === 0) {
    console.log("저장된 게시물이 없습니다.\n");
    return;
  }

  for (const [index, post] of posts.entries()) {
    console.log(`\n[${index + 1}] ${post.title}`);
    console.log(`작성자: ${post.author} | 저장: ${new Date(post.createdAt).toLocaleString("ko-KR")}`);
    console.log(post.content);
  }
  console.log("");
}

async function addPost(argumentsList: string[]): Promise<void> {
  const [title, content, author] = argumentsList;
  if (!title || !content || !author) {
    console.error("사용법: pnpm run posts -- add \"제목\" \"내용\" \"작성자\"");
    process.exitCode = 1;
    return;
  }

  const posts = await readPosts();
  const post: Post = {
    id: randomUUID(),
    title,
    content,
    author,
    createdAt: new Date().toISOString(),
  };
  posts.push(post);
  await savePosts(posts);
  console.log(`게시물을 저장했습니다: ${post.title}`);
}

const commandArguments = process.argv.slice(2).filter((argument) => argument !== "--");
const [command, ...argumentsList] = commandArguments;

if (command === "add") {
  await addPost(argumentsList);
} else {
  const posts = await readPosts();
  printPosts(posts.sort((left, right) => right.createdAt.localeCompare(left.createdAt)));
}
