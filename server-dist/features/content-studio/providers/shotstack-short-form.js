import { ProviderError, providerErrorMessage } from "../provider-error.js";
function apiBase(environment) {
    return `https://api.shotstack.io/edit/${environment}`;
}
export async function queueShortFormVideo(input, apiKey, environment) {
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
                                effect: "zoomIn",
                            }],
                    },
                ],
            },
            output: {
                format: "mp4",
                size: { width: 1080, height: 1920 },
            },
        }),
        signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
        throw new ProviderError(await providerErrorMessage(response, "Shotstack"));
    }
    const payload = await response.json();
    const id = payload.response?.id;
    if (!id)
        throw new ProviderError("Shotstack이 렌더 ID를 반환하지 않았습니다.");
    return { id, status: "queued" };
}
export async function getShortFormVideoStatus(renderId, apiKey, environment) {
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
    const payload = await response.json();
    return {
        id: payload.response?.id || renderId,
        status: payload.response?.status || "unknown",
        url: payload.response?.url,
        error: payload.response?.error || undefined,
    };
}
