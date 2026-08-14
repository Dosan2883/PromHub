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
1. 관광 데이터 에셋 라이브러리 — 한국관광공사 OpenAPI 연동 (미착수)
2. AI 홍보물 생성 및 배포 — 주 서비스 (content-studio로 부분 구현됨)
3. 마케팅 성과 추적 대시보드 (미착수)
4. 관광 홍보물 통합 피드 (post-feed로 부분 구현됨)

다국어 변환은 최후순위이며 여력이 있을 때만 진행한다.
미구현 기능도 진입 버튼은 만들어두고 "준비 중"으로 표시한다.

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
- 새 스타일 블록은 파일 끝 미디어 쿼리 블록 "앞"에 추가한다.
  뒤에 넣으면 반응형 규칙이 덮어써진다.
- 반응형은 기존 방식(데스크톱 우선 max-width)을 유지한다.
  브레이크포인트는 800px, 520px 두 개.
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

- 홈 화면과 화면 전환 구조를 만들었다. 화면은 "home" | "studio" | "feed"
  세 가지이고, main.ts가 각 화면 컨테이너의 hidden 속성을 토글한다.
  기존 mountContentStudio / mountPostFeed는 그대로 두고 컨테이너만 제어한다.
- 전역 네비게이션(.app-nav)을 추가했다. 화면 컨테이너 바깥(#app 직속)에 있어
  모든 화면에서 유지되며, showScreen()이 .app-nav__link--active와
  aria-current="page"를 현재 화면에 맞춰 갱신한다.
  기존의 화면별 "← 홈" 헤더는 이 네비게이션으로 대체되어 제거했다.
- promhub:notice 이벤트를 추가했다. 준비 중 기능을 눌렀을 때 쓰는 안내이며,
  셸(main.ts)이 네비게이션 아래 .app-notice를 소유하고 표시한다.
  feature는 직접 DOM에 접근하지 않고 { message }를 담아 이벤트만 발신한다.
  화면 전환 시 자동으로 사라진다.

현재 쓰이는 이벤트 계약:

- promhub:navigate — detail { screen }. main.ts가 수신해 화면을 전환한다.
- promhub:notice — detail { message }. main.ts가 수신해 안내를 띄운다.
- promhub:post-saved — content-studio가 저장 후 발신, post-feed가 갱신한다.
- promhub:studio-photo-selected — gallery가 사진 선택 후 detail
  { title, region, imageUrl, provider }를 발신, content-studio가 주제·위치·사진 출처와
  홍보물 이미지에 반영한다.

남은 것:

- 한국관광공사 OpenAPI 연동이 아직 없다. 공모전 필수 요건이므로 추가 예정이다.
- 성과 대시보드와 관광 데이터는 미구현이다. 홈 카드와 네비게이션에
  진입점만 두고 "준비 중"으로 표시하고 있다.
- URL 라우팅은 없다. 주소가 항상 "/"이므로 뒤로 가기나 링크 공유가 되지 않는다.
- 이 섹션은 작업 진행에 따라 갱신한다.

## Design reference

design-reference/ 에 화면별 디자인 시안 HTML을 보관한다.
시안 기반 작업 시 첨부나 붙여넣기 대신 이 폴더의 파일 경로를 전달받아
디스크에서 직접 읽는다 (한글 인코딩 손실 방지).
파일명 규칙과 적용 이력은 design-reference/README.md 참조.
