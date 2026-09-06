export class ProviderError extends Error {
  constructor(
    message: string,
    readonly statusCode: number = 502,
  ) {
    super(message);
  }
}

/**
 * 바깥 서비스가 준 상태 코드 중 그대로 전할 것을 고른다.
 *
 * ⚠️ 429는 반드시 살려야 한다. 「좀 있다 다시 오라」와 「상대가 고장났다」는 대응이 정반대인데,
 * 전부 502로 뭉개면 그 둘을 구분할 방법이 아예 사라진다 —
 * 무료 등급은 분당 호출 수가 걸리므로 이 구분이 실제로 자주 필요하다.
 *
 * ⚠️ 401·403·404는 그대로 전하지 않는다. 우리 화면에서 401은 「PromHub 에 로그인하라」는 뜻이라,
 * 남의 서비스 키가 틀린 것을 그 숫자로 전하면 엉뚱하게 로그인 문제로 읽힌다.
 * 그런 것들은 502(바깥이 실패했다)로 남긴다 — 왜 실패했는지는 메시지에 실려 간다.
 */
export function upstreamStatus(status: number): number {
  return status === 429 ? 429 : 502;
}

/**
 * 한도에 걸렸을 때 화면에 띄울 말.
 *
 * 바깥 서비스가 주는 말은 영어 기술 용어다 — Google 은 「Resource has been exhausted
 * (e.g. check quota).」라고 한다. 이 화면을 쓰는 사람은 지자체 홍보 담당자라,
 * 그 말을 보면 고장난 줄 알고 계속 다시 누른다. 그게 한도를 더 밀어붙인다.
 *
 * 그래서 429일 때만 우리말로 바꾸고, 무엇을 하면 되는지까지 적는다.
 * 429인지 알 수 있게 된 덕분에 할 수 있는 일이다 — 예전에는 전부 502로 뭉개져 고를 수가 없었다.
 */
export function rateLimitMessage(provider: string): string {
  return `${provider} 무료 사용 한도에 걸렸습니다. 1분쯤 뒤에 다시 시도해 주세요.`;
}

/**
 * 실패한 응답을 ProviderError 로 옮긴다.
 *
 * 상태 코드를 함께 넘기는 것이 요점이다. 예전에는 부르는 쪽마다 메시지만 넘겨
 * 기본값 502가 붙었고, Google 이 보낸 429가 소리 없이 502로 바뀌어 나갔다.
 * 손으로 옮겨 적는 자리를 없애 같은 실수가 다시 나지 않게 한다.
 */
export async function providerFailure(response: Response, provider: string): Promise<ProviderError> {
  if (response.status === 429) return new ProviderError(rateLimitMessage(provider), 429);
  return new ProviderError(await providerErrorMessage(response, provider), upstreamStatus(response.status));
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

/**
 * 다시 걸어도 결과가 달라지지 않는 실패.
 *
 * 한도 초과가 그렇다. 제한은 분 단위인데 재시도는 1.5초 뒤라 반드시 또 걸리고,
 * 거절당한 요청도 호출 수에 들어가는 것이 보통이라 남은 한도를 더 깎는다 —
 * 4.5초를 버리면서 구덩이를 두 번 더 파는 셈이다.
 *
 * 여기서 바로 손을 떼면 「한도에 걸렸습니다. 1분쯤 뒤에」가 즉시 뜬다.
 * 기다리는 일은 화면을 붙잡아 두는 것보다 사람에게 맡기는 편이 낫다.
 */
function pointlessToRetry(error: unknown): boolean {
  return error instanceof ProviderError && error.statusCode === 429;
}

/** 이미지 생성 API가 순간적으로 503을 던지는 경우가 있어, 배치 하나를 통째로 실패시키지 않도록 개별 항목을 재시도한다. */
export async function withRetry<T>(task: () => Promise<T>, attempts = 3, delayMs = 1_500): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (pointlessToRetry(error)) break;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
