/**
 * 로그인 전 첫 화면 — 랜딩. 상단바 없음 · 스크롤 없음 · 한 화면.
 * design-reference/home/README.md 「A. 로그인 전 — 랜딩」을 그대로 옮긴다. 결정문 71절.
 *
 * ⚠️ `.landing__photos` 와 하단 바는 photo-slides 가 채운다(72절). 사진이 0장이어도
 *    (관광공사 키가 없는 서버는 503) 배경 --home-ink 위에 어둠막·비네트·틴트 셋이
 *    그대로 깔려 글자가 읽힌다 — 통과 기준 「사진 없이 글자가 읽힌다」가 요구하는 상태다.
 *
 * ⚠️ 여기서 쓰는 화면 이동은 promhub:navigate 하나뿐이다. main.ts 의 권한 판정은 그대로다 —
 *    랜딩은 로그인·회원가입 둘만 보내고 둘 다 login 화면이라 판정에 걸릴 것이 없다.
 */
import { startPhotoSlides } from "./photo-slides";

/**
 * 로고 마크. assets/promhub-mark-white.svg 와 같은 도형인데 한 군데가 다르다 —
 * ⚠️ 원본은 P 의 카운터를 #14121C 사각으로 **칠해서** 사진 위에 단색 타일이 박힌다.
 *    여기서는 fill-rule="evenodd" 복합 패스로 **뚫어서** 뒤의 사진·어둠막이 비친다.
 *    전부 currentColor 라 색은 .landing 의 color(--paper) 하나가 정한다.
 */
const MARK = `
      <svg class="landing__mark" viewBox="0 0 100 112" aria-hidden="true" focusable="false">
        <rect x="16" y="8" width="17" height="96" rx="5" fill="currentColor"/>
        <path fill="currentColor" fill-rule="evenodd"
          d="M33 8 H62 A36 36 0 0 1 62 80 H33 Z M50 26 H70 A8 8 0 0 1 78 34 V54 A8 8 0 0 1 70 62 H50 A8 8 0 0 1 42 54 V34 A8 8 0 0 1 50 26 Z"/>
        <rect x="47" y="31" width="14" height="5" rx="2.5" fill="currentColor"/>
        <rect x="64" y="31" width="7" height="5" rx="2.5" fill="currentColor"/>
        <circle cx="60" cy="47" r="6.5" fill="currentColor"/>
        <path d="M49 62 C 49 55 54 51 60 51 C 67 51 72 55 72 62 Z" fill="currentColor"/>
      </svg>`;

/** 요약 3줄. README v2E 항목 20 — 채널 수는 넷으로 고정한다. */
const SUMMARY = [
  "한국관광공사 오픈 API 연동",
  "문구 · 카드뉴스 · 숏폼 자동 생성",
  "검수 후 4개 채널 동시 배포",
];

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

export function mountLanding(root: HTMLElement): void {
  root.innerHTML = `
    <section class="landing" aria-labelledby="landing-title">
      <div class="landing__photos" aria-hidden="true"></div>
      <div class="landing__scrim" aria-hidden="true"></div>
      <div class="landing__vignette" aria-hidden="true"></div>
      <div class="landing__tint" aria-hidden="true"></div>
      <div class="landing__inner">
        <div class="landing__brand">${MARK}
          <span class="landing__wordmark">Prom<span class="landing__wordmark-hub">Hub</span></span>
        </div>
        <h1 class="landing__title" id="landing-title">하나의 주제로<br>모든 채널을 채우다</h1>
        <p class="landing__lead">한국관광공사 관광 데이터를 기반으로 축제와 관광지 홍보물을 자동으로 만듭니다. 문구부터 카드뉴스, 숏폼까지 한 번에.</p>
        <div class="landing__actions">
          <button class="landing__cta landing__cta--primary" type="button" data-screen="login" data-auth-tab="login">로그인</button>
          <button class="landing__cta landing__cta--secondary" type="button" data-screen="login" data-auth-tab="signup">회원가입</button>
        </div>
        <ul class="landing__summary">${SUMMARY.map((item) => `
          <li>${escapeHtml(item)}</li>`).join("")}
        </ul>
      </div>
      <!-- 하단 바 — 캡션과 슬라이드 표시기. photo-slides 가 채우고 hidden 을 푼다. -->
      <div class="landing__foot" hidden>
        <span class="landing__caption"></span>
        <div class="landing__dots" role="presentation"></div>
      </div>
    </section>`;

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    // <html>의 data-screen 까지 올라가지 않도록 button 으로 한정한다 — home.ts 와 같은 이유.
    const trigger = target?.closest<HTMLElement>("button[data-screen]");
    const screen = trigger?.dataset.screen;
    if (!screen) return;
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
    // 「회원가입」은 로그인 화면으로 간 뒤 가입 탭을 연다. auth.ts 가 이 이벤트를 듣는다.
    const tab = trigger?.dataset.authTab;
    if (tab) window.dispatchEvent(new CustomEvent("promhub:auth-tab", { detail: { tab } }));
  });

  // region 을 안 넘긴다 — 랜딩은 전국에서 무작위로 뽑는다(72절).
  startPhotoSlides(root, { prefix: "landing", screen: "landing" });
}
