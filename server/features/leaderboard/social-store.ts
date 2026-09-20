import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { SocialPlatform } from "./types.js";

export type SocialConnection = {
  userId: string;
  platform: SocialPlatform;
  accountId: string;
  accountName: string;
  handle: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  scopes: string[];
  connectedAt: string;
  updatedAt: string;
};

export type PendingSocialAuthorization = {
  state: string;
  userId: string;
  platform: SocialPlatform;
  codeVerifier?: string;
  expiresAt: string;
};

export type SocialMetricSnapshot = {
  userId: string;
  platform: SocialPlatform;
  date: string;
  views: number;
  likes: number;
  followers: number;
};

export type SocialPostMetricSnapshot = {
  userId: string;
  postId: string;
  platform: SocialPlatform;
  remoteId: string;
  date: string;
  views: number;
  likes: number;
};

type StoredSocialConnection = Omit<SocialConnection, "accessToken" | "refreshToken"> & {
  accessToken: string;
  refreshToken?: string;
};

type SocialState = {
  connections: StoredSocialConnection[];
  pending: PendingSocialAuthorization[];
  snapshots: SocialMetricSnapshot[];
  postSnapshots: SocialPostMetricSnapshot[];
};

const EMPTY_STATE: SocialState = { connections: [], pending: [], snapshots: [], postSnapshots: [] };
let stateMutation: Promise<void> = Promise.resolve();

function statePath(dataDirectory: string): string {
  return join(dataDirectory, "social-connections.json");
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
  if (!ivValue || !tagValue || !encryptedValue) throw new Error("저장된 SNS 토큰 형식이 올바르지 않습니다.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

async function readState(dataDirectory: string): Promise<SocialState> {
  try {
    const parsed: unknown = JSON.parse(await readFile(statePath(dataDirectory), "utf8"));
    if (!parsed || typeof parsed !== "object") return { ...EMPTY_STATE };
    const candidate = parsed as Partial<SocialState>;
    return {
      connections: Array.isArray(candidate.connections) ? candidate.connections : [],
      pending: Array.isArray(candidate.pending) ? candidate.pending : [],
      snapshots: Array.isArray(candidate.snapshots) ? candidate.snapshots : [],
      postSnapshots: Array.isArray(candidate.postSnapshots) ? candidate.postSnapshots : [],
    };
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return { ...EMPTY_STATE };
    throw error;
  }
}

async function readCurrentState(dataDirectory: string): Promise<SocialState> {
  await stateMutation;
  return readState(dataDirectory);
}

async function mutateState<T>(dataDirectory: string, mutation: (state: SocialState) => T | Promise<T>): Promise<T> {
  let result: T;
  const operation = stateMutation.then(async () => {
    const state = await readState(dataDirectory);
    result = await mutation(state);
    await saveState(dataDirectory, state);
  });
  stateMutation = operation.catch(() => undefined);
  await operation;
  return result!;
}

async function saveState(dataDirectory: string, state: SocialState): Promise<void> {
  const path = statePath(dataDirectory);
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(state, null, 2), "utf8");
  await rename(temporaryPath, path);
}

export async function readSocialConnections(dataDirectory: string, secret: string): Promise<SocialConnection[]> {
  const state = await readCurrentState(dataDirectory);
  return state.connections.flatMap((connection) => {
    try {
      return [{
        ...connection,
        accessToken: decrypt(connection.accessToken, secret),
        ...(connection.refreshToken ? { refreshToken: decrypt(connection.refreshToken, secret) } : {}),
      }];
    } catch {
      return [];
    }
  });
}

export async function upsertSocialConnection(
  dataDirectory: string,
  secret: string,
  connection: SocialConnection,
): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    const stored: StoredSocialConnection = {
      ...connection,
      accessToken: encrypt(connection.accessToken, secret),
      ...(connection.refreshToken ? { refreshToken: encrypt(connection.refreshToken, secret) } : {}),
    };
    state.connections = state.connections.filter((item) => item.userId !== connection.userId || item.platform !== connection.platform);
    state.connections.push(stored);
  });
}

export async function deleteSocialConnection(dataDirectory: string, userId: string, platform: SocialPlatform): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    state.connections = state.connections.filter((item) => item.userId !== userId || item.platform !== platform);
    state.snapshots = state.snapshots.filter((item) => item.userId !== userId || item.platform !== platform);
    state.postSnapshots = state.postSnapshots.filter((item) => item.userId !== userId || item.platform !== platform);
  });
}

/** 회원 탈퇴 때 계정에 딸린 연결·대기 요청·성과 자료를 한 번에 지운다. */
export async function deleteSocialDataForUser(dataDirectory: string, userId: string): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    state.connections = state.connections.filter((item) => item.userId !== userId);
    state.pending = state.pending.filter((item) => item.userId !== userId);
    state.snapshots = state.snapshots.filter((item) => item.userId !== userId);
    state.postSnapshots = state.postSnapshots.filter((item) => item.userId !== userId);
  });
}

export async function savePendingAuthorization(dataDirectory: string, pending: PendingSocialAuthorization): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    const now = Date.now();
    state.pending = state.pending.filter((item) => Date.parse(item.expiresAt) > now && item.state !== pending.state);
    state.pending.push(pending);
  });
}

export async function consumePendingAuthorization(dataDirectory: string, stateValue: string): Promise<PendingSocialAuthorization | undefined> {
  return mutateState(dataDirectory, (state) => {
    const pending = state.pending.find((item) => item.state === stateValue && Date.parse(item.expiresAt) > Date.now());
    state.pending = state.pending.filter((item) => item.state !== stateValue && Date.parse(item.expiresAt) > Date.now());
    return pending;
  });
}

export async function readSocialSnapshots(dataDirectory: string, userId: string): Promise<SocialMetricSnapshot[]> {
  const state = await readCurrentState(dataDirectory);
  return state.snapshots.filter((item) => item.userId === userId);
}

export async function upsertSocialSnapshot(dataDirectory: string, snapshot: SocialMetricSnapshot): Promise<void> {
  await mutateState(dataDirectory, (state) => {
    state.snapshots = state.snapshots.filter((item) => !(
      item.userId === snapshot.userId && item.platform === snapshot.platform && item.date === snapshot.date
    ));
    state.snapshots.push(snapshot);
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - 370);
    state.snapshots = state.snapshots.filter((item) => Date.parse(`${item.date}T00:00:00Z`) >= cutoff.valueOf());
  });
}

export async function readSocialPostSnapshots(dataDirectory: string, userId: string): Promise<SocialPostMetricSnapshot[]> {
  const state = await readCurrentState(dataDirectory);
  return state.postSnapshots.filter((item) => item.userId === userId);
}

export async function upsertSocialPostSnapshots(
  dataDirectory: string,
  snapshots: SocialPostMetricSnapshot[],
): Promise<void> {
  if (snapshots.length === 0) return;
  await mutateState(dataDirectory, (state) => {
    const keys = new Set(snapshots.map((snapshot) => [
      snapshot.userId,
      snapshot.postId,
      snapshot.platform,
      snapshot.remoteId,
      snapshot.date,
    ].join("\u0000")));
    state.postSnapshots = state.postSnapshots.filter((item) => !keys.has([
      item.userId,
      item.postId,
      item.platform,
      item.remoteId,
      item.date,
    ].join("\u0000")));
    state.postSnapshots.push(...snapshots);
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - 370);
    state.postSnapshots = state.postSnapshots.filter((item) => Date.parse(`${item.date}T00:00:00Z`) >= cutoff.valueOf());
  });
}
