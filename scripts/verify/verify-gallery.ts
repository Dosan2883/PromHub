import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** 추출한 조각은 저장소가 아니라 OS 임시 폴더에 쓴다. */
const DIR = os.tmpdir();
const SRC = fs.readFileSync("src/features/gallery/gallery.ts", "utf8");
const API = fs.readFileSync("src/features/gallery/gallery-api.ts", "utf8");

/** 소스에서 선언 하나를 중괄호 짝을 세어 떼어낸다. 실제 배포되는 코드를 그대로 검증하기 위함. */
function extract(source, head) {
  const start = source.indexOf(head);
  if (start < 0) throw new Error("찾지 못함: " + head);
  let depth = 0;
  for (let i = source.indexOf("{", start); i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("중괄호가 닫히지 않음: " + head);
}

const consts = ["ROW_GAP", "TARGET_ROW_HEIGHT", "MAX_ROW_HEIGHT_FACTOR", "SINGLE_COLUMN_MAX_WIDTH", "FALLBACK_RATIO"]
  .map((name) => SRC.match(new RegExp(`^const ${name} = .*$`, "m"))[0]).join("\n");

const file = path.join(DIR, "extracted-layout.mts");
fs.writeFileSync(file, [
  "type Photo = { width?: number; height?: number };",
  consts,
  extract(SRC, "type GalleryRow = {"),
  extract(SRC, "function photoRatio"),
  extract(SRC, "function buildRows"),
  extract(SRC, "function layoutRows"),
  "export { layoutRows, TARGET_ROW_HEIGHT, MAX_ROW_HEIGHT_FACTOR, ROW_GAP };",
].join("\n\n"));
// layoutRows가 1열 전환을 뷰포트 폭으로 판정하므로(19f3f0f) window를 흉내낸다.
globalThis.window = { innerWidth: 1920 };
const setViewport = (px) => { globalThis.window.innerWidth = px; };

const { layoutRows, TARGET_ROW_HEIGHT, MAX_ROW_HEIGHT_FACTOR, ROW_GAP } = await import(pathToFileURL(file).href + "?v=" + fs.statSync(file).mtimeMs);

let failures = 0;
const check = (ok, label) => { if (!ok) { failures++; console.log("    !! 실패: " + label); } };
const ratioOf = (p) => p.width / p.height;

// ── 1. 시안(gallery-v1.html)의 행 구성·높이를 그대로 재현하는지 ──
// 시안 PHOTOS의 r값과 SPEC 순서를 그대로 넣고, 시안 rows()가 계산한 높이와 대조한다.
const R = { p1:2.33,p2:2.33,p3:1.5,p4:1.333,p5:1.5,p6:1.333,p7:1.333,p8:1,p9:1,p10:1,p11:0.75,p12:0.75,p13:0.75,p14:0.5625 };
const SPEC = [["p1","p13"],["p4","p8","p3"],["p14","p6","p9","p11"],["p2","p12"],["p5","p10","p7"]];
const specHeight = (ids) => Math.round((1088 - 20 * (ids.length - 1)) / ids.reduce((t, id) => t + R[id], 0));

const flat = SPEC.flat().map((id) => ({ id, width: R[id] * 1000, height: 1000 }));
const mine = layoutRows(flat, 1088);

console.log("1. 시안 재현  (컨테이너 1088px · gap 20 · 목표 " + TARGET_ROW_HEIGHT + "px)\n");
console.log("   행   시안 구성                   시안 높이   구현 구성                   구현 높이");
SPEC.forEach((ids, i) => {
  const row = mine[i];
  const got = row ? row.photos.map((p) => p.id) : [];
  const gotH = row ? Math.round(row.height) : 0;
  const same = JSON.stringify(ids) === JSON.stringify(got);
  console.log(`   ${i + 1}   ${ids.join(" ").padEnd(26)} ${String(specHeight(ids)).padStart(6)}px   ${got.join(" ").padEnd(26)} ${String(gotH).padStart(6)}px  ${same && Math.abs(gotH - specHeight(ids)) <= 1 ? "일치" : "다름"}`);
  check(same, `행${i + 1} 구성`);
  check(Math.abs(gotH - specHeight(ids)) <= 1, `행${i + 1} 높이`);
});
check(mine.length === SPEC.length, "행 개수");
console.log("");

// ── 2. 실제 비율 조합으로 폭별 배치 ──
// gallery-api.ts가 실서버를 호출하도록 바뀌어 목업 시드가 사라졌다.
// 관광공사 사진에서 실제로 나오는 비율들을 직접 넣어 배치를 확인한다.
const seeds = [
  [2100, 900], [1200, 1600], [1600, 1200], [1800, 1200], [1080, 1920], [1400, 1400],
  [2100, 900], [1200, 1600], [1800, 1200], [1400, 1400], [1600, 1200], [1200, 1600],
  [1400, 1400], [1600, 1200],
].map(([width, height], i) => ({ id: "photo-" + (i + 1), width, height }));
console.log(`2. 폭별 배치  ${seeds.length}장`);
console.log(`   비율 종류: ${[...new Set(seeds.map((s) => ratioOf(s).toFixed(3)))].sort().join(" / ")}\n`);

for (const [label, width] of [["1600px", 1488], ["1200px", 1088], ["800px", 744], ["520px", 480]]) {
  // 1열 판정이 뷰포트 폭을 보므로 컨테이너 폭과 따로 넣는다.
  setViewport(Number(label.replace("px", "")));
  const rows = layoutRows(seeds, width);
  if (rows.length === 1 && rows[0].height === undefined) {
    console.log(`   ${label}  컨테이너 ${width}px — 행 계산 안 함, 1열로 ${rows[0].photos.length}장 적층\n`);
    check(width <= 520, "1열 전환");
    continue;
  }
  console.log(`   ${label}  컨테이너 ${width}px`);
  const full = [];
  const ceiling = TARGET_ROW_HEIGHT * MAX_ROW_HEIGHT_FACTOR;
  rows.forEach((row, i) => {
    const isLast = i === rows.length - 1;
    const sum = row.photos.reduce((t, p) => t + ratioOf(p), 0);
    // flex-grow가 폭을 나누므로 실제 채움은 반올림하지 않은 높이로 확인한다.
    const used = row.photos.reduce((t, p) => t + row.height * ratioOf(p), 0) + ROW_GAP * (row.photos.length - 1);
    const raw = (width - ROW_GAP * (row.photos.length - 1)) / sum;
    const kinds = row.photos.map((p) => ratioOf(p).toFixed(2)).join(" ");
    const tag = !row.partial ? "" : isLast ? "  ← 마지막 행" : "  ← 상한 적용";
    console.log(`     행${i + 1}  ${row.photos.length}장  ${String(Math.round(row.height)).padStart(4)}px  [${kinds}]${tag}`);

    const rule = isLast
      ? Math.min(full.length ? full.reduce((a, b) => a + b, 0) / full.length : TARGET_ROW_HEIGHT, ceiling)
      : ceiling;
    check(row.height <= rule + 1e-6, `행${i + 1} 상한 ${Math.round(rule)}px (실제 ${Math.round(row.height)}px)`);

    if (row.partial) {
      console.log(`           상한 ${Math.round(rule)}px · 없었다면 ${Math.round(raw)}px · 가로 ${Math.round(used)}/${width}px, ${Math.round(width - used)}px 비움`);
      check(used <= width + 1, `행${i + 1} 가로 넘침 없음`);
    } else {
      check(Math.abs(used - width) < 0.01, `행${i + 1} 폭 정확히 채움`);
      check(row.height >= TARGET_ROW_HEIGHT - 1e-6 || isLast, `행${i + 1} 목표 높이 이상`);
    }
    full.push(row.height);
  });
  check(rows.reduce((t, r) => t + r.photos.length, 0) === seeds.length, "사진 누락 없음");
  console.log("");
}

// ── 3. 마지막 행 높이 폭주 ──
setViewport(1920);
console.log("3. 마지막 행 폭주 방지");
const PANO = { width: 2100, height: 900 }, TALL = { width: 1080, height: 1920 }, SQ = { width: 1400, height: 1400 };
for (const [label, list] of [
  ["세로 1장이 전부", [TALL]],
  ["파노라마 2 + 세로 1", [PANO, PANO, TALL]],
  ["정사각 6 + 세로 1", [SQ, SQ, SQ, SQ, SQ, SQ, TALL]],
  ["파노라마 1장이 전부", [PANO]],
]) {
  const rows = layoutRows(list, 1488);
  const last = rows.at(-1);
  const raw = (1488 - ROW_GAP * (last.photos.length - 1)) / last.photos.reduce((t, p) => t + ratioOf(p), 0);
  console.log(`   ${label.padEnd(22)} 마지막 행 ${String(Math.round(last.height)).padStart(4)}px  (상한 없었다면 ${Math.round(raw)}px)`);
  const prev = rows.slice(0, -1);
  const rule = Math.min(prev.length ? prev.reduce((t, r) => t + r.height, 0) / prev.length : TARGET_ROW_HEIGHT, TARGET_ROW_HEIGHT * MAX_ROW_HEIGHT_FACTOR);
  check(last.height <= rule + 1e-6, label + ` 상한(${Math.round(rule)}px)`);
}

console.log("\n" + (failures === 0 ? "전부 통과" : failures + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = failures === 0 ? 0 : 1;
