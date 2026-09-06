import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const LOCAL_SESSION_SECRET_FILE = ".local-session-secret";

function isFileSystemError(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

async function readLocalSessionSecret(path: string): Promise<string | undefined> {
  try {
    const secret = (await readFile(path, "utf8")).trim();
    return secret.length >= 32 ? secret : undefined;
  } catch (error) {
    if (isFileSystemError(error, "ENOENT")) return undefined;
    throw error;
  }
}

async function resolveLocalSessionSecret(): Promise<string> {
  const configured = process.env.PROMHUB_SESSION_SECRET?.trim();
  if (configured) return configured;

  const dataDirectory = resolve(process.env.PROMHUB_DATA_DIR?.trim() || "data");
  const secretPath = resolve(dataDirectory, LOCAL_SESSION_SECRET_FILE);
  const stored = await readLocalSessionSecret(secretPath);
  if (stored) return stored;

  await mkdir(dataDirectory, { recursive: true });
  const generated = randomBytes(32).toString("hex");
  try {
    await writeFile(secretPath, generated, { encoding: "utf8", flag: "wx" });
    return generated;
  } catch (error) {
    // 동시에 로컬 서버 두 개가 시작됐으면 먼저 만들어진 값을 사용한다.
    if (isFileSystemError(error, "EEXIST")) {
      const concurrent = await readLocalSessionSecret(secretPath);
      if (concurrent) return concurrent;
    }
    throw error;
  }
}

process.env.PROMHUB_SESSION_SECRET = await resolveLocalSessionSecret();
await import("./post-server.js");
