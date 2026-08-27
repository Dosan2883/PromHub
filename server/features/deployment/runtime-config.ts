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
  socialTokenSecret?: string;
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

  cachedConfig = {
    port,
    host: configuredValue(process.env.PROMHUB_HOST, "0.0.0.0"),
    allowedOrigin: configuredValue(process.env.PROMHUB_ALLOWED_ORIGIN, "http://127.0.0.1:5173"),
    dataDirectory: configuredValue(process.env.PROMHUB_DATA_DIR, join(projectDirectory, "data")),
    webDirectory: configuredValue(process.env.PROMHUB_WEB_DIR, join(projectDirectory, "dist")),
    sessionSecret: resolveSessionSecret(process.env.PROMHUB_SESSION_SECRET),
    publicApiOrigin: configuredValue(process.env.PROMHUB_PUBLIC_API_ORIGIN, `http://127.0.0.1:${port}`),
    socialTokenSecret: process.env.PROMHUB_SOCIAL_TOKEN_SECRET?.trim() || undefined,
  };
  return cachedConfig;
}
