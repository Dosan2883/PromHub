import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";

const mediaDirectory = join(loadServerRuntimeConfig().dataDirectory, "generated-media");

const mediaExtensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

const mediaTypes = new Map([
  ["jpg", "image/jpeg"],
  ["png", "image/png"],
  ["webp", "image/webp"],
  ["mp4", "video/mp4"],
]);

/**
 * 렌더 서비스가 돌려준 영상은 그쪽 저장소에 잠깐 놓였다가 사라진다.
 * 주소만 적어 두면 하루 뒤 피드에서 재생이 안 되므로, 받아서 우리가 갖고 있는다.
 * 사진이 이미 그렇게 하고 있어 같은 자리에 같은 방식으로 둔다.
 */
export async function saveGeneratedVideo(video: Buffer): Promise<string> {
  await mkdir(mediaDirectory, { recursive: true });
  const fileName = `${randomUUID()}.mp4`;
  await writeFile(join(mediaDirectory, fileName), video);
  return `/api/content-studio/media/${fileName}`;
}

export async function saveGeneratedImage(image: Buffer, mediaType: string): Promise<string> {
  const extension = mediaExtensions.get(mediaType);
  if (!extension) throw new Error(`Unsupported generated image type: ${mediaType}`);
  await mkdir(mediaDirectory, { recursive: true });
  const fileName = `${randomUUID()}.${extension}`;
  await writeFile(join(mediaDirectory, fileName), image);
  return `/api/content-studio/media/${fileName}`;
}

/** 사진과 영상을 같은 자리에서 읽는다. 파일 이름으로만 찾으므로 바깥에서 경로를 지어낼 수 없다. */
export async function readGeneratedMedia(fileName: string): Promise<{ body: Buffer; mediaType: string } | undefined> {
  const match = fileName.match(/^[0-9a-f-]{36}\.(jpg|png|webp|mp4)$/);
  if (!match) return undefined;
  try {
    const body = await readFile(join(mediaDirectory, fileName));
    return { body, mediaType: mediaTypes.get(match[1]) || "application/octet-stream" };
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}
