export class ProviderError extends Error {
    statusCode;
    constructor(message, statusCode = 502) {
        super(message);
        this.statusCode = statusCode;
    }
}
export async function providerErrorMessage(response, provider) {
    const fallback = `${provider} 요청에 실패했습니다. (${response.status})`;
    try {
        const payload = await response.json();
        return payload.error?.message || payload.message || fallback;
    }
    catch {
        return fallback;
    }
}
