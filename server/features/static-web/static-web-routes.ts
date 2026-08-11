import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve } from "node:path";

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".webp", "image/webp"],
]);

function safeFilePath(webDirectory: string, pathname: string): string | undefined {
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }

  const requestedPath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  const filePath = resolve(webDirectory, requestedPath);
  const relativePath = relative(webDirectory, filePath);
  if (relativePath.startsWith("..") || isAbsolute(relativePath)) return undefined;
  return filePath;
}

async function readStaticFile(filePath: string): Promise<Buffer | undefined> {
  try {
    return await readFile(filePath);
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && ["EISDIR", "ENOENT"].includes(String(error.code))) {
      return undefined;
    }
    throw error;
  }
}

function sendFile(request: IncomingMessage, response: ServerResponse, filePath: string, body: Buffer): void {
  const extension = extname(filePath).toLowerCase();
  response.writeHead(200, {
    "Content-Type": contentTypes.get(extension) || "application/octet-stream",
    "Content-Length": body.byteLength,
    "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=31536000, immutable",
  });
  response.end(request.method === "HEAD" ? undefined : body);
}

export async function handleStaticWebRoute(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  webDirectory: string,
): Promise<boolean> {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (requestUrl.pathname === "/api" || requestUrl.pathname.startsWith("/api/")) return false;

  const requestedFilePath = safeFilePath(webDirectory, requestUrl.pathname);
  if (!requestedFilePath) return false;

  const requestedFile = await readStaticFile(requestedFilePath);
  if (requestedFile) {
    sendFile(request, response, requestedFilePath, requestedFile);
    return true;
  }

  if (extname(requestUrl.pathname)) return false;
  const indexPath = resolve(webDirectory, "index.html");
  const indexFile = await readStaticFile(indexPath);
  if (!indexFile) return false;
  sendFile(request, response, indexPath, indexFile);
  return true;
}
