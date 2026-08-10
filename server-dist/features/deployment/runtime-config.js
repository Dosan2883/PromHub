import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const currentDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = join(currentDirectory, "..", "..", "..");
function positivePort(value) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}
function configuredValue(value, fallback) {
    return value?.trim() || fallback;
}
export function loadServerRuntimeConfig() {
    return {
        port: positivePort(process.env.PORT) ?? positivePort(process.env.PROMHUB_PORT) ?? 3000,
        host: configuredValue(process.env.PROMHUB_HOST, "0.0.0.0"),
        allowedOrigin: configuredValue(process.env.PROMHUB_ALLOWED_ORIGIN, "http://127.0.0.1:5173"),
        dataDirectory: configuredValue(process.env.PROMHUB_DATA_DIR, join(projectDirectory, "data")),
        webDirectory: configuredValue(process.env.PROMHUB_WEB_DIR, join(projectDirectory, "dist")),
    };
}
