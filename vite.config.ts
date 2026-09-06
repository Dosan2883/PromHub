import { defineConfig, loadEnv, type Plugin } from "vite";

const mobileManifest = JSON.stringify({
  id: "/",
  name: "PromHub AI 콘텐츠 스튜디오",
  short_name: "PromHub",
  description: "AI로 카피, 카드뉴스, 숏폼을 만들고 저장하는 모바일 콘텐츠 스튜디오",
  lang: "ko-KR",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "portrait-primary",
  background_color: "#f2f0e8",
  theme_color: "#171914",
  categories: ["productivity", "business", "social"],
  icons: [{
    src: "/promhub-icon.svg",
    sizes: "any",
    type: "image/svg+xml",
    purpose: "any maskable",
  }],
});

const mobileIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="112" fill="#171914"/>
    <circle cx="385" cy="127" r="58" fill="#d9ff57"/>
    <path d="M105 116h142c92 0 153 48 153 132 0 85-61 135-153 135h-45v68h-97V116Zm97 82v103h40c39 0 61-18 61-52 0-33-22-51-61-51h-40Z" fill="#f8f6ef"/>
    <path d="m352 342 55 55" stroke="#ff765d" stroke-width="34" stroke-linecap="round"/>
  </svg>`;

function mobileAssetsPlugin(): Plugin {
  return {
    name: "promhub-mobile-assets",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split("?", 1)[0];
        if (path === "/manifest.webmanifest") {
          response.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
          response.end(mobileManifest);
          return;
        }
        if (path === "/promhub-icon.svg") {
          response.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
          response.end(mobileIcon);
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: mobileManifest });
      this.emitFile({ type: "asset", fileName: "promhub-icon.svg", source: mobileIcon });
    },
  };
}

export default defineConfig(({ mode }) => {
  /**
   * 설정값은 셸 환경변수와 .env.local 양쪽에서 읽는다.
   * 셸에만 두면 개발 서버를 어떻게 띄우느냐에 따라 켜지기도 하고 안 켜지기도 한다 —
   * 편집기나 도구가 대신 띄우면 export 한 값이 넘어가지 않아 프록시가 조용히 빠진다.
   * .env.local 은 .gitignore 대상이라 각자의 주소를 저장소에 올리지 않고 둘 수 있다.
   */
  const fileEnv = loadEnv(mode, process.cwd(), "PROMHUB_");
  const read = (key: string): string | undefined =>
    (process.env[key] ?? fileEnv[key])?.trim() || undefined;

  const apiTarget = read("PROMHUB_API_TARGET") ?? "http://localhost:3000";

  /**
   * 관광 데이터 조회만 다른 API 서버로 보낼 때 쓰는 개발 전용 설정.
   * 로컬에는 관광공사 인증키가 없고 배포된 서버에는 아직 최신 기능이 없을 때,
   * 사진 목록만 원격에서 읽고 나머지는 로컬 서버가 처리하도록 나눈다.
   * 개인 API 키가 실리는 /api/content-studio 요청은 언제나 apiTarget으로만 간다.
   */
  const tourismApiTarget = read("PROMHUB_TOURISM_API_TARGET");

  return {
    plugins: [mobileAssetsPlugin()],
    server: {
      proxy: {
        // 더 구체적인 경로를 먼저 둔다. 설정하지 않으면 이 항목 자체가 생기지 않아
        // 모든 /api 요청이 기존처럼 apiTarget 한 곳으로 간다.
        ...(tourismApiTarget ? { "/api/tourism-data": { target: tourismApiTarget, changeOrigin: true } } : {}),
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
