import { ProviderError, providerErrorMessage } from "../provider-error.js";

/**
 * 렌더 서버는 사진을 인터넷 너머에서 받아가므로, 주소를 알려주려면 우리 서버가
 * 밖에서 닿는 곳에 있어야 한다. 개발 중에는 그렇지 못하고 배포 환경마다 설정이 달라진다.
 *
 * 그래서 주소를 알려주는 대신 파일을 직접 올린다. Shotstack이 자기 저장소에 두고
 * 주소를 만들어 주므로, 우리 서버가 어디에 있든 상관이 없어진다.
 */

type UploadResponse = {
  data?: { attributes?: { id?: string; url?: string } };
};

type SourceResponse = {
  data?: { attributes?: { status?: string; source?: string; error?: string } };
};

function ingestBase(environment: "stage" | "v1"): string {
  return `https://api.shotstack.io/ingest/${environment}`;
}

/** 올린 파일이 쓸 수 있게 될 때까지의 대기. 사진 한 장이라 대개 몇 초면 끝난다. */
const POLL_INTERVAL_MS = 1_500;
const POLL_ATTEMPTS = 20;

async function requestSignedUpload(
  apiKey: string,
  environment: "stage" | "v1",
): Promise<{ id: string; uploadUrl: string }> {
  const response = await fetch(`${ingestBase(environment)}/upload`, {
    method: "POST",
    headers: { "Accept": "application/json", "x-api-key": apiKey },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new ProviderError(await providerErrorMessage(response, "Shotstack"));
  }
  const payload = await response.json() as UploadResponse;
  const id = payload.data?.attributes?.id;
  const uploadUrl = payload.data?.attributes?.url;
  if (!id || !uploadUrl) {
    throw new ProviderError("Shotstack이 업로드 주소를 반환하지 않았습니다.");
  }
  return { id, uploadUrl };
}

async function putImage(uploadUrl: string, image: Buffer, mediaType: string): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": mediaType },
    body: new Uint8Array(image),
    signal: AbortSignal.timeout(120_000),
  });
  // 서명된 저장소 주소라 실패해도 JSON을 주지 않는다. 상태 코드만 전한다.
  if (!response.ok) {
    throw new ProviderError(`Shotstack에 사진을 올리지 못했습니다. (${response.status})`);
  }
}

async function waitForSource(
  id: string,
  apiKey: string,
  environment: "stage" | "v1",
): Promise<string> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const response = await fetch(`${ingestBase(environment)}/sources/${encodeURIComponent(id)}`, {
      headers: { "Accept": "application/json", "x-api-key": apiKey },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new ProviderError(await providerErrorMessage(response, "Shotstack"));
    }
    const attributes = (await response.json() as SourceResponse).data?.attributes;
    if (attributes?.source) return attributes.source;
    if (attributes?.status === "failed") {
      throw new ProviderError(attributes.error || "Shotstack이 올린 사진을 처리하지 못했습니다.");
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new ProviderError("Shotstack이 올린 사진을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요.");
}

/** 사진을 Shotstack에 올리고, 렌더에서 쓸 수 있는 주소를 돌려준다. */
export async function ingestRenderImage(
  image: Buffer,
  mediaType: string,
  apiKey: string,
  environment: "stage" | "v1",
): Promise<string> {
  const { id, uploadUrl } = await requestSignedUpload(apiKey, environment);
  await putImage(uploadUrl, image, mediaType);
  return waitForSource(id, apiKey, environment);
}
