// 문서에 적힌 「파일:줄」 인용이 아직 그 자리를 가리키는지 대조한다.
//
// 왜 있나 — 줄 번호는 코드를 고칠 때마다 늙는다. 우리 커밋이 위쪽에 줄을 더해도 밀리고,
// 팀원 병합이 위쪽에 더해도 밀린다. 2026-09-04 하루에 styles.css 인용이 **세 번** 밀렸다
// (우리 +53 · 병합 +34 · 대기 중인 원격 +15). 결정문 64절 ⓐ.
//
// ⚠️ 「줄 번호를 적지 말자」가 답이 아니다 — 없으면 근거를 못 찾는다.
//    대신 문서를 커밋하기 전에 이것을 돌린다.
//
//   node scripts/check-doc-citations.mjs          어긋난 것만 본다
//   node scripts/check-doc-citations.mjs --all    맞은 것까지 다 본다
//
// 판정 방법 — 문서 문맥에서 앵커(백틱 안 이름 · .선택자 · 함수명)를 뽑아,
// 그 앵커가 인용한 줄 ±10 안에 있는지 본다. 앵커가 없으면 「판단 못 함」으로 남긴다.
// ⚠️ 사람이 마지막에 본다. 이 스크립트는 후보를 좁혀 줄 뿐이다.
//
// 제외 — 대조하면 안 되는 인용이 둘 있다.
//   ① **과거를 가리키는 것** — 「원래 자리(옮기기 전)」 표처럼. 지금 파일과 맞을 리 없다.
//   ② **일부러 적은 잘못된 예시** — 「`deck.ts:762` 는 실제로 :1477 이었다」처럼
//      틀린 인용 자체를 본문에 인용한 자리. 고치면 그 문장이 무의미해진다.
// 그 줄이나 바로 위 다섯 줄에 「갱신하지 말 것」 또는 「인용 예시」가 있으면 건너뛴다.

import fs from "node:fs";
import path from "node:path";

const DOCS = ["AGENTS.md", "HANDOFF.md", "design-reference/design-decisions.md"];
const SKIP_MARKS = ["갱신하지 말 것", "인용 예시"];
const WINDOW = 10;
const showAll = process.argv.includes("--all");

/** 저장소 안 파일 목록. 인용은 대개 파일 이름만 적으므로 이름 → 경로로 되짚는다. */
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir || ".", { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name.startsWith(".playwright")) continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel);
    else files.push(rel);
  }
})("");

/** `types.ts` 처럼 여러 개인 이름은 `leaderboard/types.ts` 로 좁혀 적을 수 있어야 한다. */
function resolveTarget(cited) {
  const hits = files.filter((f) => f === cited || f.endsWith("/" + cited));
  if (hits.length === 1) return { path: hits[0] };
  if (hits.length === 0) return { error: "그런 파일이 없다" };
  const inSrc = hits.filter((f) => f.startsWith("src/"));
  if (inSrc.length === 1) return { path: inSrc[0], warn: `이름이 ${hits.length}개다 — 경로를 앞에 붙여 좁힐 것` };
  return { error: `이름이 ${hits.length}개다 (${hits.join(" · ")}) — 경로를 앞에 붙일 것` };
}

const lineCache = new Map();
const linesOf = (p) => {
  if (!lineCache.has(p)) lineCache.set(p, fs.readFileSync(p, "utf8").split(/\r?\n/));
  return lineCache.get(p);
};

const GENERIC = new Set(["title", "hidden", "render", "value", "close", "open", "click", "root",
  "body", "head", "none", "block", "flex", "display", "text", "name", "type", "button", "state", "load"]);

function anchorsOf(context) {
  const found = new Set();
  for (const m of context.matchAll(/`([^`]{3,70})`/g)) found.add(m[1].trim());
  for (const m of context.matchAll(/\.[a-zA-Z][a-zA-Z0-9_-]*(?:__[a-zA-Z0-9_-]+)?(?:--[a-zA-Z0-9_-]+)?/g)) found.add(m[0]);
  for (const m of context.matchAll(/\b([a-zA-Z_$][a-zA-Z0-9_$]{4,})\s*\(/g)) found.add(m[1]);
  return [...found]
    .map((s) => s.trim())
    .filter((s) => s.length >= 5 && !GENERIC.has(s) && !/^[\d\s]+$/.test(s) && !/\.(md|ts|css|js|json)$/.test(s));
}

/** CSS 클래스는 문서에 `.foo` 로 적히지만 .ts 안에서는 class="foo" 로 산다. */
function occursIn(line, anchor, isCss) {
  if (line.includes(anchor)) return true;
  if (anchor.startsWith(".") && !isCss) return line.includes(anchor.slice(1));
  return false;
}

const RE_COLON = /([A-Za-z0-9_.\-/]+\.(?:ts|css|js|json|html|md)):(\d+)(?:[-~](\d+))?/g;
const RE_LINK = /\(([A-Za-z0-9_./\-]+\.(?:ts|css|js|json|html|md))#L(\d+)(?:-L(\d+))?\)/g;

const results = [];
for (const doc of DOCS) {
  const docLines = fs.readFileSync(doc, "utf8").split(/\r?\n/);
  docLines.forEach((line, index) => {
    const skipZone = docLines.slice(Math.max(0, index - 5), index + 1).some((l) => SKIP_MARKS.some((mark) => l.includes(mark)));
    const record = (cited, start, end, raw) => {
      const base = { doc, docLine: index + 1, raw, context: line.trim() };
      if (skipZone) return results.push({ ...base, verdict: "건너뜀(과거를 가리킴)" });
      const target = resolveTarget(cited);
      if (target.error) return results.push({ ...base, verdict: "⚠️ " + target.error });
      const lines = linesOf(target.path);
      const last = end ? Number(end) : Number(start);
      if (Number(start) > lines.length || last > lines.length) {
        return results.push({ ...base, verdict: `⚠️ 파일 끝을 넘는다 (${target.path} 은 ${lines.length}줄)` });
      }
      if (end && Number(end) < Number(start)) {
        return results.push({ ...base, verdict: `⚠️ 범위의 끝이 시작보다 작다` });
      }
      const isCss = target.path.endsWith(".css");
      const lo = Math.max(0, Number(start) - 1 - WINDOW);
      const hi = Math.min(lines.length, last + WINDOW);
      const near = lines.slice(lo, hi);
      // ⚠️ 앵커는 문서 앞뒤 한 줄까지 보고 뽑는다 — 한 줄만 보면 문장이 걸쳐 있을 때
      //    바로 옆 줄의 이름을 놓쳐 멀쩡한 인용을 「어긋남」으로 잡는다.
      const context3 = docLines.slice(Math.max(0, index - 1), index + 2).join(" ");
      const anchors = anchorsOf(context3).filter((a) => lines.some((l) => occursIn(l, a, isCss)));
      if (anchors.length === 0) return results.push({ ...base, verdict: "판단 못 함(문맥에 앵커가 없다)", warn: target.warn });
      const hit = anchors.find((a) => near.some((l) => occursIn(l, a, isCss)));
      if (hit) return results.push({ ...base, verdict: "맞음", by: hit, warn: target.warn });
      const elsewhere = anchors[0];
      const at = lines.findIndex((l) => occursIn(l, elsewhere, isCss)) + 1;
      results.push({ ...base, verdict: `⚠️ 어긋난 듯 — 「${elsewhere}」 는 :${at} 에 있다`, warn: target.warn });
    };
    let m;
    RE_COLON.lastIndex = 0;
    while ((m = RE_COLON.exec(line))) record(m[1], m[2], m[3], m[0]);
    RE_LINK.lastIndex = 0;
    while ((m = RE_LINK.exec(line))) record(m[1], m[2], m[3], m[0]);
  });
}

const seen = new Set();
const rows = results.filter((r) => {
  const key = `${r.doc}|${r.docLine}|${r.raw}`;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});

// ⚠️ 두 종류를 가른다 — 섞으면 매번 빨간불이 떠서 아무도 안 본다.
//   ① 확실한 잘못: 파일이 없다 · 파일 끝을 넘는다 · 범위의 끝이 시작보다 작다 · 이름이 여럿이다.
//      기계가 틀렸을 수 없다. 종료 코드 1.
//   ② 앵커가 근처에 없다: **후보일 뿐이다.** 63절 대조에서 이 신호 13건 중 13건이
//      멀쩡한 인용이었다(앵커가 파일 앞쪽에 먼저 나왔을 뿐). 사람이 보고 판단한다. 종료 코드 0.
const hard = rows.filter((r) => r.verdict.startsWith("⚠️") && !r.verdict.startsWith("⚠️ 어긋난 듯"));
const soft = rows.filter((r) => r.verdict.startsWith("⚠️ 어긋난 듯"));
const unknown = rows.filter((r) => r.verdict.startsWith("판단 못 함"));
const skipped = rows.filter((r) => r.verdict.startsWith("건너뜀"));
const good = rows.filter((r) => r.verdict === "맞음");

if (hard.length > 0) {
  console.log("━━ 확실한 잘못 ━━");
  for (const row of hard) {
    console.log(`${row.doc}:${row.docLine}  ${row.raw}  ${row.verdict}`);
    console.log(`    ${row.context.slice(0, 140)}`);
  }
  console.log();
}
if (soft.length > 0) {
  console.log("━━ 볼 것 — 앵커가 근처에 없다(대개는 멀쩡하다) ━━");
  for (const row of soft) console.log(`${row.doc}:${row.docLine}  ${row.raw}  ${row.verdict}`);
  console.log();
}
if (showAll) {
  console.log("━━ 나머지 ━━");
  for (const row of [...unknown, ...skipped, ...good]) {
    console.log(`${row.doc}:${row.docLine}  ${row.raw}  ${row.verdict}${row.by ? " [" + row.by + "]" : ""}`);
  }
  console.log();
}

console.log(`인용 ${rows.length}건 — 맞음 ${good.length} · 볼 것 ${soft.length} · 판단 못 함 ${unknown.length} · 건너뜀 ${skipped.length} · ⚠️ 확실한 잘못 ${hard.length}`);
if (hard.length > 0) {
  console.log("⚠️ 확실히 잘못된 인용이 있다. 고치고 다시 돌릴 것.");
  process.exit(1);
}
console.log("인용 대조 통과 — 「볼 것」은 눈으로 확인할 것");
