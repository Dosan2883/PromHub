import fs from "node:fs";

/* ════════════════════════════════════════════════════════════════════════
   화면 셸에 **fixed 의 기준점을 옮기는 속성**이 들어가는 것을 막는다.

   ⚠️⚠️ 왜 막나 — `position: fixed` 는 보통 **뷰포트**를 기준으로 놓인다.
      그런데 조상 중 하나가 아래 속성을 가지면 기준이 **그 조상**으로 바뀐다.
      화면 셸(`#app` · `.screen` · 화면 슬롯)은 `position: fixed` 요소 여덟의
      **공통 조상**이라, 여기에 하나만 붙어도 그 여덟이 한꺼번에 어긋난다.

   ⚠️ 실측(102절) — 1024×800, 슬롯을 `margin: 60px 0 0 80px` 로 밀어 두고
      `.deck__drawer`(열림)의 위치를 쟀다. 슬롯이 기준이 되면 값이 갈린다.

        아무 것도 안 검          top   0.0 / bottom  800.0   ← 뷰포트 기준 (맞음)
        will-change: transform   top  60.0 / bottom 1234.5   ← 슬롯 기준 (틀림)

      뷰포트 높이가 800 인데 서랍 아래끝이 1234.5 다 — **434.5px 이 화면 밖으로 나간다.**
      `content-visibility: hidden` 과 `contain: strict` 는 높이까지 죽여 bottom 100 이었다.

   ⚠️⚠️ `will-change: transform` 이 가장 위험하다. 전환을 매끄럽게 하려고
      **습관적으로 붙이는 것**이라서다. 그리고 `rotate`·`scale`·`translate`(개별 변환
      속성)는 `transform` 만 막는 검사를 **그대로 통과한다** — 그래서 따로 적는다.

   ⚠️ 팀원이 `.screen` 에 주석으로 같은 것을 막아 두었다(`styles.css` 의 `.screen` 전환
      규칙 부근 — 「transform·filter 는 .screen 에 새 containing block 을 만든다」).
      **주석은 검사가 아니다.** 40절 「막는 길은 가져다 쓰는 것이거나 검사로 세우는 것뿐」.

   ⚠️ 이 검사가 보는 범위 — **화면 셸까지**다(`#app` · `.screen` · `main.ts` 셸 마크업의
      모든 id). 기능 안쪽 래퍼(`.deck` 등)와 **JS 로 거는 인라인 스타일**은 안 본다.
      셸 마크업의 `style="..."` 는 본다.
   ════════════════════════════════════════════════════════════════════════ */

const CSS = fs.readFileSync("src/styles.css", "utf8");
const MAIN = fs.readFileSync("src/main.ts", "utf8");

let fail = 0;
const check = (ok, label) => { console.log(`   ${ok ? "OK  " : "실패"}  ${label}`); if (!ok) fail++; };

/* ── 1. 금지 목록 — 전부 실측으로 갈랐다(102절) ────────────────────────── */

/** 값이 `none` 이 아니면 기준점을 옮기는 것들. */
const ALWAYS = ["transform", "rotate", "scale", "translate", "filter", "backdrop-filter", "perspective"];

/** `will-change` 에 이 이름이 하나라도 있으면 미리 기준점을 옮긴다. */
const WILL_CHANGE = [...ALWAYS, "contain"];

/** `contain` 은 값마다 갈린다 — `size` 만은 안 옮긴다(실측). */
const CONTAIN_BAD = ["layout", "paint", "content", "strict"];

/** `content-visibility` 는 `auto`·`hidden` 이 옮긴다. `visible` 은 안 옮긴다. */
const CV_BAD = ["auto", "hidden"];

/**
 * 선언 덩어리에서 위반을 뽑는다.
 * ⚠️ 값이 `none` 인 것은 잡지 않는다 — 되돌리려고 적는 자리가 있기 때문이다.
 */
function violations(body) {
  const found = [];
  for (const m of body.matchAll(/(^|[;{])\s*([a-z-]+)\s*:\s*([^;}]+)/g)) {
    const prop = m[2];
    const value = m[3].trim().replace(/\s*!important$/, "");
    const low = value.toLowerCase();
    if (ALWAYS.includes(prop)) {
      if (low !== "none") found.push(`${prop}: ${value}`);
    } else if (prop === "will-change") {
      const parts = low.split(",").map((s) => s.trim());
      if (parts.some((p) => WILL_CHANGE.includes(p))) found.push(`${prop}: ${value}`);
    } else if (prop === "contain") {
      const parts = low.split(/\s+/);
      if (parts.some((p) => CONTAIN_BAD.includes(p))) found.push(`${prop}: ${value}`);
    } else if (prop === "content-visibility") {
      if (CV_BAD.includes(low)) found.push(`${prop}: ${value}`);
    }
  }
  return found;
}

/* ── 2. ⚠️ 함정 (53) — 아는 것을 잡는지 **먼저** 잰다 ──────────────────── */

/** 실측에서 **깬** 것들. 하나라도 안 잡히면 검사기가 낡은 것이다. */
const KNOWN_BAD = [
  "transform: translateZ(0)", "transform: translateX(-50%)",
  "rotate: 0.01deg", "scale: 1.001", "translate: 0 0",
  "filter: blur(0px)", "filter: drop-shadow(0 0 1px #000)",
  "backdrop-filter: blur(2px)", "perspective: 100px",
  "contain: layout", "contain: paint", "contain: content", "contain: strict",
  "contain: size layout", "content-visibility: auto", "content-visibility: hidden",
  "will-change: transform", "will-change: rotate", "will-change: scale",
  "will-change: translate", "will-change: filter", "will-change: backdrop-filter",
  "will-change: perspective", "will-change: contain",
  "will-change: opacity, transform",
];

/** 실측에서 **안 깬** 것들. 하나라도 잡히면 헛경보를 내는 검사기다. */
const KNOWN_SAFE = [
  "container-type: inline-size", "container-type: size", "contain: size",
  "overflow: clip", "overflow: hidden", "isolation: isolate", "position: relative",
  "opacity: 0.99", "mix-blend-mode: multiply", "clip-path: inset(0)",
  "mask-image: linear-gradient(#000, #000)",
  "will-change: opacity", "will-change: scroll-position",
  "will-change: content-visibility", "will-change: top", "will-change: left",
  "transform: none", "filter: none", "perspective: none",
  "content-visibility: visible",
  "transition: transform var(--duration-lg) ease",
  "transition: opacity var(--duration-lg) ease",
];

console.log("\n[0] 검사기가 아는 것을 잡는가 — 함정 (53)");
{
  const missed = KNOWN_BAD.filter((d) => violations(d + ";").length === 0);
  check(missed.length === 0, `깨는 선언 ${KNOWN_BAD.length}개를 전부 잡았다${missed.length ? " — 놓침: " + missed.join(" · ") : ""}`);
  const cried = KNOWN_SAFE.filter((d) => violations(d + ";").length > 0);
  check(cried.length === 0, `안 깨는 선언 ${KNOWN_SAFE.length}개에 헛경보가 없다${cried.length ? " — 헛경보: " + cried.join(" · ") : ""}`);
}

/* ── 3. 보호 대상 — `main.ts` 셸 마크업에서 뽑는다 ─────────────────────── */

/**
 * ⚠️ 손으로 적지 않는다. 화면이 늘어도 **저절로 걸리게** 하려는 것이다
 *    (`verify-dialog.ts` 가 같은 방식을 쓴다).
 * ⚠️ ③ 이 만들 홈 슬롯도 `main.ts` 의 이 마크업에 들어가므로 자동으로 포함된다.
 */
const SHELL_IDS = (() => {
  const ids = new Set(["app"]);
  /**
   * ⚠️ 닻은 **본문 슬롯**이다. 예전에는 `#app-rail-root` 였는데 104절에서 레일을 걷어
   *    그 id 가 사라졌고, `indexOf` 가 −1 을 내면서 **엉뚱한 구간을 읽었다.**
   *    검사기가 조용히 0개를 읽는 것이 아니라 **실패로 드러나게** 아래에서 수를 센다.
   */
  const from = MAIN.indexOf('id="app-screen-slot"');
  const to = MAIN.indexOf('id="login-screen"');
  if (from < 0 || to < 0) throw new Error("셸 마크업의 닻을 못 찾았다 — main.ts 구조가 바뀌었다");
  for (const m of MAIN.slice(from, to + 4000).matchAll(/id="([a-z0-9-]+)"/g)) ids.add(m[1]);
  return ids;
})();

/** 셸을 가리키는 토큰. 규칙의 **마지막 복합 선택자**에 이것이 있으면 보호 대상이다. */
const SHELL_TOKENS = [".screen", ...[...SHELL_IDS].map((id) => "#" + id)];

console.log("\n[1] 보호 대상을 소스에서 읽었는가");
check(SHELL_IDS.has("app"), "#app");
check(SHELL_IDS.has("deck-screen") && SHELL_IDS.has("home-screen"), "화면 id 를 읽었다");
check([...SHELL_IDS].filter((i) => i.endsWith("-screen")).length >= 12, `화면 ${[...SHELL_IDS].filter((i) => i.endsWith("-screen")).length}개`);
check(SHELL_IDS.has("app-screen-slot"), "#app-screen-slot (본문 슬롯 — ③ 이 만든 자리)");

/* ── 4. CSS 를 훑는다 ─────────────────────────────────────────────────── */

/** 주석을 걷어낸 사본. 주석 안의 `transform:` 이 선언으로 읽히는 것을 막는다. */
const CSS_NC = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

check(!/^\s*&/m.test(CSS_NC), "CSS 중첩(`&`)이 없다 — 있으면 이 파서가 본문을 잘못 읽는다");

/**
 * 규칙을 통째로 뽑는다. `@media`·`@container`·`@supports` 안쪽도 들어간다.
 * ⚠️ 중괄호 깊이로 센다. 미디어 블록을 줄 단위로 가르면 조용히 0건이 나온다(97절).
 */
function eachRule(css) {
  const out = [];
  let i = 0, selStart = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === "{") {
      const sel = css.slice(selStart, i).trim();
      if (sel.startsWith("@")) { selStart = i + 1; i++; continue; }
      let depth = 1, j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === "{") depth++;
        else if (css[j] === "}") depth--;
        j++;
      }
      out.push({ selector: sel, body: css.slice(i + 1, j - 1) });
      i = j; selStart = i;
      continue;
    }
    if (ch === "}") { selStart = i + 1; }
    i++;
  }
  return out;
}

/** 선택자 하나의 **마지막 복합 선택자**. 조상 자리는 남을 뿐 대상이 아니다. */
function lastCompound(selector) {
  const parts = selector.split(/\s*[>+~]\s*|\s+/).filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

/** 그 복합 선택자가 셸을 가리키는가. */
function targetsShell(selector) {
  const tail = lastCompound(selector);
  return SHELL_TOKENS.some((t) => tail === t || tail.startsWith(t + ":") || tail.startsWith(t + "[") || tail.startsWith(t + "."));
}

console.log("\n[2] 파서가 도는가");
{
  const all = eachRule(CSS_NC);
  check(all.length > 1000, `규칙 ${all.length}개를 읽었다`);
  const inMedia = all.filter((r) => r.selector.includes(".deck__drawer"));
  check(inMedia.length >= 3, `미디어 블록 안쪽까지 들어갔다 — .deck__drawer 규칙 ${inMedia.length}개`);
  check(all.some((r) => targetsShell(r.selector)), "셸을 가리키는 규칙을 찾았다");
  // ⚠️ 조상 자리는 대상이 아니다 — `html[data-screen="deck"] .app-nav` 를 잡으면 안 된다.
  check(!targetsShell('html[data-screen="deck"] .app-nav'), "조상 자리만 셸인 규칙은 안 잡는다");
  check(targetsShell(".screen[hidden]"), ".screen[hidden] 은 잡는다");
  check(targetsShell("#deck-screen"), "#deck-screen 은 잡는다");
}

console.log("\n[3] 화면 셸에 기준점을 옮기는 선언이 있는가 — 0건이어야 한다");
{
  const hits = [];
  for (const r of eachRule(CSS_NC)) {
    if (!targetsShell(r.selector)) continue;
    for (const v of violations(r.body)) hits.push(`${r.selector} { ${v} }`);
  }
  check(hits.length === 0, hits.length === 0 ? "styles.css — 0건" : `styles.css — ${hits.length}건:\n        ` + hits.join("\n        "));
}

console.log("\n[4] 셸 마크업의 인라인 스타일");
{
  const hits = [];
  for (const m of MAIN.matchAll(/<div[^>]*id="([a-z0-9-]+)"[^>]*style="([^"]*)"/g)) {
    if (!SHELL_IDS.has(m[1])) continue;
    for (const v of violations(m[2] + ";")) hits.push(`#${m[1]} — ${v}`);
  }
  check(hits.length === 0, hits.length === 0 ? "main.ts 셸 — 0건" : hits.join(" · "));
}

console.log("\n" + (fail === 0 ? "전부 통과" : fail + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = fail === 0 ? 0 : 1;
