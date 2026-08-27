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

/**
 * 자막 글꼴. 기본 글꼴에는 한글 글자가 없어 자막이 대체 글꼴로 깨져 나온다.
 * 렌더 쪽이 파일을 받아갈 수 있게 공개 주소로 준다.
 *
 * family는 파일명이 아니라 글꼴 파일 안에 적힌 이름이어야 한다 — 여기서는 NanumGothic.
 * 틀리면 다시 조용히 대체 글꼴로 떨어진다.
 */
const CAPTION_FONT = {
  src: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/nanumgothic/NanumGothic-Bold.ttf",
  family: "NanumGothic",
};

/** 자막 상자. 글자 크기와 폭에서 높이를 계산하므로 한곳에서 함께 정한다. */
const CAPTION = {
  width: 920,
  fontSize: 34,
  lineHeight: 1.35,
  padding: 24,
  /** 대본이 유난히 길 때 화면을 다 덮지 않도록 둔 상한. */
  maxHeight: 720,
};

/**
 * 자막 상자 높이. 배경은 글자가 아니라 상자 전체를 채우므로,
 * 높이를 고정해 두면 짧은 대본에서도 큰 검은 판이 남는다. 줄 수를 세어 맞춘다.
 *
 * 한글은 글자 폭이 글자 크기와 거의 같다. 영문·숫자는 그보다 좁아 실제보다
 * 줄을 넉넉히 잡는데, 모자라 잘리는 것보다 남는 편이 낫다.
 */
function captionHeight(text: string): number {
  const perLine = Math.max(1, Math.floor(CAPTION.width / CAPTION.fontSize));
  const lines = text.split("\n")
    .reduce((total, line) => total + Math.max(1, Math.ceil(line.length / perLine)), 0);
  const needed = Math.round(lines * CAPTION.fontSize * CAPTION.lineHeight) + CAPTION.padding * 2;
  return Math.min(needed, CAPTION.maxHeight);
}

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

  const caption = `${input.title}\n\n${input.script}`;
  const response = await fetch(`${apiBase(environment)}/render`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      timeline: {
        fonts: [{ src: CAPTION_FONT.src }],
        background: "#111714",
        tracks: [
          {
            clips: [{
              asset: {
                type: "text",
                text: caption,
                font: {
                  family: CAPTION_FONT.family,
                  color: "#ffffff",
                  size: CAPTION.fontSize,
                  lineHeight: CAPTION.lineHeight,
                  weight: 700,
                },
                alignment: { horizontal: "center", vertical: "bottom" },
                background: { color: "#111714", opacity: 0.72, padding: CAPTION.padding },
                width: CAPTION.width,
                height: captionHeight(caption),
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
