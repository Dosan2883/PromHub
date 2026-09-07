# PromHub — 디자인 구현 지침

## 무엇을 만드는가
한국관광공사 오픈 API의 관광 데이터·사진으로 축제/관광지 홍보물(게시글 문구, 카드뉴스 1:1, 숏폼 9:16)을 자동 생성하고, 검수 후 인스타그램·유튜브·페이스북·X로 배포하며, SNS 반응을 대시보드로 확인하는 서비스.

## 디자인 기준
구현 명세는 **`docs/design/README.md`** 하나가 유일한 기준이다. 색상·타이포·간격·반경·그림자·모션·인터랙션·상태·반응형 규칙이 모두 확정값으로 들어 있다.

`docs/design/*.reference.html`은 그 명세를 눈으로 확인하기 위한 **디자인 레퍼런스**다. 프로토타입 엔진용 커스텀 태그(`<x-dc>`, `<sc-for>`, `<sc-if>`, `{{ }}`, `DCLogic`)가 들어 있으므로 **그대로 프로덕션에 넣지 않는다.** 이 프로젝트의 프레임워크와 컴포넌트 패턴으로 재구현하고, 태그 대응은 README의 "About the Design Files" 절을 따른다.

읽는 순서: `docs/design/README.md` → 해당 화면의 `*.reference.html` → `docs/design/screenshots/`.

## 화면
- 랜딩(로그인 전) / 홈(로그인 후) → `home.reference.html`
- 로그인·회원가입 7개 상태 → `auth.reference.html`
- 모바일 390 / 태블릿 834 → `responsive.reference.html`
- OG 이미지 1200×630 → `og-image.reference.html`

## 애셋
`public/`의 로고 SVG 4종, 파비콘, 앱 아이콘, OG 이미지는 확정본이다. 그대로 사용한다.

## 플레이스홀더 (교체 대상)
히어로·갤러리 사진, 워크플로 02·03 화면 캡처, 대시보드 수치, SNS 브랜드 아이콘 4종. 상세 목록은 README의 "교체가 필요한 플레이스홀더" 절.

## 규칙
- 명세에 있는 값은 임의로 바꾸지 않는다. 코드베이스에 이미 있는 토큰·컴포넌트가 있으면 그것으로 매핑한다.
- 폰트는 Pretendard v1.3.9. CDN 또는 셀프호스팅.
- `prefers-reduced-motion: reduce`에서 화면 전환 애니메이션을 끈다.
