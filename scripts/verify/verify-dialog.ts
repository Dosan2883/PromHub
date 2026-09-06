import fs from "node:fs";
import path from "node:path";

/* ──────────────────────────────────────────────────────────────
   닫힌 <dialog> 가 화면에서 사라지는가.

   ⚠️ 브라우저 기본 스타일시트에 dialog:not([open]) { display: none } 이 있다.
   다이얼로그 **자신에게** display 를 주면 그것을 덮어, close() 뒤에도
   position: fixed 인 상자가 마지막 좌표에 그대로 그려진다.
   open 은 false 이고 aria 도 0 인데 화면에는 남는다 — 결정문 11절 함정 (30).

   검사 문구:
     <dialog> 자신을 겨냥한 규칙이 display 를 선언하면,
     같은 클래스의 :not([open]) 규칙이 display: none 으로 되돌려야 한다.

   ⚠️ 못 잡는 것 둘. 이 스크립트를 믿기 전에 읽을 것.
   - 인라인 style 로 넣는 display. 여기서는 src/styles.css 만 읽는다.
     (지금 placeSheet 는 left·top 만 넣으므로 해당 없다)
   - visibility·opacity 로 감추는 경우. 규칙이 달라 이 검사의 대상이 아니다.
   ────────────────────────────────────────────────────────────── */

const CSS = fs.readFileSync("src/styles.css", "utf8").replace(/\r\n/g, "\n");
let fail = 0;
const check = (ok, label) => { console.log(`   ${ok ? "OK  " : "실패"}  ${label}`); if (!ok) fail++; };

/* ── 1. <dialog> 클래스를 소스에서 뽑는다 ──
   손으로 적으면 여덟째 다이얼로그가 생겼을 때 말없이 빠진다. */

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".ts")) files.push(full);
  }
})("src");

const classes = new Map(); // 클래스 이름 → 처음 나온 자리
let byCreate = 0;
let byMarkup = 0;

const remember = (raw, where) => {
  for (const name of raw.trim().split(/\s+/)) if (name && !classes.has(name)) classes.set(name, where);
};

for (const file of files) {
  const src = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const at = (index) => `${file.replace(/\\/g, "/")}:${src.slice(0, index).split("\n").length}`;

  // createElement("dialog") 바로 뒤의 className 대입
  for (const m of src.matchAll(/createElement\(\s*["']dialog["']\s*\)/g)) {
    const near = src.slice(m.index, m.index + 240);
    const cls = near.match(/\.className\s*=\s*["']([^"']+)["']/);
    if (cls) { remember(cls[1], at(m.index)); byCreate++; }
  }
  // 마크업 문자열 안의 <dialog class="…">
  for (const m of src.matchAll(/<dialog\b[^>]*\bclass=["']([^"']+)["']/g)) {
    remember(m[1], at(m.index));
    byMarkup++;
  }
}

console.log("\n1. <dialog> 목록 — 소스에서 뽑는다\n");
check(
  classes.size > 0,
  `createElement("dialog") ${byCreate}곳 · 인라인 <dialog class> ${byMarkup}곳 → 클래스 ${classes.size}개`,
);
// ⚠️ 0개면 관용구가 바뀐 것이다. 그대로 두면 아래가 통째로 빈 검사가 된다 — 함정 (29) 의 성격.
if (classes.size === 0) {
  console.log("\n다이얼로그를 하나도 못 찾았다. 위 두 관용구가 바뀐 것이다 — 이 스크립트를 고쳐야 한다.");
  process.exitCode = 1;
  process.exit();
}

/* ── 2. styles.css 의 규칙을 전부 꺼낸다 ──
   @media 안쪽도 같이 본다. 주석은 자리를 지운 공백으로 바꿔 줄 번호를 지킨다. */

const CSS_NC = CSS.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const rules = [];
{
  const stack = [];
  let buf = "";
  for (let i = 0; i < CSS_NC.length; i++) {
    const ch = CSS_NC[i];
    if (ch === "{") { stack.push({ sel: buf.trim(), start: i }); buf = ""; }
    else if (ch === "}") {
      const top = stack.pop();
      if (top) {
        const body = CSS_NC.slice(top.start + 1, i);
        // 안에 또 { 가 있으면 @media 같은 묶음이다. 잎 규칙만 담는다.
        if (!body.includes("{")) rules.push({ sel: top.sel, body, line: CSS_NC.slice(0, top.start).split("\n").length });
      }
      buf = "";
    } else buf += ch;
  }
}

/** 선택자의 주인공(맨 오른쪽 복합 선택자). `.a .b` 는 `.b` 가 주인공이다. */
const subjectOf = (selector) => selector.trim().split(/\s+|>|\+|~/).filter(Boolean).pop() ?? "";

/** 규칙 안의 display 선언값. 없으면 null. */
const displayOf = (body) => {
  let found = null;
  for (const [, value] of body.matchAll(/(?:^|[;\s])display\s*:\s*([^;}]+)/g)) found = value.trim();
  return found; // 마지막 선언이 이긴다 — CSS와 같은 규칙
};

/** 이 규칙이 그 클래스의 다이얼로그 **자신**을 겨냥하는가. */
const aims = (rule, cls) => {
  const token = new RegExp(`\\.${cls.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}(?![\\w-])`);
  return rule.sel.split(",").some((one) => {
    const subject = subjectOf(one);
    if (!subject || subject.includes("::")) return false; // ::backdrop 은 다이얼로그 자신이 아니다
    return token.test(subject);
  });
};

/* ── 3. 검사 ── */

console.log("\n2. 닫힌 다이얼로그가 화면에서 사라지는가\n");

for (const [cls, where] of [...classes].sort()) {
  const aimed = rules.filter((r) => aims(r, cls) && displayOf(r.body) !== null);
  const givers = aimed.filter((r) => !r.sel.includes(":not([open])"));
  const guards = aimed.filter((r) => r.sel.includes(":not([open])") && displayOf(r.body) === "none");

  const name = ("." + cls).padEnd(24);
  if (givers.length === 0) {
    check(true, `${name} 자신에게 display 를 안 준다 — 브라우저 기본이 그대로 산다  (${where})`);
    continue;
  }
  const gave = givers.map((r) => `display: ${displayOf(r.body)} (styles.css:${r.line})`).join(" · ");
  check(
    guards.length > 0,
    guards.length > 0
      ? `${name} ${gave} → :not([open]) { display: none } (styles.css:${guards[0].line})`
      : `${name} ${gave} — ⚠️ .${cls}:not([open]) { display: none } 이 없다. 닫아도 화면에 남는다`,
  );
}

console.log("\n" + (fail === 0 ? "다이얼로그 닫힘 규칙 통과" : fail + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = fail === 0 ? 0 : 1;
