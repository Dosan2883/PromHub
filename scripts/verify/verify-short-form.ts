import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMp4Video, MAXIMUM_SHORT_FORM_UPLOAD_BYTES } from "../../server/features/content-studio/short-form-upload.ts";

const studio = readFileSync(new URL("../../src/features/content-studio/content-studio.ts", import.meta.url), "utf8");
const myPage = readFileSync(new URL("../../src/features/my-page/my-page.ts", import.meta.url), "utf8");
const postFeed = readFileSync(new URL("../../src/features/post-feed/post-feed.ts", import.meta.url), "utf8");
const styles = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const copyProviders = ["openai", "gemini", "anthropic"]
  .map((provider) => readFileSync(new URL(`../../server/features/content-studio/providers/${provider}-copywriter.ts`, import.meta.url), "utf8"))
  .join("\n");

assert.doesNotMatch(studio, /data-action="video"/, "숏폼 만들기 버튼이 남아 있다");
assert.doesNotMatch(studio, /data-video-provider-select/, "사용할 AI 모델에 숏폼 제공자 선택이 남아 있다");
assert.doesNotMatch(studio, /data-slot-model-detail="shortForm"/, "사용할 AI 모델에 숏폼 카드가 남아 있다");
assert.doesNotMatch(myPage, /slot: "shortForm"/, "마이페이지 AI 키에 숏폼 입력 자리가 남아 있다");
assert.doesNotMatch(myPage, /shotstack/i, "마이페이지에 Shotstack 키 처리가 남아 있다");
assert.doesNotMatch(studio, /shortFormScript|draft-script|regen-script|숏폼 대본/, "홍보물 만들기에 숏폼 대본 처리가 남아 있다");
assert.doesNotMatch(postFeed, /shortFormScript|숏폼 대본/, "피드 상세에 숏폼 대본이 남아 있다");
assert.doesNotMatch(copyProviders, /shortFormScript|shortFormPromptLine/, "문구 AI가 숏폼 대본을 계속 생성한다");
assert.doesNotMatch(studio, /← 전 단계|wizard-back|publish-panel__back|back-to-review/, "별도 이전 단계 버튼이 남아 있다");
assert.doesNotMatch(styles, /\.studio-wizard-back|\.publish-panel__back/, "제거한 이전 단계 버튼 스타일이 남아 있다");
assert.match(studio, /data-studio-step="\$\{step\}"/, "상단 단계가 버튼으로 렌더되지 않는다");
assert.match(studio, /activeStep = nextStep;/, "누른 단계를 현재 화면으로 바꾸지 않는다");
assert.match(studio, /cardnewsPanel\.hidden = activeStep !== 2;/, "생성 단계를 눌렀을 때 카드뉴스 검토가 숨지 않는다");
assert.match(studio, /shortformPanel\.hidden = activeStep !== 2;/, "생성 단계를 눌렀을 때 숏폼 검토가 숨지 않는다");
assert.match(studio, /publishPanel\.hidden = activeStep !== 3;/, "검토 단계를 눌렀을 때 배포 내용이 숨지 않는다");
assert.match(styles, /\.studio-steps__button\s*\{/, "단계 버튼 스타일이 없다");
assert.match(studio, /data-action="wizard-to-cardnews"[^>]*>카드뉴스 만들기<\/button>/, "생성에서 검토로 가는 카드뉴스 만들기 버튼이 없다");
assert.match(studio, /phase = "review";\s*activeStep = 1;/, "문구 생성 뒤 생성 단계에 머물지 않는다");
assert.match(studio, /if \(cuts\.length === 0\) imageButton\.click\(\);/, "검토 단계로 갈 때 카드뉴스 생성을 시작하지 않는다");
assert.match(studio, /data-action="video-upload"[^>]*>숏폼 업로드<\/button>/, "숏폼 업로드 버튼이 없다");
assert.match(studio, /accept="video\/mp4,\.mp4"/, "파일 선택이 MP4로 제한되지 않았다");
assert.match(studio, /await uploadShortForm\(file\)/, "고른 파일이 업로드 API로 가지 않는다");
assert.match(studio, new RegExp(`maximumShortFormUploadBytes = ${MAXIMUM_SHORT_FORM_UPLOAD_BYTES / (1024 * 1024)} \\* 1024 \\* 1024`));

const mp4 = Buffer.alloc(12);
mp4.write("ftyp", 4, "latin1");
assert.equal(isMp4Video(mp4), true);
assert.equal(isMp4Video(Buffer.from("not an mp4")), false);
assert.equal(MAXIMUM_SHORT_FORM_UPLOAD_BYTES, 64 * 1024 * 1024);

/**
 * 숏폼을 **컷으로 만들던 길**이 다시 생기지 않게 막는다.
 *
 * 숏폼이 업로드로 바뀐 뒤(`6df158c`)에도 「영상에 넣을 컷 고르기」가 코드에 통째로 남아 있었다.
 * 마크업은 없어져 화면에는 안 떴지만, 상태·임시저장·클릭 처리·스타일이 그대로라
 * **읽는 사람에게는 살아 있는 기능처럼 보였다.** 지운 것을 지운 채로 두려면 검사가 필요하다(40절).
 */
assert.doesNotMatch(studio, /videoPicks|videoPickList|renderVideoPicks|renderVideoImages/, "숏폼 컷 고르기가 남아 있다");
assert.doesNotMatch(studio, /MAX_VIDEO_CUTS|VIDEO_SECONDS_PER_CUT|VIDEO_MINIMUM_SECONDS/, "숏폼 영상 길이 계산이 남아 있다");
assert.doesNotMatch(studio, /SHORT_FORM_ATTRIBUTION/, "렌더용 숏폼 출처 자리가 남아 있다");
/**
 * ⚠️ 렌더에 보낼 그림 주소(`shotstackImageUrl`)도 함께 없앴다.
 *    보낼 곳이 사라진 뒤에도 **값을 붙드는 코드만 11군데** 남아, 쓰기만 하고 아무도 읽지
 *    않는 변수가 되어 있었다. 읽는 곳이 없는 값은 고쳐도 티가 안 나서 더 오래 산다.
 */
assert.doesNotMatch(studio, /shotstackImageUrl/, "렌더용 그림 주소가 남아 있다");
assert.doesNotMatch(styles, /\.shortform-picks?[\s_{[:]/, "숏폼 컷 고르기 스타일이 남아 있다");

const studioApi = readFileSync(new URL("../../src/features/content-studio/content-studio-api.ts", import.meta.url), "utf8");
assert.doesNotMatch(studioApi, /queueVideo|fetchVideoStatus/, "숏폼 렌더 요청 함수가 남아 있다");
assert.match(studioApi, /short-form-upload/, "숏폼 업로드 API가 없다");

const routes = readFileSync(new URL("../../server/features/content-studio/content-studio-routes.ts", import.meta.url), "utf8");
assert.match(routes, /\/api\/content-studio\/short-form-upload/);
assert.doesNotMatch(routes, /queueShortFormVideo|getShortFormVideoStatus|\/short-form\"/, "쓰지 않는 Shotstack 렌더 API가 남아 있다");
assert.match(routes, /await dependencies\.getAuthenticatedUser\(\)/, "업로드 경로가 로그인을 확인하지 않는다");
assert.match(routes, /contentType !== "video\/mp4"/, "업로드 경로가 Content-Type을 확인하지 않는다");
assert.match(routes, /isMp4Video\(body\)/, "업로드 경로가 실제 MP4 헤더를 확인하지 않는다");

console.log("숏폼 대본 제거 · 업로드 버튼 · 크기 상한 · MP4 검증 통과");
