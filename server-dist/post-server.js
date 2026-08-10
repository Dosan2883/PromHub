import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { handleContentStudioRoute } from "./features/content-studio/content-studio-routes.js";
import { loadServerRuntimeConfig } from "./features/deployment/runtime-config.js";
import { handleStaticWebRoute } from "./features/static-web/static-web-routes.js";
import { isGeneratedPostDetails, isPostMedia, } from "./features/content-studio/types.js";
const runtimeConfig = loadServerRuntimeConfig();
const dataPath = join(runtimeConfig.dataDirectory, "posts.json");
function sendJson(response, statusCode, body) {
    response.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": runtimeConfig.allowedOrigin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    });
    response.end(JSON.stringify(body));
}
async function readPosts() {
    try {
        const storedData = await readFile(dataPath, "utf8");
        const posts = JSON.parse(storedData);
        return Array.isArray(posts) ? posts : [];
    }
    catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT")
            return [];
        throw error;
    }
}
async function savePosts(posts) {
    await mkdir(dirname(dataPath), { recursive: true });
    const temporaryPath = `${dataPath}.tmp`;
    await writeFile(temporaryPath, JSON.stringify(posts, null, 2), "utf8");
    await rename(temporaryPath, dataPath);
}
async function readRequestBody(request) {
    const chunks = [];
    for await (const chunk of request)
        chunks.push(Buffer.from(chunk));
    if (chunks.length === 0)
        return {};
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function isCreatePostInput(value) {
    if (!value || typeof value !== "object")
        return false;
    const candidate = value;
    const hasRequiredFields = [candidate.title, candidate.content, candidate.author].every((field) => typeof field === "string" && field.trim().length > 0);
    const hasValidGeneration = candidate.generation === undefined || isGeneratedPostDetails(candidate.generation);
    const hasValidMedia = candidate.media === undefined || isPostMedia(candidate.media);
    return hasRequiredFields && hasValidGeneration && hasValidMedia;
}
function getPageParameter(value, fallback) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
const server = createServer(async (request, response) => {
    const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    if (request.method === "OPTIONS") {
        sendJson(response, 204, null);
        return;
    }
    try {
        if (request.method === "GET" && requestUrl.pathname === "/api/health") {
            sendJson(response, 200, { status: "ok" });
            return;
        }
        const handledByContentStudio = await handleContentStudioRoute(request, response, requestUrl, {
            readBody: readRequestBody,
            sendJson,
        });
        if (handledByContentStudio)
            return;
        if (request.method === "GET" && requestUrl.pathname === "/api/posts") {
            const page = getPageParameter(requestUrl.searchParams.get("page"), 1);
            const limit = Math.min(getPageParameter(requestUrl.searchParams.get("limit"), 10), 100);
            const posts = (await readPosts()).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
            const totalItems = posts.length;
            const totalPages = Math.max(1, Math.ceil(totalItems / limit));
            const safePage = Math.min(page, totalPages);
            const offset = (safePage - 1) * limit;
            sendJson(response, 200, {
                posts: posts.slice(offset, offset + limit),
                page: safePage,
                totalPages,
                totalItems,
            });
            return;
        }
        if (request.method === "POST" && requestUrl.pathname === "/api/posts") {
            const input = await readRequestBody(request);
            if (!isCreatePostInput(input)) {
                sendJson(response, 400, { message: "title, content, author는 비어 있지 않은 문자열이어야 합니다." });
                return;
            }
            const post = {
                id: randomUUID(),
                title: input.title.trim(),
                content: input.content.trim(),
                author: input.author.trim(),
                createdAt: new Date().toISOString(),
                ...(input.generation ? { generation: input.generation } : {}),
                ...(input.media ? { media: input.media } : {}),
            };
            const posts = await readPosts();
            posts.push(post);
            await savePosts(posts);
            sendJson(response, 201, post);
            return;
        }
        if (requestUrl.pathname === "/api" || requestUrl.pathname.startsWith("/api/")) {
            sendJson(response, 404, { message: "요청한 API를 찾을 수 없습니다." });
            return;
        }
        const handledByStaticWeb = await handleStaticWebRoute(request, response, requestUrl, runtimeConfig.webDirectory);
        if (handledByStaticWeb)
            return;
        sendJson(response, 404, { message: "요청한 파일을 찾을 수 없습니다." });
    }
    catch (error) {
        console.error(error);
        sendJson(response, 500, { message: "서버 처리 중 오류가 발생했습니다." });
    }
});
server.listen(runtimeConfig.port, runtimeConfig.host, () => {
    console.log(`PromHub server is listening on http://${runtimeConfig.host}:${runtimeConfig.port}`);
});
