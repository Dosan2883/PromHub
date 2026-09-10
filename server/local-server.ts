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
/**
 * 로컬 서버는 **이 컴퓨터 안에서만** 연다.
 *
 * ⚠️ 기본값이 0.0.0.0 이라 카페·학교 같은 공용 Wi-Fi 에서 `pnpm run server` 를 켜면
 * 같은 망에 있는 누구나 http://<내 IP>:3000/api/... 에 닿는다. CORS 는 브라우저만 막지
 * curl 은 못 막는다. 지금은 Windows 방화벽이 인바운드를 막아 주고 있을 뿐이고,
 * 「액세스 허용」을 한 번 누르면 그 방벽마저 사라진다.
 *
 * ⚠️ 휴대폰 테스트는 이래도 그대로 된다 — 휴대폰이 여는 것은 vite(5173)이고,
 * /api 는 vite 가 **제 컴퓨터 안에서** 대신 불러 준다(vite.config.ts 의 proxy).
 *
 * ⚠️ 배포용 입구는 post-server.js 라 여기를 거치지 않는다. 그쪽 기본값 0.0.0.0 은 그대로다
 * (runtime-config.ts). 정말 밖으로 열어야 하면 PROMHUB_HOST=0.0.0.0 을 직접 준다.
 */
if (!process.env.PROMHUB_HOST?.trim()) process.env.PROMHUB_HOST = "127.0.0.1";

await import("./post-server.js");
