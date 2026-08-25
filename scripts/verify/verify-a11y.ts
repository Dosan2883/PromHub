import fs from "node:fs";
const TS = fs.readFileSync("src/features/gallery/gallery.ts", "utf8");
const CSS = fs.readFileSync("src/styles.css", "utf8");
let fail = 0;
const check = (ok, label) => { console.log(`   ${ok ? "OK  " : "실패"}  ${label}`); if (!ok) fail++; };

/* 주석을 걷어낸 사본. 주석 안의 "9:16" 같은 글자가 선언으로 잘못 읽히는 것을 막는다.
   길이를 유지할 필요는 없으므로 통째로 지운다. */
const CSS_NC = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

/** 규칙 하나를 통째로 꺼낸다. */
function rule(selector) {
  const i = CSS_NC.indexOf(selector + " {");
  if (i < 0) return "";
  return CSS_NC.slice(i, CSS_NC.indexOf("}", i) + 1);
}

/* ────────────────────────────────────────────────────────────────
   값 비교 도구.
   선언을 글자 그대로 맞추면 12px을 var(--radius-md)로 바꾸는 순간
   최종 렌더는 같은데 검사가 깨진다. 그래서 값을 풀어서 비교한다.
   ──────────────────────────────────────────────────────────────── */

/** :root 변수표. var()를 풀 때 쓴다. */
const VARS = (() => {
  const map = new Map();
  const m = CSS.match(/:root\s*\{([\s\S]*?)\n\}/);
  if (m) for (const [, k, v] of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) map.set(k, v.trim());
  return map;
})();

/** var(--x) 를 :root 값으로 펼친다. 중첩과 fallback을 따라간다. */
function expand(value, depth = 0) {
  if (depth > 5) return value;
  return String(value).replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (whole, name, fallback) => {
    if (VARS.has(name)) return expand(VARS.get(name), depth + 1);
    return fallback !== undefined ? expand(fallback, depth + 1) : whole;
  });
}

/** 규칙 안의 선언을 맵으로. 마지막 선언이 이긴다(CSS와 같은 규칙). */
function decls(selector) {
  const body = rule(selector);
  const map = new Map();
  const open = body.indexOf("{");
  if (open < 0) return map;
  for (const [, prop, val] of body.slice(open + 1).matchAll(/([-\w]+)\s*:\s*([^;}]+)/g)) {
    map.set(prop.trim(), val.trim());
  }
  return map;
}

/** 선언값을 var()까지 풀어서 돌려준다. 없으면 null. */
function valueOf(selector, prop) {
  const v = decls(selector).get(prop);
  return v === undefined ? null : expand(v).replace(/\s+/g, " ").trim();
}

/** 길이를 px 숫자로. rem/em은 16px 기준. 0은 단위가 없어도 0. */
function px(value) {
  if (value == null) return null;
  const m = String(value).trim().match(/^(-?[\d.]+)(px|rem|em)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === "rem" || m[2] === "em" ? n * 16 : n;
}

/** 공백만 다른 값을 같게 본다. */
const same = (a, b) => String(a).replace(/\s+/g, " ").trim() === String(b).replace(/\s+/g, " ").trim();

console.log("1. 시맨틱 정리\n");
// 주석에도 <button>/<figcaption> 글자가 있어 마크업으로 오인된다. 주석을 먼저 걷어낸다.
const frame = TS.slice(TS.indexOf("function photoFrame"), TS.indexOf("function galleryRow"))
  .split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
check(!/<figure[^>]*role="button"/.test(frame), 'figure에서 role="button" 제거');
check(!/<figure[^>]*tabindex/.test(frame), "figure에서 tabindex 제거");
check(frame.includes('<button'), "실제 <button> 추가");
const button = frame.slice(frame.indexOf("<button"), frame.indexOf("</button>") + 9);
check(button.includes("data-photo-id"), "data-photo-id는 button에");
check(button.includes("aria-label"), "aria-label은 button에");
check(!/root\.addEventListener\("keydown"/.test(TS), "수동 Enter/Space 처리 제거 (button 기본 동작으로 대체)");

console.log("\n2. HTML 구조 유효성\n");
const order = [...frame.matchAll(/<(img|span class="gallery-photo__placeholder"|button|figcaption)/g)]
  .map((m) => m[1].split(" ")[0]);
console.log("      figure 자식 순서: " + order.join(" → "));
check(order.at(-1) === "figcaption", "figcaption이 figure의 막내 (첫째 또는 막내여야 유효)");
check(!button.includes("figcaption"), "figcaption이 button 안에 있지 않음");
check(/aria-label="[^"]*"><\/button>/.test(button.replace(/\s+/g, " ").replace(/ >/g, ">")), "button은 비어 있음 (접근명은 aria-label)");

console.log("\n3. 겉모습 유지 — 층 순서\n");
const zOf = (selector) => {
  const m = rule(selector).match(/z-index:\s*(\d+)/);
  return m ? Number(m[1]) : null;
};
const zAfter = zOf(".gallery-photo::after");
const zCaption = zOf(".gallery-photo__caption");
const zHit = zOf(".gallery-photo__hit");
console.log(`      ::after(그라디언트) z-index ${zAfter}`);
console.log(`      __caption(관광지명)  z-index ${zCaption}`);
console.log(`      __hit(히트 영역)     z-index ${zHit}`);
check(zAfter === 1 && zCaption === 2 && zHit === 3, "이미지 < 그라디언트 < 글자 < 히트 순");
check(valueOf(".gallery-photo", "isolation") === "isolate", "카드가 독립 스택 컨텍스트 (z-index 누출 방지)");
check(valueOf(".gallery-photo__caption", "pointer-events") === "none", "캡션이 클릭을 가로채지 않음");

console.log("\n4. 오버레이 값 무변경  (토큰을 써도 최종 값이 같으면 통과)\n");
const afterBg = valueOf(".gallery-photo::after", "background") ?? "";
check(
  same(
    (afterBg.match(/rgba\([^)]*\)\s*\d+%/g) || []).join(", "),
    "rgba(0, 0, 0, 0.68) 0%, rgba(0, 0, 0, 0.5) 14%, rgba(0, 0, 0, 0.14) 26%, rgba(0, 0, 0, 0) 40%",
  ),
  "그라디언트 4개 정지점 그대로",
);
check(same(valueOf(".gallery-photo__title", "text-shadow"), "0 1px 4px rgba(0, 0, 0, 0.55)"), "텍스트 그림자 그대로");
check(same(valueOf(".gallery-photo__title", "max-width"), "max(140px, 62%)"), "제목 폭 제한 그대로");
check(px(valueOf(".gallery-photo", "border-radius")) === 12, "카드 radius 12px 그대로");
check(
  px(valueOf(".gallery-photo__caption", "right")) === 14 &&
  px(valueOf(".gallery-photo__caption", "bottom")) === 12 &&
  px(valueOf(".gallery-photo__caption", "left")) === 14,
  "캡션 위치 14/12/14 그대로",
);
check(px(valueOf(".gallery-row", "gap")) === 20, "행 gap 20px 그대로");

console.log("\n5. 버튼 기본 스타일 제거\n");
// 0 / 0px / none 은 같은 뜻으로 본다.
const isZero = (v) => v != null && (px(v) === 0 || v === "none");
for (const [prop, ok] of [
  ["border", isZero(valueOf(".gallery-photo__hit", "border"))],
  ["padding", isZero(valueOf(".gallery-photo__hit", "padding"))],
  ["background", valueOf(".gallery-photo__hit", "background") === "transparent"],
  ["font", valueOf(".gallery-photo__hit", "font") === "inherit"],
  ["min-height", isZero(valueOf(".gallery-photo__hit", "min-height"))],
  ["inset", isZero(valueOf(".gallery-photo__hit", "inset"))],
]) {
  check(ok, `${prop} 초기화`);
}

console.log("\n6. 포커스 링\n");
const ringSel = ".gallery-photo:has(.gallery-photo__hit:focus-visible)";
const ring = valueOf(ringSel, "outline");
const ringParts = String(ring ?? "").split(/\s+/);
check(
  px(ringParts[0]) === 2 && ringParts[1] === "solid" && ringParts.slice(2).join(" ") === expand("var(--accent)") &&
  px(valueOf(ringSel, "outline-offset")) === 3,
  "링을 카드에 두름 (2px solid accent, offset 3px)",
);
check(isZero(valueOf(".gallery-photo__hit:focus-visible", "outline")), "버튼 자체 링은 끔 (이중 링 방지)");
check(!CSS.includes(".gallery-photo[data-photo-id]"), "옛 [data-photo-id] 규칙 제거");

console.log("\n7. 클릭 배선\n");
check(TS.includes('target.closest<HTMLElement>("[data-photo-id]")?.dataset.photoId'), "root 리스너 분기 그대로");
check(TS.includes("photos.find((item) => item.id === photoId)"), "누적 목록에서 조회");

console.log("\n8. 대비 — 그라디언트가 글자를 덮던 문제\n");
const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const dark = (bg, a) => bg.map((c) => c * (1 - a));
const STOPS = [[0, 0.68], [14, 0.5], [26, 0.14], [40, 0]];
const alphaAt = (p) => { for (let i = 0; i < STOPS.length - 1; i++) { const [p0, a0] = STOPS[i], [p1, a1] = STOPS[i + 1]; if (p >= p0 && p <= p1) return a0 + (a1 - a0) * ((p - p0) / (p1 - p0)); } return 0; };
console.log("   배경                  이전(글자도 덮임)   현재(글자가 위)");
for (const [name, h] of [["밝은 하늘·해변", "#dceaf7"], ["눈 덮인 숲", "#f2f4f6"], ["어두운 사찰 내부", "#2a2622"]]) {
  const bg = hex(h);
  const f = (before) => [4.6, 12.3].map((p) => {
    const a = alphaAt(p);
    const text = before ? dark([255, 255, 255], a) : [255, 255, 255];
    return ratio(text, dark(bg, a)).toFixed(2);
  }).join("~");
  console.log(`   ${name.padEnd(21)} ${f(true).padEnd(19)} ${f(false)}`);
}

console.log("\n" + (fail === 0 ? "전부 통과" : fail + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = fail === 0 ? 0 : 1;
