import { loadContentStudioConfig, publicContentStudioConfig } from "./config.js";
import { ProviderError } from "./provider-error.js";
import { generateCopyWithGemini } from "./providers/gemini-copywriter.js";
import { generateCardNewsImage } from "./providers/pollinations-card-news.js";
import { getShortFormVideoStatus, queueShortFormVideo } from "./providers/shotstack-short-form.js";
import { readGeneratedImage } from "./generated-media-store.js";
import { loadServerRuntimeConfig } from "../deployment/runtime-config.js";
const allowedOrigin = loadServerRuntimeConfig().allowedOrigin;
function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
}
function isSizedString(value, maximumLength) {
    return isNonEmptyString(value) && value.trim().length <= maximumLength;
}
function isHttpsUrl(value) {
    if (!isSizedString(value, 2_048))
        return false;
    try {
        return new URL(value).protocol === "https:";
    }
    catch {
        return false;
    }
}
function isContentBrief(value) {
    if (!value || typeof value !== "object")
        return false;
    const candidate = value;
    return isSizedString(candidate.topic, 2_000)
        && [candidate.audience, candidate.channel, candidate.tone, candidate.goal]
            .every((field) => isSizedString(field, 300));
}
function isImageRequest(value) {
    return Boolean(value && typeof value === "object" && isSizedString(value.prompt, 4_000));
}
function isVideoRequest(value) {
    if (!value || typeof value !== "object")
        return false;
    const candidate = value;
    return isSizedString(candidate.title, 300)
        && isSizedString(candidate.script, 4_000)
        && isHttpsUrl(candidate.imageUrl);
}
export async function handleContentStudioRoute(request, response, requestUrl, dependencies) {
    if (!requestUrl.pathname.startsWith("/api/content-studio"))
        return false;
    const config = loadContentStudioConfig();
    try {
        const mediaMatch = requestUrl.pathname.match(/^\/api\/content-studio\/media\/([^/]+)$/);
        if (request.method === "GET" && mediaMatch) {
            const media = await readGeneratedImage(mediaMatch[1]);
            if (!media) {
                dependencies.sendJson(response, 404, { message: "생성된 이미지 파일을 찾을 수 없습니다." });
                return true;
            }
            response.writeHead(200, {
                "Content-Type": media.mediaType,
                "Content-Length": media.body.byteLength,
                "Cache-Control": "public, max-age=31536000, immutable",
                "Access-Control-Allow-Origin": allowedOrigin,
            });
            response.end(media.body);
            return true;
        }
        if (request.method === "GET" && requestUrl.pathname === "/api/content-studio/config") {
            dependencies.sendJson(response, 200, publicContentStudioConfig(config));
            return true;
        }
        if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/copy") {
            const input = await dependencies.readBody(request);
            if (!isContentBrief(input)) {
                dependencies.sendJson(response, 400, { message: "글 주제와 작성 조건을 모두 입력해 주세요." });
                return true;
            }
            const generated = await generateCopyWithGemini(input, config.gemini.apiKey, config.gemini.model);
            dependencies.sendJson(response, 200, generated);
            return true;
        }
        if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/card-news") {
            const input = await dependencies.readBody(request);
            if (!isImageRequest(input)) {
                dependencies.sendJson(response, 400, { message: "카드뉴스 이미지 프롬프트가 필요합니다." });
                return true;
            }
            const generated = await generateCardNewsImage(input.prompt, config.pollinations.apiKey, config.pollinations.model);
            dependencies.sendJson(response, 200, generated);
            return true;
        }
        if (request.method === "POST" && requestUrl.pathname === "/api/content-studio/short-form") {
            const input = await dependencies.readBody(request);
            if (!isVideoRequest(input)) {
                dependencies.sendJson(response, 400, { message: "제목, 대본, 카드뉴스 이미지가 필요합니다." });
                return true;
            }
            const render = await queueShortFormVideo(input, config.shotstack.apiKey, config.shotstack.environment);
            dependencies.sendJson(response, 202, render);
            return true;
        }
        const statusMatch = requestUrl.pathname.match(/^\/api\/content-studio\/short-form\/([^/]+)$/);
        if (request.method === "GET" && statusMatch) {
            const render = await getShortFormVideoStatus(statusMatch[1], config.shotstack.apiKey, config.shotstack.environment);
            dependencies.sendJson(response, 200, render);
            return true;
        }
        dependencies.sendJson(response, 404, { message: "콘텐츠 스튜디오 API를 찾을 수 없습니다." });
        return true;
    }
    catch (error) {
        if (error instanceof ProviderError) {
            dependencies.sendJson(response, error.statusCode, { message: error.message });
            return true;
        }
        throw error;
    }
}
