import { ProviderError, providerErrorMessage } from "../provider-error.js";
import type { ShotstackRenderStatus } from "../types.js";

type ShotstackResponse = {
  response?: {
    id?: string;
    status?: string;
    url?: string;
    error?: string;
  };
};

function apiBase(environment: "stage" | "v1"): string {
  return `https://api.shotstack.io/edit/${environment}`;
}

/** 렌더 ID별로 어떤 키(개인 키일 수도 있음)로 요청했는지 메모리에만 기억해, 상태 조회 때 URL에 키를 다시 실을 필요가 없게 한다. */
const renderApiKeys = new Map<string, string>();

export async function queueShortFormVideo(
  input: { title: string; script: string; imageUrl: string },
  apiKey: string | undefined,
  environment: "stage" | "v1",
  output: { width: number; height: number },
): Promise<ShotstackRenderStatus> {
  if (!apiKey) {
    throw new ProviderError("SHOTSTACK_API_KEY가 설정되지 않았습니다.", 503);
  }

  const response = await fetch(`${apiBase(environment)}/render`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      timeline: {
        background: "#111714",
        tracks: [
          {
            clips: [{
              asset: {
                type: "text",
                text: `${input.title}\n\n${input.script}`,
                font: {
                  family: "Roboto",
                  color: "#ffffff",
                  size: 42,
                  lineHeight: 1.35,
                  weight: 700,
                },
                alignment: { horizontal: "center", vertical: "bottom" },
                background: { color: "#111714", opacity: 0.72, padding: 28 },
                width: 920,
                height: 720,
              },
              start: 0,
              length: 15,
              position: "bottom",
              offset: { y: 0.06 },
              transition: { in: "fade", out: "fade" },
            }],
          },
          {
            clips: [{
              asset: { type: "image", src: input.imageUrl },
              start: 0,
              length: 15,
              fit: "cover",
              // zoomIn은 1.3배까지 밀고 들어와 화면 가장자리를 크게 먹는다. 사진도 출처 표기도
              // 그만큼 잘려나가므로, 1.1배까지만 움직이는 느린 쪽을 쓴다.
              effect: "zoomInSlow",
            }],
          },
        ],
      },
      output: {
        format: "mp4",
        size: output,
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "Shotstack"));
  }

  const payload = await response.json() as ShotstackResponse;
  const id = payload.response?.id;
  if (!id) throw new ProviderError("Shotstack이 렌더 ID를 반환하지 않았습니다.");
  renderApiKeys.set(id, apiKey);
  return { id, status: "queued" };
}

export async function getShortFormVideoStatus(
  renderId: string,
  fallbackApiKey: string | undefined,
  environment: "stage" | "v1",
): Promise<ShotstackRenderStatus> {
  const apiKey = renderApiKeys.get(renderId) || fallbackApiKey;
  if (!apiKey) {
    throw new ProviderError("SHOTSTACK_API_KEY가 설정되지 않았습니다.", 503);
  }

  const response = await fetch(`${apiBase(environment)}/render/${encodeURIComponent(renderId)}`, {
    headers: { "Accept": "application/json", "x-api-key": apiKey },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "Shotstack"));
  }

  const payload = await response.json() as ShotstackResponse;
  const status = payload.response?.status || "unknown";
  if (status === "done" || status === "failed") renderApiKeys.delete(renderId);
  return {
    id: payload.response?.id || renderId,
    status,
    url: payload.response?.url,
    error: payload.response?.error || undefined,
  };
}
