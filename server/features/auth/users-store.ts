import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { StoredUser } from "./types.js";

export function usersDataPath(dataDirectory: string): string {
  return join(dataDirectory, "users.json");
}

export async function readUsers(dataDirectory: string): Promise<StoredUser[]> {
  const dataPath = usersDataPath(dataDirectory);
  try {
    const storedData = await readFile(dataPath, "utf8");
    const users: unknown = JSON.parse(storedData);
    return Array.isArray(users) ? (users as StoredUser[]) : [];
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
}

export async function saveUsers(dataDirectory: string, users: StoredUser[]): Promise<void> {
  const dataPath = usersDataPath(dataDirectory);
  await mkdir(dirname(dataPath), { recursive: true });
  const temporaryPath = `${dataPath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(users, null, 2), "utf8");
  await rename(temporaryPath, dataPath);
}
