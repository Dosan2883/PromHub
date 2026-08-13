type ErrorPayload = {
  message?: unknown;
  error?: unknown;
};

const MAX_RESPONSE_PREVIEW_LENGTH = 180;

function errorMessageFromPayload(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const candidate = payload as ErrorPayload;
  if (typeof candidate.message === "string" && candidate.message.trim()) {
    return candidate.message.trim();
  }
  if (typeof candidate.error === "string" && candidate.error.trim()) {
    return candidate.error.trim();
  }
  if (candidate.error && typeof candidate.error === "object") {
    const nestedMessage = (candidate.error as ErrorPayload).message;
    if (typeof nestedMessage === "string" && nestedMessage.trim()) {
      return nestedMessage.trim();
    }
  }
  return undefined;
}

function responsePreview(body: string): string | undefined {
  const normalized = body.replace(/\s+/g, " ").trim();
  if (!normalized) return undefined;
  const preview = normalized.slice(0, MAX_RESPONSE_PREVIEW_LENGTH);
  return normalized.length > preview.length ? `${preview}…` : preview;
}

export async function readJsonResponse<T>(response: Response, failureMessage: string): Promise<T> {
  const responseBody = await response.text();

  if (!responseBody.trim()) {
    throw new Error(
      `${failureMessage} (${response.status}): 서버가 빈 응답을 반환했습니다. Azure API 실행 상태와 요청 경로를 확인해 주세요.`,
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(responseBody);
  } catch {
    const contentType = response.headers.get("content-type") || "알 수 없는 형식";
    const preview = responsePreview(responseBody);
    throw new Error(
      `${failureMessage} (${response.status}): 서버가 JSON이 아닌 응답(${contentType})을 반환했습니다.${preview ? ` 응답: ${preview}` : ""}`,
    );
  }

  if (!response.ok) {
    throw new Error(errorMessageFromPayload(payload) || `${failureMessage} (${response.status})`);
  }

  return payload as T;
}
