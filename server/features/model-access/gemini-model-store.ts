import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";

const defaultModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash";
const configuredModels = process.env.GEMINI_ALLOWED_MODELS
  ?.split(",")
  .map((model) => model.trim())
  .filter(Boolean);
const allowedModels = Array.from(new Set([defaultModel, ...(configuredModels?.length ? configuredModels : ["gemini-2.5-flash", "gemini-2.5-pro"])]));
const settingsPath = join(loadServerRuntimeConfig().dataDirectory, "gemini-model-settings.json");

type PersistedSettings = { model?: string };

async function readSettings(): Promise<PersistedSettings> {
  try {
    const value: unknown = JSON.parse(await readFile(settingsPath, "utf8"));
    return value && typeof value === "object" ? value as PersistedSettings : {};
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return {};
    throw error;
  }
}

export function getAllowedGeminiModels(): string[] {
  return allowedModels;
}

export async function getSelectedGeminiModel(): Promise<string> {
  const settings = await readSettings();
  return settings.model && allowedModels.includes(settings.model) ? settings.model : defaultModel;
}

export async function saveSelectedGeminiModel(model: string): Promise<void> {
  if (!allowedModels.includes(model)) {
    throw new Error("허용되지 않은 Gemini 모델입니다.");
  }
  await mkdir(loadServerRuntimeConfig().dataDirectory, { recursive: true });
  const temporaryPath = `${settingsPath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify({ model }, null, 2), "utf8");
  await rename(temporaryPath, settingsPath);
}
