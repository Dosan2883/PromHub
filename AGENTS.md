# Project Agent Guidelines

## Language requirement

- Write all production code, tests, scripts, and configuration code in TypeScript only.
- Use `.ts` or `.tsx` files; do not create or add JavaScript files.

## Feature-oriented implementation

- Organize new code by feature or domain. Keep the files, components, services, tests, and documentation for one feature together when the project structure allows it.
- Give each feature a clear responsibility and avoid mixing unrelated behavior into the same module.
- Prefer adding a self-contained feature module over placing new behavior in a generic shared area.

## Preserve existing work

- Treat existing code as owned work. Do not modify, reformat, rename, move, or delete it unless the task explicitly requires that change.
- Implement new behavior through new files, modules, components, or extension points whenever possible.
- If an existing file must change to connect a new feature, keep the change minimal and limited to the integration boundary.
- Do not make opportunistic refactors or style-only edits in code you did not create.
- Clearly report any unavoidable changes to existing code and why they were necessary.

## Push reporting

- Whenever pushing to a remote repository, report exactly what was added, changed, and deleted in that push.
- Group the report by feature or purpose and name the affected files.
- State explicitly when there were no deletions.

## Project context

2026 관광데이터 활용 공모전(한국관광공사 주최) 지정과제 8번 출품작.

해결하려는 문제: 지자체·여행사의 홍보 담당자가 관광 홍보물을 만들 때
채널(인스타그램, 블로그, 숏폼 등)마다 따로 제작·배포해야 해서 번거롭고
마케팅 캠페인 실행이 지연되는 문제.

서비스 정의: 홍보물 1건을 등록하면 매체별 규격에 맞는 홍보물이 자동 생성되어
여러 채널로 배포되고, 성과를 한 화면에서 확인하는 관광 마케팅 실무 도구.
핵심은 "1건 입력 → N개 매체 산출"이다.

주 사용자: 지자체 관광 담당 공무원, 관광재단·여행사 마케팅 담당자
부 사용자: 배포된 홍보물을 소비하는 일반 관광객

## Product scope

구현 서비스 4종:
1. 관광 데이터 에셋 라이브러리 — 한국관광공사 OpenAPI 연동 (gallery로 구현됨)
2. AI 홍보물 생성 및 배포 — 주 서비스 (content-studio로 부분 구현됨)
3. 마케팅 성과 추적 대시보드 (시연용 지표로 구현됨)
4. 관광 홍보물 통합 피드 (post-feed로 부분 구현됨)

다국어 변환은 최후순위이며 여력이 있을 때만 진행한다.
미구현 기능도 진입 버튼은 만들어두고 "준비 중"으로 표시한다.

상용 런칭 시 제거할 것:

- 로그인 화면의 체험 계정 카드. 홍보물 만들기가 제작 계정 전용이라
  심사위원이 가입을 거쳐야 핵심 기능을 볼 수 있어, 바로 눌러 볼 계정을
  폼 아래에 안내한다. 아이디와 비밀번호가 화면에 그대로 노출되므로
  서비스가 실제로 열리면 남겨 두면 안 된다.
  auth.ts의 DEMO_ACCOUNTS 상수와 로그인 폼 안의 demoAccounts() 호출,
  styles.css의 .demo-account* 규칙을 지우면 된다.
  (이 문서는 사실만 적지만, 이것은 지우지 않으면 사고가 나는 항목이라
   조건부 지시로 남긴다.)

## Platform strategy

- 웹이 본체다. 데스크톱 브라우저 사용을 우선으로 설계한다.
- 앱은 mobile/ 워크스페이스의 Expo WebView 셸이 웹 화면을 그대로 띄우는 구조다.
  웹을 고치면 앱에도 반영되므로 앱 전용 화면을 따로 만들지 않는다.
- 웹과 앱의 차이는 레이아웃으로만 표현한다:
  · 넓은 화면: 가운데 정렬, 한 화면에 정보를 많이 배치해도 된다
  · 좁은 화면: 한눈에 보이도록 압축하고 나머지는 버튼으로 진입시킨다
- 창 크기를 줄여도 레이아웃이 무너지지 않도록 최소 폭을 확보한다.

## Architecture rules (이 프로젝트 고유 — 반드시 준수)

프레임워크 없음. 순수 TypeScript + DOM API + Vite.
React/Vue 문법(JSX, useState, onClick prop 등)을 쓰지 않는다.

- UI는 템플릿 문자열을 반환하는 순수 함수로 만들고 innerHTML로 주입한다.
- 상태는 mount 함수 클로저 안의 지역 변수로 관리한다.
- innerHTML로 전체를 재렌더하는 화면은 root에 리스너 하나만 걸고
  classList / dataset으로 분기하는 이벤트 위임을 쓴다.
- innerHTML에 들어가는 모든 동적 값은 반드시 escapeHtml을 통과시킨다.
  외부 URL은 safeMediaUrl 같은 검증 함수를 거친다.
- feature 간 직접 import를 하지 않는다. 필요한 타입은 각 feature의
  types.ts에 다시 선언하고, 연동은 promhub:* CustomEvent로 한다.
- 새 feature는 3파일 규칙을 따른다:
  <feature>.ts        mount<Feature>(root: HTMLElement): void 하나만 export
  <feature>-api.ts    fetch만 담당, DOM 접근 금지
  types.ts            해당 feature 전용 타입
- 새 feature는 main.ts에 컨테이너 div와 mount 호출을 추가해 연결한다.
- 로딩 / 성공 / 빈 상태 / 에러 네 가지 상태를 모두 렌더한다.
- 접근성 속성을 빠뜨리지 않는다 (role="status", aria-live, role="alert").
- 카드 전체를 누르게 만들 때는 <figure>에 role="button"과 tabindex를 씌우지 않고
  안에 실제 <button>을 넣어 카드를 덮는다. 삽화 묶음은 버튼이 아니고,
  나중에 카드 안에 버튼이 하나라도 들어가면 중첩이 된다.
  <figcaption>은 <figure>의 첫째나 막내여야 유효하므로 버튼 뒤(막내)에 두고,
  클릭이 버튼에 닿도록 캡션의 pointer-events를 끈다.
- <dialog>를 showModal()로 열면 top layer로 올라가 **컨테이너를 숨겨도 안 사라진다.**
  root.innerHTML 안에 두면 재렌더가 열린 dialog를 떼어내 유령이 남으므로 document.body에
  붙이는데, 그 대가가 "재렌더가 못 지운다"이다. 그래서 **화면 전환에서 스스로 닫아야 한다** —
  promhub:navigate를 듣는 화면은 대개 "나에게 올 때"만 반응하므로 떠나는 쪽 처리가 따로 필요하다.
  브라우저에서는 backdrop이 막아 거의 못 닿지만 **앱의 네이티브 헤더는 웹뷰 위에 있어 닿는다.**
  결정문 59절·함정 (26).
- ⚠️ **<dialog> 자신에게 display를 주지 말 것.** 브라우저 기본 dialog:not([open]) { display: none }을
  덮어 **닫아도 상자가 화면에 남는다** — open은 false이고 aria도 0인데 보인다.
  꼭 줘야 하면 .X:not([open]) { display: none }을 함께 둔다. 안쪽 감싸개(__body·__card)에 주는 것이
  저장소 관례다. scripts/verify/verify-dialog.ts가 검사한다. 결정문 61절·함정 (30).
- ⚠️ **"open이 false"는 "닫혔다"가 아니다.** 다이얼로그를 닫고 잴 때는 여섯을 다 읽는다 —
  open false · computed display none · checkVisibility false · elementFromPoint가 그것이 아님 ·
  스크린샷에 없음 · aria-expanded 0개. 함정 (30).
- ⚠️ **"닫힘"과 "안 닿음"은 잣대가 다르다. 재기 전에 어느 쪽인지 정하라.**
  화면 밖으로 밀어 숨기는 것(≤800 레일: transform: translateX(-100%))은 **닫히지 않는다** —
  display는 flex로 남고 사각형도 남는 것이 정상이다. 그 셋을 위 여섯 기준으로 재면 영원히
  불합격이고, 탭·낭독기만 보면 고치기 전에도 합격처럼 보인다. **막을 것은 상호작용뿐이므로
  inert를 쓴다.** display: none은 allow-discrete가 전환이 끝난 뒤에야 넘어가 **닫는 280ms 동안
  포커스가 들어간다.** ⚠️ **innerHTML을 갈아 끼우면 inert가 날아가고, 폭이 넓어질 때 떼지 않으면
  보이는 레일이 통째로 죽는다** — 둘 다 다시 붙이는 자리가 있어야 한다.
  결정문 63절 (1)·함정 (30).

현재 feature 폴더:

  src/features/     auth · content-studio · post-feed · gallery · home · leaderboard · mobile-app · settings
  server/features/  auth · content-studio · tourism-data · leaderboard · posts · deployment · static-web

  auth는 3파일 규칙에 auth-state.ts가 하나 더 붙는다. 로그인 상태를 모듈 변수로 들고
  promhub:auth-changed로 알리는 자리이며, 셸과 auth 화면이 같은 값을 본다.

  src/features/api-client/json-response.ts는 fetch 응답 파싱만 담당하는 공용 모듈로
  content-studio와 post-feed가 함께 import한다.
  escapeHtml과 safeMediaUrl은 여전히 feature마다 다시 선언한다.

  src/features/model-catalog/는 고른 AI 모델의 **저장과 무효화**를 담는 공용 모듈이다.
  content-studio와 deck이 함께 import한다. json-response.ts와 층위가 다르다 —
  그쪽은 전송(HTTP 응답 파싱)이고 이쪽은 도메인(모델이 언제 못 쓰게 되는지)이다.
  그래서 api-client/ 아래에 두지 않는다.

  ⚠️ 두 벌이 되면 안 되는 것만 담는다 — 저장 키 · 결정문 52절 (4)의 무효화 네 규칙
  (목록에 없으면 폐기 · 키를 지우면 scope:"key" 폐기 · scope 불일치는 미적용 ·
  깨진 JSON은 없는 것으로). 한쪽만 고치면 갈리고 갈린 상태가 겉으로 안 드러난다.

  ⚠️ 담지 않는 것: 목록 가져오기(전송) · 시트 위치 계산 · 마크업.
  <select>를 아는 코드는 화면 쪽에 남긴다 — 25절 「계산은 공유, 표현은 분리」.

- ⚠️⚠️ **"같아야 하는 두 벌"은 주석으로 못 막는다. 가져다 쓰거나 검사로 세워라.**
  deck의 서랍 지역 칩이 gallery의 목록을 일곱 개 베껴 적고 주석에 "사진첩과 같은
  목록이다"라고 정확히 적어 두었는데, 사진첩이 열일곱 곳으로 늘고 광주가 전남과
  합쳐졌을 때 서랍만 옛 목록으로 남아 조용히 갈라졌다(팀원 063645a가 GALLERY_REGIONS를
  import하게 고쳐 닫혔다). 같은 줄기: safeMediaUrl 5벌 · MAX_SELECTED ↔
  MAX_STUDIO_PHOTOS. ⚠️ **한쪽만 고치면 갈리고 갈린 상태가 겉으로 안 드러난다.**
  escapeHtml 10벌은 이 줄기가 아니다 — 순수 함수라 갈라져도 위험이 없다.
  결정문 40절 (1)·65절.

  개발 서버는 /api 요청을 PROMHUB_API_TARGET(기본 http://localhost:3000)으로 넘긴다.
  PROMHUB_TOURISM_API_TARGET을 주면 /api/tourism-data만 다른 서버로 보낸다.
  개인 API 키가 실리는 /api/content-studio는 언제나 PROMHUB_API_TARGET으로만 간다.

## Server domain rules (server/features/<domain>/)

프론트의 3파일 규칙과 짝이 되는 서버 쪽 규칙이다. tourism-data를 예시로 든다.

```
server/features/tourism-data/
  tourism-data-routes.ts     진입. HTTP를 아는 유일한 파일
  tourism-data-provider.ts   바깥 API와 대화. 도메인 밖으로 나가는 fetch는 여기만
  tourism-place-match.ts     순수 함수 — 사진 제목·촬영지로 관광지를 고른다
  tourism-photo-status.ts    순수 함수 + fetch 주입 — 사진 URL이 살아 있는지
  types.ts                   이 도메인 전용 타입
```

도메인마다 형태가 조금씩 다르다. 바깥과 대화하는 파일이 API면 `*-provider.ts`,
디스크면 `*-store.ts`다(posts-store · users-store · social-store · generated-media-store).

### 라우트 계약

```ts
export async function handle<Domain>Route(
  request: IncomingMessage,
  response: ServerResponse,
  requestUrl: URL,
  dependencies: RouteDependencies,
): Promise<boolean>
```

- **경로를 선점하고 아니면 `false`를 돌려 다음 도메인에 넘긴다.**
  `if (!requestUrl.pathname.startsWith("/api/…")) return false`
- `post-server.ts`가 `handledBy<Domain>`으로 순서대로 물어본다. 처리했으면 `true`다.
- **`sendJson` 같은 도구는 `dependencies`로 주입받는다.** 라우트가 직접 만들지 않는다.
- 도메인 오류는 **전용 Error 클래스**로 던지고 라우트가 상태코드로 바꾼다
  (`TourismDataError(message, statusCode)` — 키 없음 503 · 바깥 API 실패 502).
  그 클래스가 아닌 오류는 다시 던져 서버 공통 처리로 보낸다.
- **입력에는 전부 상한을 둔다.** `positiveInteger(value, fallback, maximum)` ·
  `optionalText(value, maximumLength)`처럼 파싱 함수를 파일 안에 둔다.

### 순수 함수를 따로 뗀다

네트워크와 HTTP를 모르는 판정 로직은 별도 파일로 뺀다.
`tourism-place-match.ts`(매칭 점수)와 `tourism-photo-status.ts`(URL 허용 목록과 상태 판정)가 그렇다.
**검증 스크립트가 그 파일을 직접 import할 수 있게 되는 것이 이 분리의 값어치다.**

fetch가 꼭 필요한 순수 함수는 **주입으로 받는다** — `checkTourismPhotoStatus(url, request = fetch)`.
그래야 스크립트가 가짜 응답으로 분기를 전부 밟을 수 있다.

⚠️ **바깥 주소를 받을 때는 호스트를 못 박는다.** `isTourismPhotoUrl`이 `https`와
`tong.visitkorea.or.kr`만 통과시키고, 요청에 `redirect: "error"`와 타임아웃을 건다.
서버가 임의의 주소를 대신 찔러 주는 창구가 되면 안 된다.

### 새 도메인을 추가할 때

1. `server/features/<domain>/` 을 만들고 위 파일 구성을 따른다.
2. `post-server.ts`에 `handle<Domain>Route`를 import하고 `handledBy<Domain>` 분기를 넣는다.
3. 프론트에서 부를 함수는 `src/features/<feature>/<feature>-api.ts`에 둔다(DOM 접근 금지).
4. 서버 `types.ts`와 프론트 `types.ts`는 **각자 선언한다.** 서로 import하지 않는다.

## Verification script rules (scripts/verify/)

브라우저 없이 도는 개발용 검사다. 무엇을 검사하는지와 실패했을 때의 판단은
`scripts/verify/README.md`에 있다. 여기에는 **언제 만들고 어떤 형태로 쓰는지**만 적는다.

**언제 만드나** — 브라우저 없이 확인할 수 있는 순수 함수나 CSS 규칙이 생겼을 때.
`tourism-place-match`·`tourism-photo-status`가 그래서 생겼다.
반대로 렌더 결과를 눈으로 봐야 하는 것은 스크립트로 만들지 않는다.

**두 가지 형태가 있다.**

- **직접 import 형** (`verify-tourism-place.ts` · `verify-tourism-photo-status.ts`) —
  서버 순수 모듈을 그대로 import하고 `node:assert/strict`로 단언한다. 가장 짧다(19줄·36줄).
  fetch가 필요하면 주입으로 가짜 응답을 넣는다.
- **소스 추출 형** (`verify-modal.ts` · `verify-gallery.ts` · `verify-a11y.ts` · `labels.ts`) —
  `src/`에서 필요한 함수만 중괄호 짝을 세어 떼어내 OS 임시 폴더에 `.mts`로 쓴 뒤 import한다.
  화면 코드는 mount 함수 안에 묶여 있어 그대로 import할 수 없기 때문이다.
- **훑기 형** (`verify-dialog.ts`) — 검사 대상 목록을 손으로 적지 않고 `src/`를 훑어 뽑은 뒤
  `styles.css` 규칙과 맞춘다. 새 대상이 생겨도 자동으로 걸린다.
  ⚠️ **뽑힌 것이 0개면 실패시킨다.** 관용구가 바뀌면 말없이 빈 검사가 되기 때문이다(함정 (29)).

**끝은 `console.log("… 통과")` 한 줄이다.** 실패는 assert가 던지게 두어 종료 코드 1이 남는다.

**실행**

```
pnpm verify                                아홉 개를 순서대로. 하나라도 실패하면 거기서 멈춘다
node scripts/verify/verify-tourism-place.ts  하나만 돌릴 때
```

⚠️ **파일만 만들면 안 돈다.** `package.json`의 `verify` 스크립트에 `&&`로 이어 붙여야 한다.

⚠️ **실패가 곧 코드 결함은 아니다.** 기능을 일부러 바꾼 뒤라면 스크립트가 낡은 것이다.
"기능이 바뀌었나"를 먼저 확인하고, 바뀐 게 맞으면 스크립트의 기대값을 갱신한다.

## 브라우저로 잴 때 (Playwright)

⚠️ **결정문 11절 함정 34가지를 먼저 읽는다.** 아래 셋은 재는 사람이 특히 자주 밟는다.

- ⚠️⚠️ **입력이 없으면 브라우저가 프레임을 안 돌린다.** setViewportSize만 하고 계산값을 읽으면
  **폭은 바뀌었는데 옛 값**이 나오고 **전환 이벤트도 안 난다.** 마우스를 움직여 풀되
  **한 번으로는 모자랄 수 있다**(1회 실패 · 3회 성공). ⚠️ **transitionrun/end를 함께 잡아라** —
  안 나면 "느린 것"이 아니라 "안 도는 것"이고, 값만 보고는 그 둘을 못 가른다.
  결정문 63절 (6)·함정 (32).
- ⚠️ **el.focus()로는 :focus-visible이 안 걸린다. Tab으로 재라.** 스크립트 포커스는 규칙을 안 걸고
  outlineColor는 그 요소의 currentColor로 읽혀 **링이 있는 것처럼 보인다.** 관례 링은
  2px solid var(--accent)이고 브라우저 기본은 1px 검정이라 구분된다. 함정 (33).
- ⚠️⚠️ **전환을 끄면 "전환 중"이라는 상태가 지워진다.** 끝값(크기·위치·열 수·대비)은 끄고 재고,
  **"닫힘"·"안 닿음"은 켜고 전환 시간보다 길게 기다려 잰다** — 끄면 allow-discrete가 즉시
  뒤집혀 사람이 겪는 280ms 창을 못 본다. ⚠️ **판정이 갈리면 둘 다 재라. 다르면 그 차이가 곧
  발견이다.** 함정 (34).
- ⚠️⚠️ **getBoundingClientRect()는 "지금 어디 그려져 있나"이지 "닿을 수 있나"가 아니다.**
  창 밖이라고 판정하기 전에 **그 요소를 감싼 스크롤 상자를 먼저 찾아라.** 65절에서 서랍의
  마지막 썸네일이 bottom 971(창 900 밖)로 읽혀 "잘려서 못 닿는다"로 적을 뻔했는데,
  스크롤하는 것은 서랍이 아니라 안쪽 .deck-drawer__grid였고(718/543) 굴리니 들어왔다.
  ⚠️ **바깥 상자의 scrollHeight === clientHeight는 "스크롤 안 됨"의 근거가 못 된다** —
  주체가 안쪽에 있을 수 있다. 결정문 65절 (2).

⚠️ **잰 값이 설계 문서와 어긋나면 먼저 의심할 것은 설계가 아니라 측정이다.**
63절에서 이것 때문에 하루 만에 "결함"에서 "결함 아님"으로 뒤집힌 판정이 있었다.
64절에서는 CSS 규칙을 네 갈래 중 한 갈래만 넣고 재서 **21건이 어긋난 것처럼** 나왔다 —
코드가 아니라 기대식이 틀린 것이었다.

- ⚠️⚠️ **지표를 바꿨으면 범위·건수·목록을 전부 다시 뽑아라.** 남이(또는 어제의 내가) 잰
  결론을 옮겨 적을 때 그 지표가 무엇을 셌는지 확인하지 않으면 **숫자만이 아니라 범위까지
  따라온다.** 62절이 "좁아짐 4건"으로 적은 것을 63절이 "두 줄"로 옮기며 폭 범위(400~440)까지
  물려받았고, 새 지표로 다시 훑으니 실제는 400~580·820~860 이었다. 함정 (35).
  **인용할 때 지표의 이름을 함께 적어라** — "4건"이 아니라 "높이÷행간 ≥ 2 로 센 것 4건".

## 문서를 커밋하기 전에 (절차)

⚠️ **문서에 적은 `파일:줄` 은 코드를 고칠 때마다 늙는다.** 우리 커밋이 위쪽에 줄을 더해도
밀리고 팀원 병합이 더해도 밀린다. 2026-09-04 에 `styles.css` 인용이 하루에 세 번 밀렸고,
전수로 대조하니 **122건 중 67건**이 어긋나 있었다(가장 오래된 것은 658줄 차이). 결정문 64절 ⓐ.

⚠️ **"줄 번호를 적지 말자"가 답이 아니다** — 없으면 근거를 못 찾는다. 대신 대조한다:

```
node scripts/check-doc-citations.mjs          어긋난 것만
node scripts/check-doc-citations.mjs --all    맞은 것까지
```

- **"확실한 잘못"(종료 코드 1)** — 파일이 없다 · 파일 끝을 넘는다 · 범위의 끝이 시작보다
  작다 · 이름이 여럿이라 못 고른다. 기계가 틀렸을 수 없으니 반드시 고친다.
- **"볼 것"(종료 코드 0)** — 앵커가 근처에 없다. **후보일 뿐이다.** 64절 대조에서 이 신호
  13건이 전부 멀쩡한 인용이었다. 사람이 눈으로 확인한다.
- ⚠️ **고친 뒤 한 번 더 돌려라.** 고치는 행위가 줄을 밀어 새 어긋남을 만든다.
- ⚠️ **과거를 가리키는 인용은 대조 대상이 아니다** — "옮기기 전 자리"를 적은 표 같은 것.
  그 줄이나 바로 위에 "갱신하지 말 것"을 적으면 대조기가 건너뛴다.
- ⚠️ **대조기가 못 잡는 것 둘** — ① 파일 이름 없이 `(:322)` 처럼 번호만 적은 인용,
  ② **순수한 줄 밀림**(밀려도 파일 안에 있어 범위 검사에 안 걸리고, 앵커가 우연히 근처에
  남아 있으면 「볼 것」으로도 안 뜬다). 64절 (6) 에서 밀린 24건 중 신호가 뜬 것은 8건뿐이었다.
  ⚠️ **병합 뒤에는 git blame 으로 그 인용을 쓴 커밋의 줄 내용을 꺼내 지금 자리를 찾는
  역사 대조를 함께 돌린다**(결정문 64절 ⓐ). 대조기는 「고친 뒤 새로 생긴 잘못」에 강하다.

같은 파일 안을 가리키는 CSS 주석처럼 **이름으로 가리키는 편이 나은 자리**가 있다
(`.deck-summary` 의 기본 규칙 뒤). 이름이 있고 같은 파일이면 이름을 쓴다.
⚠️ **억지로 바꾸지는 마라** — 이름 없는 자리에 억지로 이름을 붙이면 근거가 더 흐려진다.

## Styling rules

- 스타일은 src/styles.css 단일 전역 파일에만 작성한다.
  Tailwind, CSS Modules, CSS-in-JS를 도입하지 않는다.
- 색상은 :root에 정의된 CSS 변수만 사용한다. 하드코딩한 hex를 넣지 않는다.

  기본:
  --ink #25204a (본문), --paper #ffffff (지면/표면), --line #ede9f6 (경계선),
  --muted #6e6a8f (보조 텍스트), --accent #7a3ff2 (포인트),
  --accent-strong #6430d6 (포인트 진한 단계)

  보조 톤:
  --dim #585279 (약한 보조 텍스트), --faint #767191 (흐린 텍스트),
  --faint-mark #b9b5cb (가장 흐린 라벨), --surface #ffffff (카드 표면),
  --line-strong #e2dbf0, --line-dash #e2dbf0 (점선),
  --accent-soft #c6b0fb (호버 테두리), --accent-tint #f1e9ff (연한 포인트 면)

  경고·오류:
  --danger #b3261e (오류 글자), --danger-tint #fdecea (오류 배경)

  기능 카드 파스텔 톤은 --tone-<색>-* 계열로 묶여 있다
  (violet / pink / mint / amber, 각각 bg·icon·mark·ink·sub).

  사진 목업 위에 얹는 흰 계열은 --on-mock-* 계열이다
  (--on-mock, --on-mock-soft, --on-mock-note, --on-mock-line, --on-mock-dim).

  그 외 :root에는 반투명 값(--veil, --line-faint, --line-card, --chip-veil,
  --badge-veil, --button-veil, --surface-soft, --accent-halo, --accent-shadow,
  --card-shadow, --card-shadow-soft, --dialog-scrim, --toolbar-veil),
  상단 워시(--wash, --wash-mask), 목업 아트워크(--mock-* 계열),
  --mono(JetBrains Mono 스택), 레이아웃 값(--gutter, --shell-max, --rail)이 있다.

- 색상 변수는 의미 기준 이름을 쓴다. 포인트 컬러는 --accent,
  그보다 진한 단계는 --accent-strong이다.
  (과거 --lime / --coral / --green / --point-* 이름은 전부 폐기되었다.)
- 좌우 여백은 --gutter 변수를 쓴다. :root에 56px로 정의되어 있고
  미디어 쿼리에서 800px 이하 28px, 520px 이하 20px로 재정의된다.
  개별 컴포넌트에 여백을 직접 박지 말고 이 변수를 참조한다.
- 클래스 명명은 BEM을 따른다 (block, block__element, block--modifier).
- 상태 표현은 클래스 대신 data-* 속성 선택자를 쓴다
  (예: [data-kind="error"], [data-ready="true"]).
- hidden 속성을 쓰는 요소는 CSS에 [hidden] { display: none }을 반드시 명시한다.
- 포커스 링은 outline: 2px solid var(--accent) · outline-offset: 2px가 저장소 관례다
  (32곳). ⚠️ **overflow: hidden 감싸개의 가장자리에 붙은 단추는 링이 잘리므로 그 자리만
  outline-offset: -2px로 안쪽에 그린다.** 브라우저 기본 링(1px)도 똑같이 잘리고 있었을 뿐이라
  **관례를 얹어 링이 잘리면 그것은 새로 생긴 결함이 아니라 드러난 결함이다** — 되돌리지 말고
  그 자리만 안쪽으로 옮긴다. 결정문 63절 (2).
- 커서는 button과 select 둘 다 pointer, disabled는 not-allowed다(styles.css 상단).
  ⚠️ **누를 수 있다는 성질은 화면마다 다르지 않으므로 전역에 둔다** — 한 화면에만 주면
  같은 요소가 화면마다 다르게 굴어 다음 사람이 "왜 여기만"을 다시 판단해야 한다.
  ⚠️ **팀원 영역까지 걸리므로 커서 외에는 건드리지 않는다**(opacity 포함). 결정문 63절 (3).
- 새 스타일 블록은 파일 끝 미디어 쿼리 블록 "앞"에 추가한다.
  뒤에 넣으면 반응형 규칙이 덮어써진다.
- 반응형은 기존 방식(데스크톱 우선 max-width)을 유지한다.
  ⚠️⚠️ **경계는 화면마다 다르다. 하나로 통일하지 마라 — 한 번 시도했다가 되돌렸다(67절).**

  | 성격 | 값 | 어디 |
  |---|---|---|
  | 화면 크기 경계 | **800 / 801 · 520** | deck·성과·피드·사진첩 등 레일을 쓰는 화면 |
  | 화면 크기 경계 | **700 · 1024** | 홈(랜딩 + 로그인 후). 시안이 정한 값 |
  | 서랍 상한 | **1279 / 1280** | 서랍이 흐름 안 칸이 될 만한 폭. 화면 크기가 아니라 **레이아웃 구조**다 |
  | 본문 안쪽 | `@container` **706·562·531·451·369·362·295** | 뷰포트가 아니라 `.deck__body` 안쪽을 잰다 |

  ⚠️ **deck 과 홈이 다른 이유** — deck은 레일 273이 고정인 작업 화면이라 700에서 본문이
  **332**밖에 안 남고 차트 제목이 **4줄**이 된다(62절이 고친 증상이 되살아난다).
  홈은 레일이 없는 랜딩이라 그 제약이 없다. **성격이 다른 화면에 같은 경계를 강요하지 마라.**

  ⚠️ **미디어 쿼리를 하나 넣을 때마다 그 바로 옆 1px을 함께 재라.** 800과 801은
  한 줄 차이가 아니라 다른 화면이다 — deck에서 800 → 801에 본문 안쪽이 745 → 433으로
  **줄어드는데**(레일이 자리를 차지하기 시작하는데 열 수는 오히려 늘어서다) 그 구간에
  규칙이 없어 제목이 한 글자씩 세로로 쪼개졌다. 결정문 62절·함정 (31).
  ⚠️ **경계를 옮길 때는 임계표를 전부 보라 — 하나만 보면 나머지가 남는다.** 함정 (36).
- ⚠️ **뷰포트 폭으로 정할 수 없는 자리가 있다.** 어떤 블록이 실제로 쓸 수 있는 폭이
  뷰포트 말고 다른 것(옆에 붙는 레일·서랍 등)에도 달렸으면 뷰포트 규칙으로 쓰지 마라 —
  상태마다 규칙을 두 벌 써야 하고 한 벌이 조용히 빠진다. 감싸개에
  `container-type: inline-size`를 주고 `@container`로 잰다(styles.css의 `.deck__body`).
  ⚠️ **`@container`는 특정도를 바꾸지 않는다 — 순서로만 이긴다.** 기본 규칙 뒤,
  아래 미디어 쿼리 앞에 두어야 기본값은 덮고 800·520이 정한 값은 그대로 이긴다.
  옮기면 조용히 뒤집히므로 주석에 그 사실을 적는다. 결정문 62절 (6).
- 사진 그리드는 정렬된 행(justified rows)으로 배치한다. column-count를 쓰지 않는다.
  세로로 흐르는 순서가 되어 "최신순 더 보기"와 맞지 않는다.
  행 높이는 JS가 계산해 --row-height 커스텀 속성으로 넘긴다.
  인라인 height를 쓰면 520px 이하 1열 배치로 갈아탈 때 덮어쓸 수 없다.
- 사진 위 텍스트는 호버가 아니라 항상 표시한다.
  터치 기기와 앱 WebView에는 호버가 없어 정보가 영영 보이지 않는다.
- 관광공사 사진은 우하단에 워터마크가 박혀 있다. 그 자리에 글자를 얹지 않는다.
  사진첩 그리드는 관광지명 한 줄만 두고 폭을 max(140px, 62%)로 묶어 둔다.
  지역·촬영자는 그리드에서 빼고 상세 모달에서 보여준다.
- 사진 위에 스크림(그라디언트)을 깔 때 글자에 z-index를 준다.
  ::after는 트리 순서상 캡션보다 뒤라 z-index가 없으면 글자까지 덮는다.
- <html>에 붙는 .mobile-layout 클래스를 모바일 전용 레이아웃 훅으로 활용한다.

## Design direction

디자인 완성도는 이 프로젝트의 핵심 산출물이다. 화면을 만들 때
"뼈대만 먼저"가 아니라 배치·색·타이포·여백·인터랙션을 처음부터 함께 구현한다.

절제된 프로덕트 톤을 지향한다. 과한 장식보다 여백, 타이포그래피,
미세한 인터랙션으로 완성도를 낸다.
- 큰 타이포그래피와 넉넉한 여백
- 호버 및 터치 시 미세한 상태 변화
- 서비스 자체의 완성도와 시각적 매력을 최우선으로 한다.
  사용자층을 이유로 디자인 표현을 미리 제한하지 않는다.
- 정돈된 그리드, 명확한 위계, 일관된 여백으로 완성도를 만든다.
- 시각적 매력과 사용성이 충돌할 때만 사용성을 우선한다.

## Current phase

완료된 것:

- 홈 화면과 화면 전환 구조를 만들었다. 화면은 "home" | "studio" | "feed" | "gallery"
  | "dashboard" | "shortform" | "photos" | "settings" | "login" 아홉 가지이고,
  main.ts가 각 화면 컨테이너의 hidden 속성을 토글한다.
  기존 mountContentStudio / mountPostFeed는 그대로 두고 컨테이너만 제어한다.
  shortform·photos·settings는 앱 하단 탭바에서만 들어가는 화면이다.
- 전역 네비게이션(.app-nav)을 추가했다. 화면 컨테이너 바깥(#app 직속)에 있어
  모든 화면에서 유지되며, showScreen()이 .app-nav__link--active와
  aria-current="page"를 현재 화면에 맞춰 갱신한다.
  기존의 화면별 "← 홈" 헤더는 이 네비게이션으로 대체되어 제거했다.
- promhub:notice 이벤트를 추가했다. 준비 중 기능을 눌렀을 때 쓰는 안내이며,
  셸(main.ts)이 네비게이션 아래 .app-notice를 소유하고 표시한다.
  feature는 직접 DOM에 접근하지 않고 { message }를 담아 이벤트만 발신한다.
  화면 전환 시 자동으로 사라진다.
- 관광 데이터 사진첩(gallery)을 추가했다. 한국관광공사 관광사진 API와
  오디오 가이드(Odii) API를 server/features/tourism-data가 중계한다.
  사진은 정렬된 행으로 깔리고, 카드를 누르면 <dialog> 상세 모달이 열려
  규격별(원본 / 1:1 / 9:16 / 16:7) 크롭 가이드와 손실률을 보여준다.
- 사진첩에서 고른 사진을 스튜디오로 넘기는 흐름을 붙였다.
  홍보물에는 그 사진이 카드뉴스 이미지로 쓰이고, 출처는
  media.imageSource(kind: "tourism-api" | "ai-generated")로 저장된다.
  검수·배포·피드 카드·피드 상세 네 곳이 같은 문구로 출처를 표시한다.
  문구는 content-studio.ts의 imageSourceLabel 한 곳에서 만들고
  검수는 .cardnews-source, 배포는 .publish-summary__source가 받는다.
- PWA 셸(mobile-app)을 추가했다. 서비스워커 등록과 오프라인 표시를 맡는다.
  오프라인은 <html data-offline="true">로 표시해 화면을 옮겨도 유지된다.
- 문구 생성 제공자가 3종이 되었다. CopyProvider는 "gemini" | "openai" | "anthropic"이고,
  server/features/content-studio/providers/ 아래 제공자별 파일이 하나씩 있다.
  세 제공자가 같은 모양의 결과를 돌려주도록 copy-schema.ts가 응답 스키마를 공유한다.
  서버 환경변수 키(GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY)가 있으면
  그 제공자를 바로 쓸 수 있다.
- 카드뉴스 이미지 생성도 여러 제공자를 받는다.
  CardNewsProvider는 "pollinations" | "openai" | "gemini"이고
  gemini-card-news.ts / openai-card-news.ts / pollinations-card-news.ts가 각각 맡는다.
  한 번에 만드는 이미지 수는 스튜디오에서 1~10장 중 고른다.
- 사용자가 자기 API 키를 브라우저에서 넣어 쓸 수 있다.
  키는 요청 body에 실려 매 요청마다 서버로 전달되며 서버에 보관하지 않는다.
  lookupModels가 그 키로 쓸 수 있는 모델 목록을 조회해 슬롯별로 고르게 한다
  (server/features/content-studio/providers/model-lookup.ts).
  이전의 Google OAuth 기반 model-access는 이 방식으로 대체되어 삭제되었다.
- 성과 리더보드(dashboard)를 추가했다. Instagram / YouTube / Facebook / X는 각자 고유
  색으로 표시되고, 실제 OAuth로 연결된 계정의 최근 7/14/30일 조회수·좋아요·구독자와
  일자별 추이를 공급자 API에서 가져온다. 토큰은 data/social-connections.json에
  AES-256-GCM으로 암호화해 사용자별로 저장하고, 구독자·팔로워 값은 날짜별 스냅샷도 남긴다.
  연결 해제는 공급자 토큰 철회를 시도한 뒤 로컬 토큰을 삭제한다. 배포한 글은 게시물별
  채널·조회수·좋아요 표로 모아 보여준다. 제목이나 썸네일을 누르면 인증된 상세 API로 다시
  조회하고, <dialog>의 별도 본문 영역에서 글·이미지·영상·배포 채널·성과를 확인할 수 있다.
  직접 게시 응답의 remoteId로 플랫폼별 게시물 누적 조회수·좋아요를 가져와 날짜별로 저장한다.
  Instagram·Facebook·X가 반환하는 게시물 누적값은 게시일에 그대로 합치지 않고, 저장된
  스냅샷의 전일 대비 증가분을 관측일에 재배치한다. 첫 수집값도 게시일이 아닌 수집일에 둔다.
  기간 내 게시물이 100건을 넘으면 Instagram·Facebook은 paging.next, X는 meta.next_token을
  끝까지 따라가 모든 페이지를 채널 성과에 합산한다.
  동기화는 서버 시작·성과 화면 조회·매일 00:10 UTC에 실행되며, 실측 전인 글만 예시 값임을
  표와 상세에 표시한다.
  리더보드는 홍보물 제작 계정만 진입할 수 있다. 비로그인 상태와 일반 계정에는 성과
  메뉴와 홈 카드가 보이지 않으며, 서버도 제작 계정의 세션 user.id와 creatorId가 일치하는
  홍보물만 집계해 다른 계정의 피드와 성과가 섞이지 않는다.

- 로그인/계정 시스템을 붙였다. 아이디·비밀번호로 가입하고 JWT(HS256)를
  HttpOnly 쿠키에 담는다. 계정은 server/features/auth가 data/users.json에 저장한다.
  홍보물 제작 계정(지자체 소속)과 일반 계정을 구분하고, 제작 계정만 홍보물을 만든다.
  막는 판정은 main.ts의 promhub:navigate 한 곳에 있어 어느 경로로 들어와도 걸린다.
  지자체는 server/features/auth/region-data.ts의 시·도 16개 · 시/군/구 229개가 전부이며
  읍·면 단위는 없다. 회원가입 화면은 이름을 쳐서 찾고, 못 찾으면 시·도부터 고른다.
- 로그인 상태 표시는 두 슬롯에 그린다. 웹 상단 .app-nav__auth는 계정 드롭다운,
  앱 "더 보기" 드로어 .app-menu__auth는 항목을 늘어놓은 형태다.
  .app-nav__actions 전체를 innerHTML로 덮지 않는데, mobile-app.ts가 같은 곳에
  오프라인 툴바를 append하기 때문이다. 로그아웃·탈퇴는 양쪽 모두
  [data-account-action]으로 셸이 한 벌만 처리한다.
- 앱 전용 하단 탭바(.app-tabbar)와 "더 보기" 드로어(.app-menu)를 붙였다.
  둘 다 html.native-shell에서만 보인다. 드로어를 여는 버튼은 RN 네이티브 헤더에 있고
  promhub:toggle-app-menu 이벤트로 열린다.
- 홍보물 만들기를 위저드로 개편했다. 입력 → 문구 → 카드뉴스 → 숏폼을
  data-action="wizard-*" 버튼으로 오간다.
- 배포 단계는 로컬 기록만 남기던 방식에서 실제 SNS 게시 방식으로 바뀌었다. Instagram
  피드·스토리는 공개 HTTPS JPEG를 미디어 컨테이너로 만든 뒤 게시하고, YouTube는 숏폼
  MP4를 쇼츠 영상으로 업로드하며, Facebook은 관리 페이지에 이미지/본문을, X는 본문을
  게시한다. OAuth에 각 플랫폼 쓰기 권한을 추가했고 기존 연결은 계정 관리에서 다시 연결해야
  한다. 채널별 게시 ID·URL·성공·실패·수동 업로드 결과는 게시물 deployment.results에 남긴다.
  YouTube 커뮤니티와 카카오톡 채널은 공개 생성 API가 없어 수동 업로드로 표시한다.
- 피드가 세 모드를 받는다. FeedMode는 "all" | "video" | "image"이고,
  앱 탭바의 글·숏폼·사진첩이 같은 피드를 걸러서 보여준다.
  all이 아닌 모드는 썸네일과 제목만 남긴 compact 카드로 그린다.
- 화면 검증 스크립트를 scripts/verify/에 두었다. pnpm verify로 아홉 개를 돌린다.
  브라우저 없이 소스에서 함수와 CSS 규칙을 꺼내 확인하며,
  실패하면 종료 코드 1을 남긴다. 자세한 내용은 scripts/verify/README.md 참조.

현재 쓰이는 이벤트 계약 — 코드에 있는 열세 가지가 전부다:

| 이벤트 | detail | 발신 | 수신 |
|---|---|---|---|
| `promhub:navigate` | `{ screen }` | 거의 모든 화면(27곳) | `main.ts` — 화면을 전환한다 |
| `promhub:notice` | `{ message }` | gallery · home · my-page · post-feed · leaderboard | `main.ts` — 안내를 띄운다 |
| `promhub:post-saved` | **없음** | content-studio(저장 후) · main.ts(가져오기 후) | post-feed · my-page — 목록을 갱신한다 |
| `promhub:post-published` | **없음** | content-studio(배포 기록 저장 후) | leaderboard — 게시물 성과를 다시 부른다 |
| `promhub:studio-photo-selected` | **`{ photos: [...] }`** | gallery(담기) · deck(서랍 넘기기) | content-studio — 주제·위치·출처와 홍보물 이미지에 반영한다 |
| `promhub:auth-changed` | `{ user }` | auth-state(로그인 상태가 바뀔 때) | 셸 · auth · deck · rail · gallery · home · my-page · post-feed |
| `promhub:bookmark-changed` | **없음** | post-feed(담기/풀기) | my-page — 저장한 글 목록을 갱신한다 |
| `promhub:model-changed` | `{ slot }` | content-studio(모델 선택을 저장할 때) | deck — AI 카드 부제를 다시 그린다 |
| `promhub:studio-model-slot` | `{ slot }` | deck(AI 카드 클릭) | content-studio — 해당 모델 픽커로 스크롤한다 |
| `promhub:model-options-request` | **없음** | deck(모델 시트를 열 때마다) | content-studio |
| `promhub:model-options` | `{ copy, cardNews, ready, keyed }` | content-studio(요청받을 때 · 목록 도착 · 실패 · 키 조회 성공) | deck — 시트에 목록을 그린다 |
| `promhub:model-key-submit` | `{ slot, apiKey }` | deck(모델 시트의 키 칸) | content-studio — 그 칸의 키로 모델을 조회한다 |
| `promhub:model-key-result` | `{ slot, ok, message }` | content-studio(조회가 끝난 뒤) | deck — 성공이면 시트를 다시 열고, 실패면 시트에 오류를 적는다 |
| `promhub:social-oauth-starting` | **없음** | leaderboard(SNS 인증 페이지로 이동하기 직전) | auth — 일반 페이지 이탈 로그아웃을 건너뛰고, 콜백 뒤 첫 화면에서 세션을 복원한다 |
| `promhub:toggle-app-menu` | 버튼 좌표 | 앱의 RN 헤더가 injectJavaScript로 | `main.ts` — "더 보기" 드로어를 그 자리에 연다 |

`slot`은 `"copy" | "cardNews"`다. 숏폼은 고를 모델이 하나뿐이라 슬롯이 없다.

⚠️ **대부분 단방향이지만 셋은 아니다.** `promhub:model-options-request` /
`promhub:model-options`와 `promhub:model-key-submit` / `promhub:model-key-result`가
각각 요청과 응답 한 쌍이고, `promhub:model-changed`는 content-studio와 deck
**양쪽이 쏜다**. 새 연동을 붙일 때 「전부 단방향」으로 짐작하지 말 것.

⚠️ 두 쌍의 성질이 다르다. `model-options`는 **동기다** — 요청을 쏘면 리스너가 그 자리에서
돌아 답이 이미 와 있다. `model-key-*`는 **비동기다** — 사이에 바깥 API 조회가 있어
답이 몇 초 뒤에 오고, 그동안 시트가 닫힐 수 있다.

⚠️⚠️ **이 이벤트들은 "값이 바뀌었다"이지 "사람이 바꿨다"가 아니다.** 알림·토스트·
되돌리기처럼 **사람의 행동에 반응하는 것을 이벤트에 물리지 말 것.** 확인된 자리 둘:
`promhub:model-changed`는 content-studio가 서버 목록을 그릴 때마다 **무조건** 저장해
앱을 켜기만 해도 나가고, `promhub:auth-changed`는 initAuthState()가 세션을 복원할 때
나간다. 둘 다 사람이 한 일이 아니다. **행동이 일어난 자리에서 직접 띄운다** —
발신자를 detail에 실으면 계약이 넓어져 받는 쪽 전부가 바뀐다.
결정문 58절 (6)·60절 (1)·함정 (28).

⚠️ `CustomEvent`는 **동기**다. `dispatchEvent`가 상대 리스너를 그 자리에서 부르고 돌아오므로,
요청/응답 쌍은 캐시 없이 매번 물어봐도 비용이 네트워크가 아니라 함수 호출이다.
다만 그러려면 **양쪽 리스너가 마운트 때 동기로 붙어 있어야 한다.**

⚠️ `promhub:studio-photo-selected`의 detail은 **배열이다**. 한 장이던 시절의
`{ title, region, imageUrl, provider }`도 받도록 수신부가 남겨 두었지만
(`Array.isArray(detail?.photos) ? detail.photos : [detail]`), 새로 보낼 때는 배열로 보낸다.

⚠️ 이름이 비슷해도 이벤트가 아닌 것이 있다.
`promhub:login-persistence`는 auth-state의 **localStorage 키**이고,
관광사진 상태 확인은 이벤트가 아니라 `GET /api/tourism-data/photo-status` **요청**이다.
새 연동을 붙이기 전에 `grep -rhoE '"promhub:[a-z-]+"' src/`로 실제 이름을 먼저 확인한다.

남은 것:

- SNS 개발자 앱의 운영 전환과 권한 심사가 남아 있다. 코드는 실제 OAuth와 성과 API를
  사용하지만, Instagram·Facebook 앱 검수, Google OAuth 동의 화면 검증, X API 요금제 승인은
  각 공급자 개발자 콘솔에서 별도로 완료해야 한다.
- URL 라우팅은 없다. 주소가 항상 "/"이므로 뒤로 가기나 링크 공유가 되지 않는다.
- 사진첩 상세 모달의 "이 사진으로 홍보물 만들기"는 스튜디오로 넘기기만 한다.
  좌우 키로 다음 사진 넘기기, 확대·다운로드·공유는 없다.
- 홈 목업 중 숏폼 자리는 아직 Unsplash 외부 이미지다.
  카드뉴스 자리는 src/assets/hero-cardnews.jpg로 교체되어 있다.
- 출처는 화면에만 표시된다. 내려받는 이미지 파일이나 서버에 저장된 원본에는
  출처가 들어가지 않는다. 캔버스로 그려 넣던 drawSourceAttribution은 삭제되었고,
  지금은 문구 생성 프롬프트가 AI 생성 이미지로 표현하지 말라고 지시할 뿐이다
  (server/features/content-studio/providers/copy-schema.ts).
- 피드의 문구 출처 배지는 post.generation.provider를 읽지만, 앱 드로어의 계정 표시는
  소속 지자체를 보여주지 않는다. 웹 상단 드롭다운에만 시·도와 시/군/구가 나온다.
- 이 섹션은 작업 진행에 따라 갱신한다.

## Design reference

design-reference/ 에 화면별 디자인 시안 HTML을 보관한다.
시안 기반 작업 시 첨부나 붙여넣기 대신 이 폴더의 파일 경로를 전달받아
디스크에서 직접 읽는다 (한글 인코딩 손실 방지).
파일명 규칙과 적용 이력은 design-reference/README.md 참조.
