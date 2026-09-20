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
// ⚠️ 마크는 여기 있던 것을 brand-mark.ts 로 옮겼다 — 상단바·04 다이어그램이 같은 것을
//    쓰게 되면서 세 벌이 될 뻔했다(40절 · 75절).
import { brandMark } from "../brand/brand-mark";
import { startPhotoSlides } from "./photo-slides";

const MARK = brandMark("landing__mark");

/**
 * ⚠️⚠️ **랜딩과 로그인이 함께 쓰는 소개 문구 — 여기 한 벌만 둔다(87절).**
 *
 * 인증 시안이 왼쪽 패널에 **같은 문자열 다섯**(제목 두 줄 · 본문 · 사실 셋)을 그대로 쓴다.
 * `auth.ts` 에 옮겨 적었으면 **두 벌**이 되고, 문구를 고칠 때 한쪽만 고치게 된다 — 40절
 * 「막는 길은 가져다 쓰는 것(import)이거나 검사로 세우는 것뿐」.
 * ⚠️ 기능 간 import 를 여는 것이 맞다 — `photo-slides.ts` 가 이미 `gallery/` 를 그렇게 쓴다.
 *
 * ⚠️⚠️ **홈도 여기서 가져간다(114절).** 예전에는 `home.ts` 가 제목과 본문을 **박아 두고 있었다** —
 *    위 주석이 40절을 근거로 「두 벌이 되면 한쪽만 고치게 된다」고 적어 둔 바로 그 상태였다.
 *    **주석이 있어도 안 막혔다.** 이제 셋(랜딩 · 로그인 · 홈)이 이 한 벌을 쓴다.
 */
export const INTRO_TITLE_LINES = ["하나의 주제로", "모든 채널을 채우다"];
/**
 * ⚠️ **숏폼을 빼고 「편집」을 넣었다(114절).** 숏폼은 `6df158c` 에서 **자동 생성이 걷히고
 * MP4 업로드로 바뀌었는데** 이 문장은 「숏폼까지 한 번에」라고 남아 있었다.
 */
export const INTRO_LEAD = "주제만 넣으면 문구와 카드뉴스가 자동으로 만들어집니다. 편집까지 마친 홍보물을 채널에 한 번에 내보냅니다.";
/**
 * 요약 3줄.
 *
 * ⚠️ 둘째 줄에서 **숏폼을 뺐다**(114절) — 자동 생성되는 것은 문구와 카드뉴스뿐이다.
 * ⚠️⚠️ **셋째 줄에서 「4개」를 뺐다**(114절 7-3). 시안 README v2E 항목 20 이
 *    「**채널 수는 넷으로 고정**」이라 적고 「검수 후 4개 채널 동시 배포」를 못 박았는데,
 *    **팀이 「다채널」로 정했다.** 수를 박으면 채널이 늘 때 이 줄부터 틀린다.
 *    ⚠️ **시안과 갈라진 자리다** — 시안을 안 고치므로 여기 적어 둔다.
 * ⚠️ 04 배포 그림의 「4개 채널 대기」는 **그대로 둔다** — 그것은 약속이 아니라
 *    **그 그림에 실제로 그려진 아이콘 넷**을 가리키는 설명이다(`DEPLOY_NODES`).
 */
export const SUMMARY = [
  "한국관광공사 오픈 API 연동",
  "문구 · 카드뉴스 자동 생성",
  // ⚠️ 「검수」→「검토」(116절) — 스튜디오 STEP_NAMES 와 같은 말. 「검수」는 규격 검사를 뜻하는데 그 자리에서 하는 일은 읽고 고치는 것이다.
  "검토 후 다채널 동시 배포",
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
        <h1 class="landing__title" id="landing-title">${INTRO_TITLE_LINES.join("<br>")}</h1>
        <p class="landing__lead">${escapeHtml(INTRO_LEAD)}</p>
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
