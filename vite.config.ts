import { defineConfig, loadEnv, type Plugin } from "vite";

/**
 * ⚠️ 이 파일은 팀원이 만든 자리다(`59bce3e` 「Add mobile app support」).
 *    84절에서 **아이콘과 매니페스트 문구만** 고쳤다 — 플러그인 구조는 그대로다.
 *
 * ⚠️⚠️ **옛 아이콘은 다른 브랜드였다** — 바탕 `#171914` · 점 `#d9ff57`(라임) ·
 *    획 `#ff765d`(주황)에 **P 도형도 우리 마크가 아니었다.** 화면 안 로고는 이미
 *    `brand-mark.ts` 한 벌로 모아 뒀는데(75절) **탭 아이콘만 옛것으로 남아 있었다.**
 *
 * ⚠️ `mobile/app.config.ts` 의 `icon.png` 은 아래 SVG 를 **래스터화한 것**이라고
 *    그쪽 주석이 적어 두었다. **그것은 팀원 영역이라 안 고쳤다** — 한동안 갈린다(84절).
 */
const mobileManifest = JSON.stringify({
  id: "/",
  name: "PromHub 관광 홍보물 통합 스튜디오",
  short_name: "PromHub",
  // ⚠️ 숏폼을 뺐다(114절) — index.html 의 description·og·twitter 와 **네 벌**이라 함께 고친다.
  description: "한국관광공사 관광 데이터로 문구와 카드뉴스를 한 번에 만들고 채널로 내보내는 스튜디오",
  lang: "ko-KR",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "portrait-primary",
  background_color: "#ffffff",
  theme_color: "#6e4bff",
  categories: ["productivity", "business", "social"],
  icons: [
    { src: "/promhub-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
    { src: "/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  ],
});

/**
 * 앱 타일 — 시안 Assets 절 그대로다. 모서리 반경 **변의 22%**(512 × 0.22 ≈ 112),
 * 배경 `linear-gradient(135deg, #7C5CFF, #5B3BE0)`, **흰 마크에 여백 20%**.
 *
 * ⚠️ 도형은 `src/features/brand/brand-mark.ts` 와 **같은 윤곽**이다. 거기는 `currentColor` 라
 *    문자열로 못 가져오므로 값만 맞춘다 — ⚠️ **한쪽을 고치면 여기도 고쳐야 하는 자리다.**
 *
 * ⚠️⚠️ **기둥과 볼을 한 path 로 합쳤다.** 저쪽은 `rect`(16~33) 와 `path`(33~) 로 나뉘어 있는데,
 *    타일은 `scale(2.7429)` 라는 **분수 배율**이라 x=33 경계가 픽셀 사이에 떨어져
 *    **흰 선이 세로로 보였다**(실측 — 배율이 정수인 화면 안 로고에서는 안 보인다).
 *    윤곽은 같고 **안쪽 경계만 없앴다.**
 * ⚠️ 카운터는 **뚫는다**(`fill-rule="evenodd"`). 시안은 `#6B4CE8` 로 칠하라고 적었지만
 *    그라데이션 위에 **평평한 조각**이 박힌다 — 뚫으면 뒤 그라데이션이 이어진다(75절).
 * ⚠️ 100×112 뷰박스를 512 안에 넣는다 — 높이로 맞춰 `307.2 / 112 = 2.7429`,
 *    가로 여백은 `(512 − 274.29) / 2 = 118.86`.
 */
const mobileIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="promhub-tile" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7C5CFF"/>
        <stop offset="1" stop-color="#5B3BE0"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="112" fill="url(#promhub-tile)"/>
    <g transform="translate(118.86 102.4) scale(2.7429)" fill="#FFFFFF">
      <path fill-rule="evenodd" d="M21 8 H62 A36 36 0 0 1 62 80 H33 V99 A5 5 0 0 1 28 104 H21 A5 5 0 0 1 16 99 V13 A5 5 0 0 1 21 8 Z M50 26 H70 A8 8 0 0 1 78 34 V54 A8 8 0 0 1 70 62 H50 A8 8 0 0 1 42 54 V34 A8 8 0 0 1 50 26 Z"/>
      <rect x="47" y="31" width="14" height="5" rx="2.5"/>
      <rect x="64" y="31" width="7" height="5" rx="2.5"/>
      <circle cx="60" cy="47" r="6.5"/>
      <path d="M49 62 C 49 55 54 51 60 51 C 67 51 72 55 72 62 Z"/>
    </g>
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
