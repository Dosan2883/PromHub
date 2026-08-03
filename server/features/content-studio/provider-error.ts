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
