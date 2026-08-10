export function isGeneratedPostDetails(value) {
    if (!value || typeof value !== "object")
        return false;
    const candidate = value;
    return candidate.provider === "gemini"
        && typeof candidate.model === "string"
        && typeof candidate.topic === "string"
        && typeof candidate.cardNewsPrompt === "string"
        && typeof candidate.shortFormScript === "string"
        && Array.isArray(candidate.hashtags)
        && candidate.hashtags.every((item) => typeof item === "string");
}
export function isPostMedia(value) {
    if (!value || typeof value !== "object")
        return false;
    const candidate = value;
    return [candidate.cardNewsImageUrl, candidate.shortFormVideoUrl, candidate.shotstackRenderId]
        .every((item) => item === undefined || typeof item === "string");
}
