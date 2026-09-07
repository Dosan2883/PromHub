import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const LOCAL_SESSION_SECRET_FILE = ".local-session-secret";
/**
 * 계정마다 맡아 둔 AI API 키를 잠그는 값(api-key-store.ts).
 * ⚠️ 세션 값과 **다른 파일**에 둔다. 세션 값은 털리면 로그인이 뚫리는 것으로 끝나지만
 * 이 값은 맡아 둔 남의 API 키가 통째로 풀린다 — 같은 파일에 두면 함께 새어 나간다.
 */
const LOCAL_API_KEY_SECRET_FILE = ".local-api-key-secret";

function isFileSystemError(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

async function readLocalSecret(path: string): Promise<string | undefined> {
  try {
    const secret = (await readFile(path, "utf8")).trim();
    return secret.length >= 32 ? secret : undefined;
  } catch (error) {
    if (isFileSystemError(error, "ENOENT")) return undefined;
    throw error;
  }
}

/** 한 번 만들어 파일에 두고 계속 쓴다. 다시 켤 때마다 새로 만들면 그전 것이 전부 못 읽는 값이 된다. */
async function resolveLocalSecret(configured: string | undefined, fileName: string): Promise<string> {
  const given = configured?.trim();
  if (given) return given;

  const dataDirectory = resolve(process.env.PROMHUB_DATA_DIR?.trim() || "data");
  const secretPath = resolve(dataDirectory, fileName);
  const stored = await readLocalSecret(secretPath);
  if (stored) return stored;

  await mkdir(dataDirectory, { recursive: true });
  const generated = randomBytes(32).toString("hex");
  try {
    await writeFile(secretPath, generated, { encoding: "utf8", flag: "wx" });
    return generated;
  } catch (error) {
    // 동시에 로컬 서버 두 개가 시작됐으면 먼저 만들어진 값을 사용한다.
    if (isFileSystemError(error, "EEXIST")) {
      const concurrent = await readLocalSecret(secretPath);
      if (concurrent) return concurrent;
    }
    throw error;
  }
}

process.env.PROMHUB_SESSION_SECRET = await resolveLocalSecret(
  process.env.PROMHUB_SESSION_SECRET,
  LOCAL_SESSION_SECRET_FILE,
);
process.env.PROMHUB_API_KEY_SECRET = await resolveLocalSecret(
  process.env.PROMHUB_API_KEY_SECRET,
  LOCAL_API_KEY_SECRET_FILE,
);
await import("./post-server.js");
