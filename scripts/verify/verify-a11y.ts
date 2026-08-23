import fs from "node:fs";
const TS = fs.readFileSync("src/features/gallery/gallery.ts", "utf8");
const CSS = fs.readFileSync("src/styles.css", "utf8");
let fail = 0;
const check = (ok, label) => { console.log(`   ${ok ? "OK  " : "실패"}  ${label}`); if (!ok) fail++; };

/** 규칙 하나를 통째로 꺼낸다. */
function rule(selector) {
  const i = CSS.indexOf(selector + " {");
  if (i < 0) return "";
  return CSS.slice(i, CSS.indexOf("}", i) + 1);
}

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
check(rule(".gallery-photo").includes("isolation: isolate"), "카드가 독립 스택 컨텍스트 (z-index 누출 방지)");
check(rule(".gallery-photo__caption").includes("pointer-events: none"), "캡션이 클릭을 가로채지 않음");

console.log("\n4. 오버레이 값 무변경\n");
check(CSS.includes("rgba(0, 0, 0, 0.68) 0%, rgba(0, 0, 0, 0.5) 14%, rgba(0, 0, 0, 0.14) 26%, rgba(0, 0, 0, 0) 40%"), "그라디언트 4개 정지점 그대로");
check(CSS.includes("text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55)"), "텍스트 그림자 그대로");
check(CSS.includes("max-width: max(140px, 62%)"), "제목 폭 제한 그대로");
check(rule(".gallery-photo").includes("border-radius: 12px"), "카드 radius 12px 그대로");
const cap = rule(".gallery-photo__caption");
check(cap.includes("right: 14px") && cap.includes("bottom: 12px") && cap.includes("left: 14px"), "캡션 위치 14/12/14 그대로");
check(rule(".gallery-row").includes("gap: 20px"), "행 gap 20px 그대로");

console.log("\n5. 버튼 기본 스타일 제거\n");
const hit = rule(".gallery-photo__hit");
for (const prop of ["border: 0", "padding: 0", "background: transparent", "font: inherit", "min-height: 0", "inset: 0"]) {
  check(hit.includes(prop), prop);
}

console.log("\n6. 포커스 링\n");
check(CSS.includes(".gallery-photo:has(.gallery-photo__hit:focus-visible) { outline: 2px solid var(--accent); outline-offset: 3px; }"), "링을 카드에 두름 (overflow: hidden에 안 잘림)");
check(CSS.includes(".gallery-photo__hit:focus-visible { outline: 0; }"), "버튼 자체 링은 끔 (이중 링 방지)");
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
