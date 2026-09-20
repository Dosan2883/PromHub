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
const briefStart = STUDIO.indexOf("const briefFromForm =");
const briefBlock = STUDIO.slice(briefStart, STUDIO.indexOf("skipCopyButton.addEventListener", briefStart));
check(briefBlock.length > 0, "brief 를 만드는 자리를 찾았다");
check(!briefBlock.includes("factSource"), "brief 에 factSource 가 실리지 않는다 (AI 로 안 나간다)");
check(/withSourceAttribution\(\s*\n?\s*draft\.content/.test(STUDIO), "문구를 다 만들면 본문에 출처를 붙인다");
check(SCHEMA.indexOf("factSource") === -1, "서버 프롬프트에도 factSource 가 없다");
const skipCopyStart = STUDIO.indexOf('skipCopyButton.addEventListener("click"');
const skipCopyBlock = STUDIO.slice(skipCopyStart, STUDIO.indexOf('form.addEventListener("submit"', skipCopyStart));
check(skipCopyBlock.length > 0, "문구 건너뛰기 동작을 찾았다");
check(!skipCopyBlock.includes("reportValidity"), "문구 건너뛰기는 필수 입력 검사를 요구하지 않는다");

console.log("\n8. AI 제공자 — 스튜디오와 마이페이지가 같은 것을 고르게 하는가\n");
/**
 * ⚠️⚠️ **40절이 말한 둘 중 「검사로 세우는 것」이다.**
 *
 * 같은 자리(`/api/content-studio/keys`)에 키를 맡기는 화면이 **둘**이 되었다.
 *   `content-studio.ts` 의 `PROVIDER_LABELS`(문구) · `CARD_PROVIDER_LABELS`(카드뉴스)
 *   `my-page.ts` 의 `KEY_SLOTS[].providers`
 * 기능 간 직접 import 를 하지 않는 규칙이라 각자 두었다(CHANNEL_LABELS 와 같은 방식).
 *
 * ⚠️ **한쪽에만 제공자가 있으면 사고가 난다** — 스튜디오에서 맡긴 키를 마이페이지가
 *    이름도 못 붙여 제공자 id 를 날것으로 보여 주고, 반대로 마이페이지에서 맡긴 것을
 *    스튜디오가 모르는 제공자로 친다.
 */
const MYPAGE = fs.readFileSync("src/features/my-page/my-page.ts", "utf8");
const PANEL = fs.readFileSync("src/features/leaderboard/social-accounts-panel.ts", "utf8");
const LEADERBOARD = fs.readFileSync("src/features/leaderboard/leaderboard.ts", "utf8");
const STUDIO_TABLE = (name: string): Map<string, string> => {
  const start = STUDIO.indexOf(`const ${name}`);
  const block = STUDIO.slice(start, STUDIO.indexOf("\n};", start));
  const out = new Map<string, string>();
  for (const m of block.matchAll(/^\s+([a-zA-Z]+):\s*"([^"]+)",/gm)) out.set(m[1], m[2]);
  return out;
};
/** my-page 의 `providers: { … }` 를 자리 차례대로 읽는다(copy · cardNews). */
const myPageProviders = [...MYPAGE.matchAll(/providers:\s*\{([^}]*)\}/g)].map((m) => {
  const out = new Map<string, string>();
  for (const p of m[1].matchAll(/([a-zA-Z]+):\s*"([^"]+)"/g)) out.set(p[1], p[2]);
  return out;
});
check(myPageProviders.length === 2, `마이페이지에서 자리 ${myPageProviders.length}개를 읽었다 (문구·카드뉴스)`);
for (const [at, name] of [[0, "PROVIDER_LABELS"], [1, "CARD_PROVIDER_LABELS"]] as const) {
  const studio = STUDIO_TABLE(name);
  const mine = myPageProviders[at] ?? new Map();
  check(studio.size > 0, `스튜디오에서 ${name} 를 읽었다 (${studio.size}개)`);
  check(studio.size === mine.size, `${name} — 개수가 같다 (스튜디오 ${studio.size} / 마이페이지 ${mine.size})`);
  for (const [id, label] of studio) {
    check(mine.get(id) === label, `  ${id} — 스튜디오 "${label}" / 마이페이지 "${mine.get(id) ?? "(없음)"}"`);
  }
}
// 숏폼은 파일 업로드 흐름으로 바뀌었으므로 스튜디오의 AI 모델 선택 대상이 아니다.
check(!STUDIO.includes("data-video-provider-select"), "스튜디오 AI 모델 선택에서 숏폼 제공자를 제거했다");
check(!STUDIO.includes('data-slot-model-detail="shortForm"'), "사용할 AI 모델에서 숏폼 카드를 제거했다");
check(!MYPAGE.includes('slot: "shortForm"'), "마이페이지 AI 키에서 숏폼 자리를 제거했다");
check(!MYPAGE.includes("shotstack"), "마이페이지에서 Shotstack 키 처리를 제거했다");

console.log("\n9. 키를 바꿨을 때 스튜디오가 다시 읽는가\n");
/**
 * ⚠️ 스튜디오는 시작할 때 한 번 mount 하고 숨겼다 보였다 할 뿐이다(main.ts). 마이페이지에서
 *    키를 지워도 알려 주지 않으면 스튜디오는 계속 「맡겨 둠」으로 보인다. 이 고리를 못 박는다.
 */
/**
 * ⚠️⚠️ **양쪽이 서로 알려야 한다.** 한쪽만 이으면 그 반대에서 바꿨을 때 옛 값이 남는다 —
 *    실제로 스튜디오에서 지운 키가 마이페이지에 「맡겨 둠」으로 남아 있었다(실측).
 * ⚠️ `source` 로 제가 보낸 것은 건너뛴다. 없으면 바꿀 때마다 한 번 더 받아 온다.
 */
for (const [name, src] of [["마이페이지", MYPAGE], ["스튜디오", STUDIO]] as const) {
  check(/dispatchEvent\(new CustomEvent\("promhub:api-keys-changed"/.test(src), `${name}가 키 변경을 알린다`);
  check(/addEventListener\("promhub:api-keys-changed"/.test(src), `${name}가 그 알림을 듣는다`);
  check(/detail\?\.source === "(my-page|studio)"\) return;/.test(src), `${name}가 제가 보낸 알림은 건너뛴다`);
}
check(/source: "studio"/.test(STUDIO) && /source: "my-page"/.test(MYPAGE), "둘이 서로 다른 이름으로 보낸다");
check(/applyStoredApiKeys\(\);/.test(STUDIO), "스튜디오는 듣고 나서 맡긴 키를 다시 읽는다");
/**
 * ⚠️ 다시 읽는 것만으로는 모자랐다. 「맡긴 키 지우기」 단추는 모델 목록·상태 줄까지 되돌리는데
 *    `applyStoredApiKeys` 는 줄만 지워, 마이페이지에서 지우고 오면 옛 목록이 남았다(실측).
 *    **두 길이 같은 정리 함수를 쓰는지** 센다 — 한쪽만 고치면 여기서 걸린다.
 */
const resetCalls = (STUDIO.match(/resetSlotToServer\(slot,/g) || []).length;
check(resetCalls >= 2, `지우는 두 길이 같은 정리 함수를 쓴다 (호출 ${resetCalls}곳)`);
check(/deleteStoredApiKey\(slot\)[\s\S]{0,160}resetSlotToServer\(slot,/.test(STUDIO), "「맡긴 키 지우기」가 그 함수를 쓴다");
check(/had\.has\(slot\) && !storedKeySlots\.has\(slot\)\) resetSlotToServer/.test(STUDIO), "다시 읽었을 때 없어진 자리도 그 함수를 쓴다");

console.log("\n10. 모델 — 마이페이지에서 고른 것이 홍보물 만들기에 닿는가\n");
/**
 * ⚠️ 저장은 공용 모듈 한 벌이지만(52절 (4)), **받는 쪽이 성격을 잘못 재면 버려진다.**
 *    맡긴 키는 서버에 있어 입력칸이 비는데, 예전에는 그것으로 「server」라 판정해
 *    마이페이지가 저장한 `scope: "key"` 를 무시했다(실측).
 */
check(/storeModel\(slot, \{ scope: "key"/.test(MYPAGE), "마이페이지가 key 성격으로 저장한다");
check(/storedKeySlots\.has\(slot\);/.test(STUDIO), "스튜디오가 맡긴 키도 key 로 센다");
check(/option\.value === saved\.model\)\) return;/.test(STUDIO), "아직 그 목록이 아니면 저장값을 안 버린다");
check(/loadStoredModel/.test(MYPAGE) && /model-catalog\/model-store/.test(MYPAGE), "마이페이지가 공용 모델 모듈을 쓴다");
/** ⚠️ 반대 방향도 있어야 한다 — 홍보물 만들기에서 바꾼 것이 마이페이지에 닿아야 한다. */
for (const [name, src] of [["마이페이지", MYPAGE], ["스튜디오", STUDIO]] as const) {
  check(/addEventListener\("promhub:model-changed"/.test(src), `${name}가 모델 변경을 듣는다`);
  check(/select\.value === saved\.model\) return;/.test(src), `${name}가 값이 같으면 고리를 끊는다`);
}
check(/loadKeys\(true\);/.test(MYPAGE), "마이페이지는 듣고 나서 다시 받아 온다");

/**
 * ⚠️ SNS 계정도 **같은 구멍이 있었다.** 성과 화면에서 해제하면 마이페이지의 목록이 옛것으로
 *    남는다. 두 화면이 같은 것을 그리는 자리는 전부 이 고리가 있어야 한다.
 */
check(/addEventListener\("promhub:social-accounts-changed"/.test(MYPAGE), "마이페이지가 SNS 변경을 듣는다");
check(/loadSocial\(true\);/.test(MYPAGE), "듣고 나서 계정을 다시 받아 온다");
check(/dispatchEvent\(new CustomEvent\("promhub:social-accounts-changed"\)\)/.test(PANEL), "연결·해제가 그 변경을 알린다");
/**
 * ⚠️ SNS 로그인에서 돌아오면 **마이페이지의 그 탭**으로 간다. 예전에는 성과 화면의
 *    계정 관리창을 다시 열었는데, 연결·해제가 마이페이지로 옮겨 온 뒤로는
 *    「내 정보」 탭 위에 창이 겹쳐 떠 방금 연결한 것이 어디 반영됐는지 안 보였다(실측).
 */
const MAIN = fs.readFileSync("src/main.ts", "utf8");
check(/screen: "my-page"/.test(MAIN) && /promhub:my-page-tab/.test(MAIN), "OAuth 가 돌아오면 마이페이지로 보낸다");
check(/tab: "social"/.test(MAIN), "그 중에서도 「SNS 연결」 탭으로 보낸다");
check(!/social-oauth[\s\S]{0,400}manage-social-accounts/.test(MAIN), "돌아올 때 계정 관리창을 다시 열지 않는다");
check(/addEventListener\("promhub:my-page-tab"/.test(MYPAGE), "마이페이지가 그 요청을 받는다");
check(/data = undefined;/.test(LEADERBOARD), "성과가 그 신호에 캐시를 버린다");

console.log("\n11. SNS 연결 상태와 성과 조회 상태를 구분하는가\n");
/**
 * Instagram·YouTube·Facebook·X 계정은 연결 직후처럼 아직 성과가 없을 수 있다.
 * 이때 trend가 없다는 이유로 다른 카드 모양이나 「연동이 필요합니다」를 쓰면
 * 마이페이지의 연결 상태와 모순된다.
 */
check(/const value = trend \? sumPlatform\(trend, metric\) : 0;/.test(LEADERBOARD), "성과가 없는 연결 계정의 지표를 0으로 표시한다");
check(/const change = trend \? trendChange\(\[trend\], metric\) : 0;/.test(LEADERBOARD), "성과가 없는 연결 계정의 변화를 0으로 표시한다");
check(/const body = account\.connected[\s\S]{0,500}leaderboard-chart__chip-value[\s\S]{0,500}연동이 필요합니다/.test(LEADERBOARD), "연결된 계정은 성과가 없어도 성과가 있는 카드와 같은 마크업을 쓴다");
check(/hasConnectedAccount[\s\S]{0,500}SNS 계정이 연결되어 있습니다\. 아직 집계된 성과가 없습니다/.test(LEADERBOARD), "빈 그래프도 연결 계정을 미연동으로 안내하지 않는다");
check(/\$\{channelCardsMarkup\(data\.accounts, visibleTrends/.test(LEADERBOARD), "성과 추이가 없어도 채널별 연결 상태를 표시한다");
check(/\["instagram", "youtube", "facebook", "x"\]/.test(LEADERBOARD), "연결 상태 판정이 지원하는 SNS 네 종류를 모두 받는다");
check(/connected\.size > 0[\s\S]{0,220}SNS 계정이 연결되어 있습니다[\s\S]{0,260}연결된 SNS 계정이 없습니다/.test(LEADERBOARD), "상단 안내는 성과 유무가 아니라 연결 상태를 따른다");

const deckSource = fs.readFileSync("src/features/deck/deck.ts", "utf8");
const metricsSource = fs.readFileSync("src/features/leaderboard/leaderboard-metrics.ts", "utf8");
const deckTestFile = path.join(DIR, "labels-deck-channels.mts");
fs.writeFileSync(deckTestFile, [
  extract(FEED, "function escapeHtml"),
  extract(metricsSource, "function sumPlatform"),
  extract(metricsSource, "function trendChange"),
  extract(metricsSource, "function changeText"),
  'const numberFormatter = new Intl.NumberFormat("ko-KR");',
  'const PLATFORM_LABELS = { instagram: "Instagram", youtube: "YouTube", facebook: "Facebook", x: "X" };',
  'const channelMarkMarkup = () => "";',
  extract(deckSource, "function channelBarsMarkup"),
  "export { channelBarsMarkup };",
].join("\n\n"));
const deckTest = await import(pathToFileURL(deckTestFile).href + "?v=" + fs.statSync(deckTestFile).mtimeMs);
for (const platform of ["instagram", "youtube", "facebook", "x"]) {
  const account = { platform, connected: true };
  const empty = deckTest.channelBarsMarkup([account], []);
  check(empty.includes('data-connected="true"') && !empty.includes("연동이 필요합니다")
    && empty.includes('class="deck-summary-channel__value">0</span>') && empty.includes("변화 없음"),
  `대시보드 ${platform}: 성과가 없어도 연결 표시와 0 유지`);
  const measured = deckTest.channelBarsMarkup([account], [{ platform, points: [{ views: 12 }, { views: 18 }] }]);
  check(measured.includes('class="deck-summary-channel__value">30</span>'), `대시보드 ${platform}: 실제 성과 합계 유지`);
  const disconnected = deckTest.channelBarsMarkup([{ ...account, connected: false }], []);
  check(disconnected.includes('data-connected="false"') && disconnected.includes("연동이 필요합니다"),
    `대시보드 ${platform}: 미연동 계정 안내 유지`);
}

const leaderboardTrendTestFile = path.join(DIR, "labels-leaderboard-trends.mts");
fs.writeFileSync(leaderboardTrendTestFile, [
  "type LeaderboardData = any; type SocialTrend = any;",
  extract(LEADERBOARD, "function zeroTrendDates"),
  extract(LEADERBOARD, "function connectedTrends"),
  "export { connectedTrends };",
].join("\n\n"));
const leaderboardTrendTest = await import(pathToFileURL(leaderboardTrendTestFile).href + "?v=" + fs.statSync(leaderboardTrendTestFile).mtimeMs);
const continuousZeroTrends = leaderboardTrendTest.connectedTrends({
  generatedAt: "2026-09-20T12:00:00.000Z",
  periodDays: 3,
  accounts: [
    { platform: "facebook", connected: true },
    { platform: "instagram", connected: true },
    { platform: "youtube", connected: false },
  ],
  trends: [{ platform: "instagram", points: [
    { date: "2026-09-18", views: 1, likes: 2, followers: 3 },
    { date: "2026-09-19", views: 4, likes: 5, followers: 6 },
    { date: "2026-09-20", views: 7, likes: 8, followers: 9 },
  ] }],
});
check(continuousZeroTrends.length === 2, "성과 화면은 연결된 SNS만 추이에 포함한다");
check(continuousZeroTrends[0].platform === "facebook"
  && continuousZeroTrends[0].points.length === 3
  && continuousZeroTrends[0].points.every((point) => point.views === 0 && point.likes === 0 && point.followers === 0),
"성과가 없는 연결 SNS를 선택 기간 내내 0인 추이로 만든다");
check(continuousZeroTrends[1].platform === "instagram" && continuousZeroTrends[1].points[2].views === 7,
  "성과가 있는 연결 SNS의 실제 추이는 유지한다");

console.log("\n" + (fail === 0 ? "전부 통과" : fail + "건 실패"));

// pnpm verify가 실패 지점에서 멈추도록 종료 코드를 남긴다.
process.exitCode = fail === 0 ? 0 : 1;
