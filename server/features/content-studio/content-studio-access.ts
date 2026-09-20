const protectedPaths = new Set([
  "/api/content-studio/source-image",
  "/api/content-studio/models",
  "/api/content-studio/copy",
  "/api/content-studio/card-news",
]);

/** 서버 키나 서버 측 이미지 프록시를 쓰는 경로는 제작 계정 세션을 요구한다. */
export function requiresContentStudioAuthentication(pathname: string): boolean {
  return protectedPaths.has(pathname);
}
