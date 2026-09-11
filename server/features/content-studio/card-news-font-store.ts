import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** server-dist와 형제인 프로젝트 루트 fonts 폴더. 소스와 빌드 결과의 깊이가 같아 경로도 같다. */
const maplestoryLightPath = fileURLToPath(new URL("../../../fonts/Maplestory_Light.ttf", import.meta.url));

export async function readCardNewsFont(): Promise<Buffer | undefined> {
  try {
    return await readFile(maplestoryLightPath);
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}
