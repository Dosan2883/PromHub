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
]);

export async function saveGeneratedImage(image: Buffer, mediaType: string): Promise<string> {
  const extension = mediaExtensions.get(mediaType);
  if (!extension) throw new Error(`Unsupported generated image type: ${mediaType}`);
  await mkdir(mediaDirectory, { recursive: true });
  const fileName = `${randomUUID()}.${extension}`;
  await writeFile(join(mediaDirectory, fileName), image);
  return `/api/content-studio/media/${fileName}`;
}

export async function readGeneratedImage(fileName: string): Promise<{ body: Buffer; mediaType: string } | undefined> {
  const match = fileName.match(/^[0-9a-f-]{36}\.(jpg|png|webp)$/);
  if (!match) return undefined;
  try {
    const body = await readFile(join(mediaDirectory, fileName));
    return { body, mediaType: mediaTypes.get(match[1]) || "application/octet-stream" };
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}
