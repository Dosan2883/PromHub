export class ProviderError extends Error {
  constructor(
    message: string,
    readonly statusCode: number = 502,
  ) {
    super(message);
  }
}

export async function providerErrorMessage(response: Response, provider: string): Promise<string> {
  const fallback = `${provider} 요청에 실패했습니다. (${response.status})`;
  try {
    const payload = await response.json() as {
      error?: { message?: string };
      message?: string;
    };
    return payload.error?.message || payload.message || fallback;
  } catch {
    return fallback;
  }
}

/** 이미지 생성 API가 순간적으로 503을 던지는 경우가 있어, 배치 하나를 통째로 실패시키지 않도록 개별 항목을 재시도한다. */
export async function withRetry<T>(task: () => Promise<T>, attempts = 3, delayMs = 1_500): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
