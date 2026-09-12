import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** 추출한 조각은 저장소가 아니라 OS 임시 폴더에 쓴다. */
const DIR = os.tmpdir();
const FEED = fs.readFileSync("src/features/post-feed/post-feed.ts", "utf8");
const STUDIO = fs.readFileSync("src/features/content-studio/content-studio.ts", "utf8");
const CSS = fs.readFileSync("src/styles.css", "utf8");

/** 매개변수 타입 주석의 {}에 걸리지 않게, 괄호가 닫힌 뒤 첫 { 부터 본문으로 센다. */
function extract(source, head) {
  const start = source.indexOf(head);
  if (start < 0) throw new Error("찾지 못함: " + head);
  let i = start, paren = 0;
  for (; i < source.length; i++) {
    if (source[i] === "(") paren++;
    else if (source[i] === ")") paren--;
    else if (source[i] === "{" && paren === 0) break;
  }
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("닫히지 않음: " + head);
}

const file = path.join(DIR, "labels-extract.mts");
fs.writeFileSync(file, [
  'type PostImageSource = { kind: "tourism-api" | "ai-generated"; provider: string; title?: string; location?: string };',
  "type Post = { generation?: unknown; media?: { imageSource?: PostImageSource } };",
  extract(FEED, "function escapeHtml"),
  FEED.slice(FEED.indexOf("const COPY_PROVIDER_LABELS"), FEED.indexOf("\n};", FEED.indexOf("const COPY_PROVIDER_LABELS")) + 3),
  extract(FEED, "function provenanceBadges"),
  extract(STUDIO, "function imageSourceLabel"),
  "export { provenanceBadges, imageSourceLabel };",
].join("\n\n"));

globalThis.document = {
  createElement: () => ({
    _t: "",
    set textContent(v) { this._t = v; },
    get innerHTML() { return this._t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); },
  }),
};

const M = await import(pathToFileURL(file).href + "?v=" + fs.statSync(file).mtimeMs);

let fail = 0;
const check = (ok, l) => { console.log(`   ${ok ? "OK  " : "실패"}  ${l}`); if (!ok) fail++; };

const KTO = { kind: "tourism-api", provider: "한국관광공사 관광사진 API", location: "고창" };
const KTO_NOLOC = { kind: "tourism-api", provider: "한국관광공사 관광사진 API" };
const AI = { kind: "ai-generated", provider: "Pollinations.ai" };

/** 피드 배지에서 이미지 출처 배지의 문구만 뽑는다. */
const feedLabel = (source) => {
  const html = M.provenanceBadges({ generation: { provider: "gemini" }, media: { imageSource: source } });
  const m = html.match(/data-kind="(?:tourism-api|ai-generated)">([^<]*)</);
  return m ? m[1] : "";
};

console.log("1. 네 곳의 문구 — 같은 함수에서 나오는가\n");
for (const [name, src] of [["관광공사 + 지역", KTO], ["관광공사, 지역 없음", KTO_NOLOC], ["AI 생성", AI]]) {
  const feed = feedLabel(src);
  const studio = M.imageSourceLabel(src);
  console.log(`   ${name}`);
  console.log(`      피드 카드·상세     "${feed}"`);
  console.log(`      검수·배포          "${studio}"`);
  check(feed === studio, `${name} — 피드와 스튜디오가 같은 문구`);
  check(!feed.includes("API 원본 사진"), `${name} — "API 원본 사진" 접두어 사라짐`);
}
check(M.imageSourceLabel(KTO) === "원본 사진 · 한국관광공사 관광사진 API · 고창", "요청하신 최종 문구와 일치");
check(M.imageSourceLabel(AI) === "AI 생성 이미지 · Pollinations.ai", "ai-generated 접두어는 그대로");

console.log("\n2. 스튜디오 안에서 한 함수를 공유하는가\n");
check(/publishSource\.textContent = imageSourceLabel\(imageSource\);/.test(STUDIO), "배포 요약이 공용 함수 사용");
check(/cardnewsSource\.textContent = imageSource \? imageSourceLabel\(imageSource\) : "";/.test(STUDIO), "검수 캡션이 같은 공용 함수 사용");
check((STUDIO.match(/`원본 사진 · \$\{/g) || []).length === 1, "문구 리터럴이 스튜디오에 한 벌만 존재");

console.log("\n3. imageSource가 없는 옛 게시물\n");
const old = M.provenanceBadges({ generation: { provider: "gemini" }, media: { cardNewsImageUrl: "/x.png" } });
check(!/data-kind="tourism-api"|data-kind="ai-generated"/.test(old), "피드: 이미지 배지 없이 AI 문구 배지만");
// 배지가 제공자를 따라가도록 고친 뒤로는 정돈된 표기(Gemini)를 낸다.
check(old.includes("AI 문구 · Gemini"), "피드: 문구 배지는 그대로 렌더");
check(M.provenanceBadges({ generation: { provider: "openai" } }).includes("AI 문구 · OpenAI"), "피드: OpenAI 게시물은 OpenAI로 표시");
check(M.provenanceBadges({ generation: { provider: "mistral" } }).includes(">AI 문구<"), "피드: 모르는 제공자는 이름 없이 'AI 문구'만");
check(M.provenanceBadges({}) === "", "피드: generation도 없으면 아무것도 안 나옴");
check(/cardnewsSource\.hidden = !imageSource;/.test(STUDIO), "검수: imageSource 없으면 hidden");
check(/<p class="cardnews-source" hidden><\/p>/.test(STUDIO), "검수: 초기 마크업이 hidden");
check(CSS.includes(".cardnews-source[hidden] { display: none; }"), "검수: [hidden] 규칙 명시");

console.log("\n4. 무수정 확인\n");
/**
 * ⚠️⚠️ **자리 검사 둘을 풀었다 — 94절.**
 *
 * 예전에는 이랬다:
 *   - `provenanceBadges(post)` 호출이 **정확히 2곳**(피드 카드 · 상세)
 *   - `.post-provenance__badge[data-kind=…]` 민트·앰버 분기가 **CSS 에 그대로**
 *
 * 시안대로 **배지를 카드에서 빼고 상세로 옮기면** 호출이 1곳이 되고 배지 스타일도 바뀐다.
 * 그런데 **이 검사가 지키려는 것은 「배지가 어디 있나」가 아니라
 * 「피드와 스튜디오가 같은 문구를 쓰나」**다(위 1절 · `:72`).
 * **자리를 못 박는 부분만 풀고 문구 검사는 그대로 둔다.**
 *
 * ⚠️ 그래서 「없어졌는지」가 아니라 **「적어도 한 곳에서 쓰이는지」**를 센다 —
 *    함수가 통째로 죽으면 그것은 잡아야 한다.
 * ⚠️ 팀원 검사 파일이다(`d06bba7` 계열). 무엇을 왜 풀었는지 여기 남긴다.
 */
const badgeCalls = (FEED.match(/provenanceBadges\(post\)/g) || []).length;
check(badgeCalls >= 1, `피드가 공용 배지 함수를 쓴다 (지금 ${badgeCalls}곳 — 자리는 안 따진다)`);
check(/class="post-provenance"/.test(FEED), "배지 마크업이 살아 있다");
const cap = CSS.slice(CSS.indexOf(".cardnews-source {"), CSS.indexOf(".cardnews-source {") + 260);
// ⚠️ 기대값을 --faint-mark 에서 --faint 로 올렸다(2026-08-30).
// --faint-mark 는 흰 면 위 대비 1.99 라 읽는 글자로는 사실상 안 보인다 — 결정문 48절.
// 이 검사가 지키려는 것은 「모노체」와 「하드코딩 색 금지」이지 특정 색이 아니다.
check(cap.includes("color: var(--faint)") && cap.includes("font-family: var(--mono)"), "검수 캡션은 모노체 + --faint");
check(!/#[0-9a-fA-F]{3,8}\b/.test(cap), "캡션에 하드코딩 hex 없음");

console.log("\n5. 배포 채널 이름 — 피드와 스튜디오가 갈라지지 않았는가\n");
/**
 * ⚠️⚠️ **40절이 말한 둘 중 「검사로 세우는 것」이다** — 95절.
 *
 * 채널의 한국어 이름이 두 곳에 있다.
 *   `content-studio.ts` 의 `CHANNELS`  — 배포 화면이 쓴다(원본)
 *   `post-feed.ts` 의 `CHANNEL_LABELS` — 상세의 배포 띠가 쓴다
 * 기능 간 직접 import 를 하지 않는 규칙이라 각자 두었다(COPY_PROVIDER_LABELS 와 같은 방식).
 * **두 벌이 갈라지는 것은 이 검사가 막는다.** 한쪽만 고치면 여기서 걸린다.
 *
 * ⚠️ 피드가 **모든** 채널을 알 필요는 없다 — 피드는 `deployment.channels` 에 실제로 오는 것만 그린다.
 *    그래서 「피드에 있는 것이 스튜디오와 같은가」만 본다. 빠진 것은 id 가 그대로 보이고
 *    그것은 이름을 지어내는 것보다 낫다.
 */
const studioChannels = new Map<string, string>();
for (const m of STUDIO.matchAll(/id:\s*"([^"]+)",\s*\n\s*name:\s*"([^"]+)"/g)) {
  studioChannels.set(m[1], m[2]);
}
const feedChannels = new Map<string, string>();
const feedBlock = FEED.slice(FEED.indexOf("const CHANNEL_LABELS"), FEED.indexOf("\n};", FEED.indexOf("const CHANNEL_LABELS")));
for (const m of feedBlock.matchAll(/"?([a-z-]+)"?:\s*"([^"]+)"/g)) {
  if (m[1] !== "CHANNEL_LABELS") feedChannels.set(m[1], m[2]);
}
check(studioChannels.size >= 8, `스튜디오에서 채널 ${studioChannels.size}개를 읽었다`);
check(feedChannels.size >= 1, `피드에서 채널 이름 ${feedChannels.size}개를 읽었다`);
for (const [id, label] of feedChannels) {
  const studio = studioChannels.get(id);
  check(studio === label, `${id} — 피드 "${label}" / 스튜디오 "${studio ?? "(없음)"}"`);
}

console.log("\n6. 「확실한 정보」 글자 수 — 화면과 서버가 같은 길이를 보는가\n");
/**
 * ⚠️⚠️ **40절이 말한 둘 중 「검사로 세우는 것」이다.**
 *
 * 같은 길이가 두 곳에 있다.
 *   `src/features/content-studio/content-studio.ts` 의 `KNOWN_FACTS_LIMIT` — 글칸이 막는 길이
 *   `server/.../providers/copy-schema.ts` 의 `OVERVIEW_LIMIT`              — 프롬프트에서 자르는 길이
 * 기능 간 직접 import 를 하지 않는 규칙이라 각자 두었다(CHANNEL_LABELS 와 같은 방식).
 *
 * ⚠️ **화면 쪽이 더 크면 사고가 난다** — 담당자는 500자를 넘겨 적을 수 있는데 서버가 잘라 버리고,
 *    잘렸다는 말이 어디에도 안 나온다. 적어 넣은 줄 아는 사실이 AI 에게 안 가는 자리다.
 *    (작으면 손해는 아니지만 적을 수 있는 자리를 놀리는 것이라 같은 값으로 못 박는다.)
 * ⚠️ maxlength 도 함께 본다. 상수만 맞고 글칸에 안 걸려 있으면 막는 것이 아무것도 없다.
 */
const SCHEMA = fs.readFileSync("server/features/content-studio/providers/copy-schema.ts", "utf8");
const clientLimit = Number(STUDIO.match(/const KNOWN_FACTS_LIMIT = (\d+);/)?.[1]);
const serverLimit = Number(SCHEMA.match(/const OVERVIEW_LIMIT = (\d+);/)?.[1]);
check(Number.isFinite(clientLimit), `화면에서 KNOWN_FACTS_LIMIT 를 읽었다 (${clientLimit})`);
check(Number.isFinite(serverLimit), `서버에서 OVERVIEW_LIMIT 를 읽었다 (${serverLimit})`);
check(clientLimit === serverLimit, `두 길이가 같다 — 화면 ${clientLimit} / 서버 ${serverLimit}`);
check(/maxlength="\$\{KNOWN_FACTS_LIMIT\}"/.test(STUDIO), "글칸 maxlength 가 그 상수를 쓴다 (숫자를 따로 적지 않았다)");
check(/knownFacts\.slice\(0, OVERVIEW_LIMIT\)/.test(SCHEMA), "서버가 그 상수로 자른다");

console.log("\n7. 자료 출처 — 적은 것이 AI 로 새어 나가지 않는가\n");
/**
 * ⚠️⚠️ 출처 칸은 **붙이기만 하는 값**이다. 프롬프트로 보내면 두 가지가 열린다 —
 *    ① AI 가 그 주소를 열어 본 척 내용을 지어낸다.
 *    ② 서버가 남의 주소를 부르러 나가는 길(SSRF)이 생긴다.
 *    그래서 브리프에 실리지 않는 것을 **검사로 못 박는다.** 나중에 무심코 넣으면 여기서 걸린다.
 */
const briefBlock = STUDIO.slice(STUDIO.indexOf("brief = {"), STUDIO.indexOf("if (submitButton) submitButton.disabled = true;"));
check(briefBlock.length > 0, "brief 를 만드는 자리를 찾았다");
check(!briefBlock.includes("factSource"), "brief 에 factSource 가 실리지 않는다 (AI 로 안 나간다)");
check(/withSourceAttribution\(\s*\n?\s*draft\.content/.test(STUDIO), "문구를 다 만들면 본문에 출처를 붙인다");
check(SCHEMA.indexOf("factSource") === -1, "서버 프롬프트에도 factSource 가 없다");

console.log("\n" + (fail === 0 ? "전부 통과" : fail + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = fail === 0 ? 0 : 1;
