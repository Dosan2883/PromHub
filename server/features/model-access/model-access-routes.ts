import type { IncomingMessage, ServerResponse } from "node:http";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";
import { getAllowedGeminiModels, getSelectedGeminiModel, saveSelectedGeminiModel } from "./gemini-model-store.js";
import { createGoogleLoginUrl, finishGoogleLogin, getAuthenticatedUser, isGoogleOauthConfigured, logout } from "./google-oauth.js";
import type { ModelAccessState } from "./types.js";

type RouteDependencies = {
  readBody(request: IncomingMessage): Promise<unknown>;
  sendJson(response: ServerResponse, statusCode: number, body: unknown): void;
};

async function accessState(request: IncomingMessage): Promise<ModelAccessState> {
  const user = getAuthenticatedUser(request);
  return {
    oauthConfigured: isGoogleOauthConfigured(),
    authenticated: Boolean(user),
    ...(user ? { user } : {}),
    model: await getSelectedGeminiModel(),
    allowedModels: getAllowedGeminiModels(),
  };
}

function redirect(response: ServerResponse, location: string): void {
  response.writeHead(302, { Location: location });
  response.end();
}

export async function handleModelAccessRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  dependencies: RouteDependencies,
): Promise<boolean> {
  if (!requestUrl.pathname.startsWith("/api/model-access")) return false;

  if (request.method === "GET" && requestUrl.pathname === "/api/model-access") {
    dependencies.sendJson(response, 200, await accessState(request));
    return true;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/model-access/google/login") {
    const loginUrl = createGoogleLoginUrl();
    if (!loginUrl) {
      dependencies.sendJson(response, 503, { message: "Google OAuth 환경 변수가 설정되지 않았습니다." });
      return true;
    }
    redirect(response, loginUrl);
    return true;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/model-access/google/callback") {
    const code = requestUrl.searchParams.get("code");
    const state = requestUrl.searchParams.get("state");
    const completed = code && state ? await finishGoogleLogin(code, state, response) : false;
    const destination = `${loadServerRuntimeConfig().allowedOrigin.replace(/\/$/, "")}/?modelLogin=${completed ? "success" : "failed"}`;
    redirect(response, destination);
    return true;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/model-access/logout") {
    logout(request, response);
    dependencies.sendJson(response, 200, { ok: true });
    return true;
  }

  if (request.method === "PUT" && requestUrl.pathname === "/api/model-access/gemini-model") {
    if (!getAuthenticatedUser(request)) {
      dependencies.sendJson(response, 401, { message: "Gemini 모델을 변경하려면 Google 로그인이 필요합니다." });
      return true;
    }
    const input = await dependencies.readBody(request);
    const model = input && typeof input === "object" ? (input as Record<string, unknown>).model : undefined;
    if (typeof model !== "string") {
      dependencies.sendJson(response, 400, { message: "변경할 Gemini 모델을 선택해 주세요." });
      return true;
    }
    await saveSelectedGeminiModel(model);
    dependencies.sendJson(response, 200, await accessState(request));
    return true;
  }

  dependencies.sendJson(response, 404, { message: "모델 접근 API를 찾을 수 없습니다." });
  return true;
}
