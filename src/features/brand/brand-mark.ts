/**
 * PromHub 로고 마크 — **랜딩 · 상단바 · 홈 워크플로 칩 셋이 함께 쓴다.**
 *
 * ⚠️ ②-A 가 랜딩에 인라인으로 넣었고 상단바는 단색 원이라 **두 벌**이었다(74절 미결).
 *    ④ 에서 04 배포 다이어그램이 세 번째로 필요해지면서 여기로 모았다 — 40절
 *    「막는 길은 가져다 쓰는 것(import)이거나 검사로 세우는 것뿐」. 75절.
 *
 * ⚠️⚠️ **배포 다이어그램이 워크플로 칩으로 바뀌었다 — 여전히 셋이다.**
 *    82절에서 04 를 받은 조각으로 갈았는데, 그 조각의 중앙 칩(02·03·04 가 공유)이
 *    **같은 P 마크를 인라인으로 들고 왔다** — 기둥·볼·진행 토막·머리·어깨가 전부 일치하고
 *    **카운터를 칠하는 것과 색을 못 박은 것**만 달랐다. 그대로 붙였으면 **네 벌째**가 됐다.
 *    ⚠️ 「04 가 빠지니 둘이 된다」로 셀 뻔했으나 **자리가 옮겨졌을 뿐 셋 그대로**다.
 *
 * ⚠️ 카운터(P 의 볼 안쪽)를 `fill-rule="evenodd"` 로 **뚫는다.**
 *    `assets/promhub-mark-white.svg` 는 그 자리를 `#14121C` 로 **칠해서** 밝은 면에
 *    어두운 타일이 박힌다. 뚫어 두면 뒤가 비쳐 **어두운 배경(랜딩)과 밝은 배경(상단바)
 *    둘 다에서 맞다** — 한 벌로 합칠 수 있는 이유가 이것이다.
 *
 * ⚠️ 색은 전부 `currentColor` 다. 쓰는 쪽의 `color` 하나가 정한다 —
 *    랜딩 흰색 · 상단바 `--home-violet` · 워크플로 칩 `--home-violet`.
 *
 * ⚠️ 클래스를 문자열로 안 받고 **유니온으로 받는다.** 값이 마크업에 그대로 들어가는데
 *    유니온이면 escapeHtml 이 필요 없다 — `deck.ts` 의 `data-platform` 과 같은 방식이다.
 */
export type BrandMarkClass =
  | "landing__mark" | "app-nav__mark" | "wf-chip__mark"
  /* ⚠️ 레일과 그 좁은 폭 상단바가 늦게 합류했다. 둘은 단색 원이라 **같은 화면 안에서
     로고가 두 가지**였다 — 홈은 P 마크, 워크스페이스는 원. 여기로 들어와 한 벌이 된다. */
  | "deck-rail__mark" | "deck-topbar__mark";
export type BrandMarkSmallClass = "home-foot__mark";

/** P 의 볼 안쪽 카운터. 두 마크가 같은 자리를 뚫으므로 한 곳에서만 적는다. */
const COUNTER = "M50 26 H70 A8 8 0 0 1 78 34 V54 A8 8 0 0 1 70 62 H50 A8 8 0 0 1 42 54 V34 A8 8 0 0 1 50 26 Z";

/**
 * 기둥과 볼을 **한 윤곽**으로 그린다.
 *
 * ⚠️⚠️ 전에는 `rect`(x 16~33) 와 `path`(x 33~) **둘**이었다. 정확히 맞닿아 있어
 *    배율이 분수로 떨어지면 그 경계에 **흰 선이 세로로** 보인다 — 84절에서 앱 아이콘을
 *    `scale(2.7429)` 로 넣다가 드러났고, **확대해 보니 화면 안 로고에도 있었다.**
 *    ⚠️ 상단바 22×25 · 칩 23×26 · 랜딩 46×52 에서는 선이 1px 미만이라 **안 보였을 뿐이다.**
 * ⚠️ **윤곽은 그대로다** — 안쪽 경계만 없앴다. 기둥의 오른쪽 위 모서리(r5)는 볼에 묻혀
 *    원래도 안 보였고, 오른쪽 아래 모서리(y 99~104)는 그대로 살아 있다.
 * ⚠️ `vite.config.ts` 의 앱 아이콘이 **같은 윤곽**을 문자열로 들고 있다 — 한쪽을 고치면 저쪽도.
 */
const OUTLINE = "M21 8 H62 A36 36 0 0 1 62 80 H33 V99 A5 5 0 0 1 28 104 H21 A5 5 0 0 1 16 99 V13 A5 5 0 0 1 21 8 Z";

export function brandMark(className: BrandMarkClass): string {
  return `
      <svg class="${className}" viewBox="0 0 100 112" aria-hidden="true" focusable="false">
        <path fill="currentColor" fill-rule="evenodd" d="${OUTLINE} ${COUNTER}"/>
        <rect x="47" y="31" width="14" height="5" rx="2.5" fill="currentColor"/>
        <rect x="64" y="31" width="7" height="5" rx="2.5" fill="currentColor"/>
        <circle cx="60" cy="47" r="6.5" fill="currentColor"/>
        <path d="M49 62 C 49 55 54 51 60 51 C 67 51 72 55 72 62 Z" fill="currentColor"/>
      </svg>`;
}

/**
 * 소형 변형 — **20px 이하에서 쓴다**(지금은 푸터 16×18).
 *
 * ⚠️ **도형이 기본 마크와 다르다.** 진행 토막 둘을 빼고 머리를 `r6.5 → r8` 로 키웠다.
 *    `assets/promhub-mark-small.svg` 가 정한 것이고 이유는 크기다 —
 *    기본 마크를 16×18 로 줄이면 진행 토막이 **2.24 × 0.8px** 이 되어 뭉갠다
 *    (viewBox 100×112 에서 `rect 14×5`).
 *
 * ⚠️ **두 도형이지만 파일은 하나다.** 기둥·볼·카운터를 위 상수로 함께 쓰므로
 *    P 자체가 갈라질 수 없다 — 40절이 막으려는 것이 그것이다. 76절.
 *
 * ⚠️ 원본 svg 는 카운터를 `#FFFFFF` 로 **칠한다.** 여기서는 기본 마크와 같이 **뚫는다** —
 *    푸터 배경이 흰색이 아니게 되어도 맞다.
 */
export function brandMarkSmall(className: BrandMarkSmallClass): string {
  return `
      <svg class="${className}" viewBox="0 0 100 112" aria-hidden="true" focusable="false">
        <path fill="currentColor" fill-rule="evenodd" d="${OUTLINE} ${COUNTER}"/>
        <circle cx="60" cy="44" r="8" fill="currentColor"/>
        <path d="M47 62 C 47 54 53 49 60 49 C 68 49 74 54 74 62 Z" fill="currentColor"/>
      </svg>`;
}
