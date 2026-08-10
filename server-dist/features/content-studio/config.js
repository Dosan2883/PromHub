export function loadContentStudioConfig() {
    return {
        gemini: {
            apiKey: process.env.GEMINI_API_KEY,
            model: process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash",
        },
        pollinations: {
            apiKey: process.env.POLLINATIONS_API_KEY,
            model: process.env.POLLINATIONS_IMAGE_MODEL?.trim() || "flux",
        },
        shotstack: {
            apiKey: process.env.SHOTSTACK_API_KEY,
            environment: process.env.SHOTSTACK_ENVIRONMENT === "v1" ? "v1" : "stage",
        },
    };
}
export function publicContentStudioConfig(config) {
    return {
        copywriting: {
            provider: "Gemini",
            model: config.gemini.model,
            ready: Boolean(config.gemini.apiKey),
        },
        cardNews: {
            provider: "Pollinations.ai",
            model: config.pollinations.model,
            ready: Boolean(config.pollinations.apiKey),
        },
        shortForm: {
            provider: "Shotstack",
            environment: config.shotstack.environment,
            ready: Boolean(config.shotstack.apiKey),
        },
    };
}
