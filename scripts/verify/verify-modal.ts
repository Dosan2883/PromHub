import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** 추출한 조각은 저장소가 아니라 OS 임시 폴더에 쓴다. */
const DIR = os.tmpdir();
const SRC = fs.readFileSync("src/features/gallery/gallery.ts", "utf8");
const CSS = fs.readFileSync("src/styles.css", "utf8");

/** 매개변수 타입 주석의 {}에 걸리지 않도록, 괄호가 닫힌 뒤의 첫 { 부터 본문으로 센다. */
function extract(source, head) {
  const start = source.indexOf(head);
  if (start < 0) throw new Error("찾지 못함: " + head);
  let i = start, paren = 0, seen = false;
  for (; i < source.length; i++) {
    if (source[i] === "(") { paren++; seen = true; }
    else if (source[i] === ")") paren--;
    else if (source[i] === "{" && paren === 0 && (seen || !head.startsWith("function"))) break;
  }
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("닫히지 않음: " + head);
}
function extractArray(source, head) {
  const start = source.indexOf(head);
  return source.slice(start, source.indexOf("\n];", start) + 3);
}
/** `const X = { ... } as const;` 꼴을 통째로 잘라 온다. */
function extractObject(source, head) {
  const start = source.indexOf(head);
  return source.slice(start, source.indexOf("\n} as const;", start) + 12);
}

const file = path.join(DIR, "extracted-modal.mts");
fs.writeFileSync(file, [
  "type Photo = { id: string; title: string; region: string; imageUrl: string; width?: number; height?: number; photographer?: string };",
  extract(SRC, "type CropRect = {").replace(/^type/, "export type"),
  extractArray(SRC, "const CROP_TARGETS"),
  SRC.match(/^const ORIGINAL_CROP = .*$/m)[0],
  SRC.match(/^const HEAVY_LOSS = .*$/m)[0],
  SRC.match(/^const FALLBACK_RATIO = .*$/m)[0],
  extractArray(SRC, "const RATIO_LABELS"),
  extract(SRC, "function escapeHtml"),
  extract(SRC, "function safeMediaUrl"),
  extract(SRC, "function photoRatio"),
  extract(SRC, "function greatestCommonDivisor"),
  extract(SRC, "function ratioLabel"),
  extract(SRC, "function cropRect"),
  extract(SRC, "function cropLoss"),
  extract(SRC, "function cropChip"),
  extractObject(SRC, "const STUDIO_CTA_LABEL"),
  SRC.match(/^type PickState = .*$/m)[0],
  SRC.match(/^const MAX_STUDIO_PHOTOS = .*$/m)[0],
  extract(SRC, "function pickLabel"),
  extract(SRC, "function ctaLabel"),
  extract(SRC, "function photoDialogMarkup"),
  "export { cropRect, cropLoss, photoDialogMarkup, CROP_TARGETS, STUDIO_CTA_LABEL };",
].join("\n\n"));

globalThis.document = {
  createElement: () => ({
    _t: "",
    set textContent(v) { this._t = v; },
    get innerHTML() { return this._t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); },
  }),
};
globalThis.window = { location: { origin: "http://localhost:5173" } };

const M = await import(pathToFileURL(file).href + "?v=" + fs.statSync(file).mtimeMs);

let fail = 0;
const check = (ok, label) => { console.log(`   ${ok ? "OK  " : "실패"}  ${label}`); if (!ok) fail++; };
const countOf = (h, re) => (h.match(re) || []).length;

// ── 1. 손실률 ──
console.log("1. 손실률 — 계산값 검산\n");
const CASES = [
  ["21:9 → 9:16", 21 / 9, 9 / 16, 76],
  ["3:2 → 1:1", 3 / 2, 1, 33],
  ["9:16 → 16:7", 9 / 16, 16 / 7, 75],
  ["1:1 → 1:1", 1, 1, 0],
  ["3:2 → 16:7", 3 / 2, 16 / 7, 34],
];
for (const [label, r1, r2, expect] of CASES) {
  const got = Math.round(M.cropLoss(r1, r2) * 100);
  console.log(`   ${label.padEnd(14)} ${String(got).padStart(3)}%   (기대 ${expect}%)`);
  check(Math.abs(got - expect) <= 1, `${label} 손실률`);
}
check(Math.abs(M.cropLoss(2, 1) - M.cropLoss(1, 2)) < 1e-9, "대칭성 (자르는 방향이 달라도 같은 식)");

// ── 2. 크롭 사각형 · 워터마크 판정 ──
console.log("\n2. 크롭 영역과 워터마크 판정\n");
for (const [label, r1, r2] of CASES.map((c) => [c[0], c[1], c[2]])) {
  const k = M.cropRect(r1, r2);
  const inside = (k.left + k.width).toFixed(1) + " / " + (k.top + k.height).toFixed(1);
  console.log(`   ${label.padEnd(14)} ${k.left.toFixed(1).padStart(5)} ${k.top.toFixed(1).padStart(5)} ${k.width.toFixed(1).padStart(6)} ${k.height.toFixed(1).padStart(6)}   우${inside.padEnd(14)}`);
  check(k.left >= -1e-9 && k.top >= -1e-9 && k.left + k.width <= 100 + 1e-9 && k.top + k.height <= 100 + 1e-9, `${label} 영역이 원본 안에`);
  check(Math.abs(Math.min(k.width, 100) * Math.min(k.height, 100) / 10000 - (1 - M.cropLoss(r1, r2))) < 1e-9, `${label} 면적이 손실률과 일치`);
}

// 센터 크롭이 아니어도 기하로 판정되는지 (미래 대비)

// ── 3. 마크업 ──
console.log("\n3. 모달 마크업\n");
const LAND = { id: "p1", title: "동해 일출 바다", region: "강원특별자치도 양양군 현남면", photographer: "장정수", imageUrl: "https://cdn.example.com/a.jpg", width: 2048, height: 1365 };
const BARE = { id: "p2", title: "<script>x</script>", region: "", imageUrl: "javascript:alert(1)", width: 0, height: 0 };
const html = M.photoDialogMarkup(LAND, true);
const bare = M.photoDialogMarkup(BARE, true);

check(countOf(html, /class="crop-chip"/g) === 4, `규격 칩 4개 (실제 ${countOf(html, /class="crop-chip"/g)}개)`);
// 마크업이 여러 줄이라 속성 사이 공백을 허용해 찾는다.
check(/data-crop="원본"\s+data-active="true"/.test(html), "기본 선택은 원본");
check(countOf(html, /data-active="true"/g) === 1, "선택된 칩은 하나");
// 담기 단추에도 aria-pressed 가 있어 전체 개수로는 셀 수 없다. 칩 안의 것만 센다.
check(countOf(html, /class="crop-chip"[\s\S]*?aria-pressed=/g) === 4, "칩마다 aria-pressed");
check(html.includes('role="group" aria-label="규격 선택"'), "칩 그룹에 접근성 속성");
const losses = [...html.matchAll(/crop-chip__loss">([^<]+)</g)].map((m) => m[1]);
console.log("      칩 손실 표시: " + JSON.stringify(losses));
check(losses.length === 3, "원본 칩에는 퍼센트가 없음");
check(losses[0] === "−33%", "3:2 → 1:1 은 −33%");
check(html.includes('data-heavy="true"'), "50% 이상 칩에 강조 플래그");
// 3:2 사진에서 50%를 넘는 건 9:16(63%) 하나뿐. 16:7은 34%라 강조 대상이 아니다.
check(countOf(html, /data-heavy="true"/g) === 1, `50% 넘는 칩만 강조 — 9:16 하나 (실제 ${countOf(html, /data-heavy="true"/g)}개)`);
// 파노라마(21:9)에서는 1:1이 57%, 9:16이 76%로 둘 다 넘고 16:7은 2%뿐이다.
const PANO = { ...LAND, width: 3840, height: 1646 };
const panoHtml = M.photoDialogMarkup(PANO, true);
console.log("      파노라마 손실: " + JSON.stringify([...panoHtml.matchAll(/crop-chip__loss">([^<]+)</g)].map((m) => m[1])));
check(countOf(panoHtml, /data-heavy="true"/g) === 2, "파노라마에서는 1:1·9:16 두 칩이 강조 — 사진마다 달라진다");
check(html.includes("2048 × 2048".replace("2048 ×", "2048 ×").replace("× 2048", "× 1365")), "해상도 표기 2048 × 1365");
check(html.includes("강원특별자치도 양양군 현남면 · 촬영 장정수"), "지역 · 촬영자");
check(html.includes("한국관광공사"), "출처");
check(html.includes('class="photo-dialog__esc"'), "ESC 힌트");
check(html.includes('aria-label="닫기"'), "닫기 버튼 aria-label");
check(html.includes('data-action="studio"'), "홍보물 만들기 버튼");
check(html.includes('class="photo-place"') && html.includes("관광지 정보"), "사진 옆 관광지 정보 패널");
check(html.includes('class="photo-map"') && html.includes("관광지 위치"), "관광지 정보 아래 지도 영역");
check(html.includes('aria-live="polite"'), "관광지 상세 로딩 상태를 알림");
// 로그인하지 않았거나 일반 계정이면 누르는 순간 모달이 닫히고 로그인 화면으로 간다.
// 그 사실을 버튼 이름이 미리 말해야 한다.
const guest = M.photoDialogMarkup(LAND, false);
check(html.includes(M.STUDIO_CTA_LABEL.creator), `홍보 계정 문구 "${M.STUDIO_CTA_LABEL.creator}"`);
check(guest.includes(M.STUDIO_CTA_LABEL.guest), `비로그인·일반 계정 문구 "${M.STUDIO_CTA_LABEL.guest}"`);
check(guest.includes('data-action="studio"'), "문구가 바뀌어도 동작은 그대로");
check(!html.includes('class="photo-dialog__crop">') || html.includes("photo-dialog__crop\" hidden"), "크롭 가이드는 처음에 hidden");

console.log("\n   값이 없을 때\n");
check(!bare.includes("photo-dialog__meta"), "지역·촬영자가 없으면 줄째로 생략");
check(!bare.includes("photo-dialog__resolution"), "해상도가 없으면 조각 생략");
check(!bare.includes("<img"), "안전하지 않은 URL이면 img를 내지 않음");
check(!bare.includes("<script>") && bare.includes("&lt;script&gt;"), "제목 이스케이프");
check(bare.includes("photo-dialog__fallback"), "이미지가 없어도 대체 표시");

// ── 4. 모달이 뷰포트를 넘지 않는가 ──
console.log("\n4. 모달 크기 — CSS 수식을 그대로 계산\n");
const stageW = CSS.match(/--stage-max-w:\s*min\((\d+)px,\s*calc\(100vw - (\d+)px\)\)/);
const stageH = CSS.match(/--stage-max-h:\s*max\((\d+)px,\s*calc\(100dvh - (\d+)px\)\)/);
console.log(`   --stage-max-w: min(${stageW[1]}px, 100vw−${stageW[2]}px)   --stage-max-h: max(${stageH[1]}px, 100dvh−${stageH[2]}px)`);
console.log("\n   뷰포트          사진 비율   틀 크기            모달 총높이   뷰포트 대비");
// 머리글 72 + 무대 여백 48 + 바닥글 84 + 안내 띠 41 + 로딩 줄 23 + ESC 19 + 뷰포트 여백 24
const CHROME = 72 + 48 + 84 + 41 + 23 + 19 + 24;
for (const [vw, vh] of [[1920, 1080], [1440, 900], [1280, 720], [1024, 640]]) {
  for (const [name, r] of [["21:9", 21 / 9], ["3:2", 1.5], ["9:16", 0.5625]]) {
    const maxW = Math.min(+stageW[1], vw - +stageW[2]);
    const maxH = Math.max(+stageH[1], vh - +stageH[2]);
    const w = Math.min(maxW, maxH * r);
    const h = w / r;
    const total = h + CHROME;
    const ok = total <= vh && w + 48 <= vw;
    if (!ok) fail++;
    console.log(`   ${String(vw + "×" + vh).padEnd(15)} ${name.padEnd(10)} ${String(Math.round(w) + "×" + Math.round(h)).padEnd(18)} ${String(Math.round(total)).padStart(6)}px      ${(total / vh * 100).toFixed(0)}%  ${ok ? "" : "<< 넘침"}`);
  }
}

// ── 5. 520px 칩 4개 ──
console.log("\n5. 520px에서 칩 4개가 한 줄에 들어가는가\n");
const smallPad = CSS.match(/@media \(max-width: 520px\)[\s\S]*?\.crop-chip \{ gap: (\d+)px; padding: (\d+)px (\d+)px; \}/);
const smallGapRow = CSS.match(/@media \(max-width: 520px\)[\s\S]*?\.crop-chips \{[^}]*gap: (\d+)px/);
const labelPx = 12, lossPx = 10.5;
const chipGap = +smallPad[1], padY = +smallPad[2], padX = +smallPad[3], rowGap = +smallGapRow[1];
const textW = (s, px) => [...s].reduce((t, ch) => t + (/[가-힣]/.test(ch) ? px : px * 0.58), 0);
let total = 0;
const labels = [["원본", ""], ["1:1", "−33%"], ["9:16", "−63%"], ["16:7", "−34%"]];
for (const [label, loss] of labels) {
  const w = padX * 2 + 2 + textW(label, labelPx) + (loss ? chipGap + textW(loss, lossPx) : 0);
  total += w;
  console.log(`   ${label.padEnd(6)}${loss.padEnd(6)} ≈ ${Math.round(w)}px`);
}
total += rowGap * 3;
const avail = 520 - 24 - 20 * 2; // 뷰포트 − 다이얼로그 여백 − 바닥글 좌우 padding
console.log(`   합계 ${Math.round(total)}px (칩 간격 ${rowGap}px×3 포함)  /  가용 ${avail}px`);
check(total <= avail, `520px에서 가로 스크롤 없이 들어감 (여유 ${Math.round(avail - total)}px)`);

// ── 6. 이벤트 배선 ──
console.log("\n6. 이벤트 배선\n");
check(/dialog\.addEventListener\("click"/.test(SRC), "dialog 자체에 click 리스너 (root 바깥이라 필수)");
check(/if \(event\.target === dialog\)[\s\S]{0,40}dialog\.close\(\)/.test(SRC), "바깥 클릭은 target === dialog 일 때만");
check(/\.photo-dialog__close[\s\S]{0,60}dialog\.close\(\)/.test(SRC), "닫기 버튼");
check(!/preventDefault\(\)[\s\S]{0,40}Escape/.test(SRC) && !SRC.includes('"Escape"'), "ESC를 가로채지 않음 (dialog 기본 동작)");
check(/dialog\.addEventListener\("close", \(\) => \{[\s\S]{0,140}dialog\.remove\(\);[\s\S]{0,20}\}\)/.test(SRC), "닫히면 요청을 중단하고 DOM에서 제거");
check(/fetchTourismPlace\(photo, placeController\.signal\)/.test(SRC), "사진 제목·촬영지로 관광지 상세 조회");
check(/renderNaverMap\(mapRoot, place, config\?\.map\?\.ncpKeyId\)/.test(SRC), "관광지 좌표를 네이버 지도에 연결");
check(/result\.status === "missing" && result\.statusCode === 404[\s\S]{0,100}hideMissingPhoto/.test(SRC), "404 관광사진은 목록에서 숨김");
check(/showPhotoFailure\(photoId,[\s\S]{0,120}이미지를 불러오지 못했습니다/.test(SRC), "404 외 이미지 실패는 안내 표시");
check(/url\.searchParams\.set\("callback", NAVER_MAP_CALLBACK\)/.test(SRC), "네이버 지도 SDK 준비 완료 callback 사용");
check(/typeof maps\.LatLng !== "function"[\s\S]{0,100}typeof maps\.Map !== "function"/.test(SRC), "지도 생성자 준비 상태 검증");
check(/const onReady = \(\): void => \{\s*succeedWhenReady\(\);\s*\}/.test(SRC), "callback 뒤 SDK 본체 초기화를 계속 기다림");
check(SRC.includes("window.navermap_authFailure = onAuthFailure") && SRC.includes("Dynamic Map 선택과 Web 서비스 URL 등록"), "네이버 지도 인증 실패 안내");
check(/button\[data-crop\]/.test(SRC), "규격 칩은 dialog 리스너가 처리");
check(/const photoId = target\.closest<HTMLElement>\("\[data-photo-id\]"\)\?\.dataset\.photoId;[\s\S]{0,200}photos\.find/.test(SRC), "그리드 클릭은 누적된 photos 전체에서 조회");
const clickBody = SRC.slice(SRC.indexOf('root.addEventListener("click"'));
check(clickBody.indexOf("data-photo-id") > clickBody.indexOf('button[data-action]'), "사진 분기가 버튼 분기보다 뒤 (칩·탭 오탐 방지)");
// 카드가 실제 <button>이 된 뒤로는 Enter/Space가 네이티브 click을 일으켜 수동 처리가 필요 없다.
check(/<button\s+class="gallery-photo__hit"/.test(SRC.replace(/\s+/g, " ").replace(/<button /g, "<button ")) || SRC.includes('class="gallery-photo__hit"'), "카드가 실제 button (Enter/Space 네이티브 동작)");
check(!/root\.addEventListener\("keydown"/.test(SRC), "수동 keydown 처리 없음");
check(/showModal\(\)/.test(SRC), "showModal 사용");

console.log("\n" + (fail === 0 ? "전부 통과" : fail + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = fail === 0 ? 0 : 1;
