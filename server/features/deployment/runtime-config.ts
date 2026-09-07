import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type ServerRuntimeConfig = {
  port: number;
  host: string;
  allowedOrigin: string;
  dataDirectory: string;
  webDirectory: string;
  sessionSecret: string;
  publicApiOrigin: string;
  oauthFrontendOrigin: string;
  socialTokenSecret?: string;
  /**
   * 계정마다 맡아 둔 AI API 키를 잠그는 값(api-key-store.ts).
   *
   * ⚠️ 없으면 키를 맡아 두는 기능 자체가 꺼진다 — socialTokenSecret 과 같은 규칙이다.
   * 임시로 만들어 쓰면 서버를 다시 켤 때마다 맡아 둔 키가 전부 못 읽는 값이 되므로,
   * 「없으면 끈다」가 「없으면 아무 값이나 쓴다」보다 낫다.
   * 로컬에서는 local-server.ts 가 파일에 만들어 두고 넣어 준다.
   */
  apiKeySecret?: string;
};

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = join(currentDirectory, "..", "..", "..");

function positivePort(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function configuredValue(value: string | undefined, fallback: string): string {
  return value?.trim() || fallback;
}

function configuredOrigin(name: string, value: string | undefined, fallback: string): string {
  const candidate = configuredValue(value, fallback).replace(/\/$/, "");
  const hasProtocol = /^https?:\/\//i.test(candidate);
  const isLocal = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i.test(candidate);
  const normalized = hasProtocol ? candidate : `${isLocal ? "http" : "https"}://${candidate}`;
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    throw new Error(`${name} 환경변수는 http:// 또는 https://로 시작하는 올바른 Origin이어야 합니다.`);
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${name} 환경변수에는 http(s) Origin만 입력해야 하며 경로, 쿼리, 해시는 넣을 수 없습니다.`);
  }
  if (!hasProtocol) {
    console.warn(`${name} 환경변수에 프로토콜이 없어 ${url.origin}(으)로 보정합니다.`);
  }
  return url.origin;
}

function resolveSessionSecret(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed) return trimmed;
  console.warn(
    "PROMHUB_SESSION_SECRET 환경변수가 없어 임시 키를 생성합니다. 서버를 재시작하면 기존 로그인 세션이 모두 무효화됩니다.",
  );
  return randomBytes(32).toString("hex");
}

let cachedConfig: ServerRuntimeConfig | undefined;

export function loadServerRuntimeConfig(): ServerRuntimeConfig {
  if (cachedConfig) return cachedConfig;

  const port = positivePort(process.env.PORT) ?? positivePort(process.env.PROMHUB_PORT) ?? 3000;
  const allowedOrigin = configuredOrigin(
    "PROMHUB_ALLOWED_ORIGIN",
    process.env.PROMHUB_ALLOWED_ORIGIN,
    "http://127.0.0.1:5173",
  );

  cachedConfig = {
    port,
    host: configuredValue(process.env.PROMHUB_HOST, "0.0.0.0"),
    allowedOrigin,
    dataDirectory: configuredValue(process.env.PROMHUB_DATA_DIR, join(projectDirectory, "data")),
    webDirectory: configuredValue(process.env.PROMHUB_WEB_DIR, join(projectDirectory, "dist")),
    sessionSecret: resolveSessionSecret(process.env.PROMHUB_SESSION_SECRET),
    publicApiOrigin: configuredOrigin(
      "PROMHUB_PUBLIC_API_ORIGIN",
      process.env.PROMHUB_PUBLIC_API_ORIGIN,
      `http://127.0.0.1:${port}`,
    ),
    oauthFrontendOrigin: configuredOrigin(
      "PROMHUB_OAUTH_FRONTEND_ORIGIN",
      process.env.PROMHUB_OAUTH_FRONTEND_ORIGIN,
      allowedOrigin,
    ),
    socialTokenSecret: process.env.PROMHUB_SOCIAL_TOKEN_SECRET?.trim() || undefined,
    apiKeySecret: process.env.PROMHUB_API_KEY_SECRET?.trim() || undefined,
  };
  return cachedConfig;
}
