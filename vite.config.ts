import { defineConfig, type Plugin } from "vite";

const apiTarget = process.env.PROMHUB_API_TARGET?.trim() || "http://localhost:3000";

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

export default defineConfig({
  plugins: [mobileAssetsPlugin()],
  server: {
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
