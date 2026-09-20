import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/**
 * 계정마다 자기 AI API 키를 둔다.
 *
 * ⚠️ 예전에는 브라우저 localStorage 에만 있었다. 그러면 키가 **계정이 아니라 브라우저**에 붙어,
 * 한 컴퓨터를 나눠 쓰면 계정을 바꿔도 앞사람 키가 그대로 남아 다음 사람이 그 키로 생성한다.
 * 여기로 옮겨 세션에서 확인한 사람의 것만 읽고 쓴다.
 *
 * ⚠️ 키는 **돌려주지 않는다.** 저장한 뒤에는 아무도(본인도) 다시 못 본다 —
 * 화면에는 「설정됨」과 끝 네 자리만 보인다(apiKeySummaries). 새로 넣거나 지우는 것만 된다.
 * 돌려주는 길을 한 번이라도 열면 그 길로 남의 키가 새는 사고가 난다.
 */
export type ApiKeySlot = "copy" | "cardNews";

/** 화면에 보여도 되는 것만 담는다. 키 자체는 절대 담지 않는다. */
export type ApiKeySummary = {
  slot: ApiKeySlot;
  provider: string;
  /** 끝 네 자리. 어느 키를 넣어 뒀는지 알아보라고만 남긴다. */
  hint: string;
  updatedAt: string;
};

type StoredApiKey = {
  userId: string;
  slot: ApiKeySlot;
  provider: string;
  /** AES-256-GCM. `iv.tag.암호문` 을 base64url 로 이어 붙인 것. */
  key: string;
  hint: string;
  updatedAt: string;
};

type ApiKeyState = { keys: StoredApiKey[] };

const EMPTY_STATE: ApiKeyState = { keys: [] };

/** 같은 파일에 동시에 쓰지 않도록 줄을 세운다. social-store 와 같은 방식이다. */
let stateMutation: Promise<unknown> = Promise.resolve();

export function isApiKeySlot(value: unknown): value is ApiKeySlot {
  return value === "copy" || value === "cardNews";
}

function statePath(dataDirectory: string): string {
  return join(dataDirectory, "api-keys.json");
}

function encryptionKey(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

function encrypt(value: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

function decrypt(value: string, secret: string): string {
  const [ivValue, tagValue, encryptedValue] = value.split(".");
  if (!ivValue || !tagValue || !encryptedValue) throw new Error("저장된 API 키 형식이 올바르지 않습니다.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

async function readState(dataDirectory: string): Promise<ApiKeyState> {
  try {
    const parsed: unknown = JSON.parse(await readFile(statePath(dataDirectory), "utf8"));
    if (!parsed || typeof parsed !== "object") return { ...EMPTY_STATE };
    const candidate = parsed as Partial<ApiKeyState>;
    return { keys: Array.isArray(candidate.keys) ? candidate.keys : [] };
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return { ...EMPTY_STATE };
    throw error;
  }
}

async function saveState(dataDirectory: string, state: ApiKeyState): Promise<void> {
  const path = statePath(dataDirectory);
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(state, null, 2), "utf8");
  await rename(temporaryPath, path);
}

async function mutateState(dataDirectory: string, mutation: (state: ApiKeyState) => void): Promise<void> {
  const operation = stateMutation.then(async () => {
    const state = await readState(dataDirectory);
    mutation(state);
    await saveState(dataDirectory, state);
  });
  stateMutation = operation.catch(() => undefined);
  await operation;
}

/** 화면에 그릴 목록. 어느 슬롯에 무엇이 들어 있는지만 알린다. */
export async function readApiKeySummaries(dataDirectory: string, userId: string): Promise<ApiKeySummary[]> {
  await stateMutation;
  const state = await readState(dataDirectory);
  return state.keys
    // 예전 Shotstack 키가 디스크에 남아 있어도 현재 화면과 API 계약에는 내보내지 않는다.
    .filter((item) => item.userId === userId && isApiKeySlot(item.slot))
    .map(({ slot, provider, hint, updatedAt }) => ({ slot, provider, hint, updatedAt }));
}

/**
 * 생성에 쓸 키를 꺼낸다. **이 값은 서버 안에서만 쓰고 응답에 실어 보내지 않는다.**
 * 복호화가 안 되면(비밀값이 바뀌었다) 없는 것으로 본다 — 서버 기본 키로 넘어간다.
 */
export async function readApiKey(
  dataDirectory: string,
  secret: string,
  userId: string,
  slot: ApiKeySlot,
): Promise<{ provider: string; apiKey: string } | undefined> {
  await stateMutation;
  const state = await readState(dataDirectory);
  const found = state.keys.find((item) => item.userId === userId && item.slot === slot);
  if (!found) return undefined;
  try {
    return { provider: found.provider, apiKey: decrypt(found.key, secret) };
  } catch {
    return undefined;
  }
}

export async function saveApiKey(
  dataDirectory: string,
  secret: string,
  userId: string,
  slot: ApiKeySlot,
  provider: string,
  apiKey: string,
): Promise<ApiKeySummary> {
  const summary: ApiKeySummary = {
    slot,
    provider,
    // 끝 네 자리만 남긴다. 이보다 길게 남기면 남은 조각으로 키를 좁힐 수 있다.
    hint: apiKey.slice(-4),
    updatedAt: new Date().toISOString(),
  };
  await mutateState(dataDirectory, (state) => {
    state.keys = state.keys.filter((item) => item.userId !== userId || item.slot !== slot);
    state.keys.push({ userId, key: encrypt(apiKey, secret), ...summary });
  });
  return summary;
}

export async function deleteApiKey(dataDirectory: string, userId: string, slot: ApiKeySlot): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    state.keys = state.keys.filter((item) => item.userId !== userId || item.slot !== slot);
  });
}

/** 탈퇴하면 그 사람 키도 함께 지운다. 계정이 없어졌는데 키만 남으면 안 된다. */
export async function deleteApiKeysForUser(dataDirectory: string, userId: string): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    state.keys = state.keys.filter((item) => item.userId !== userId);
  });
}
