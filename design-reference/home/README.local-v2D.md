# Handoff: PromHub 홈 시작화면 (v2D)

## Overview
PromHub는 한국관광공사 오픈 API의 관광 데이터·사진을 기반으로 축제/관광지 홍보물(게시글 문구, 카드뉴스 이미지, 9:16 숏폼)을 자동 생성하고, 검수 후 여러 SNS 채널로 배포하며, 배포 성과를 대시보드로 확인하는 서비스다. 이 문서는 그 서비스의 **홈(랜딩) 화면** 시안을 실제 코드베이스에 구현하기 위한 핸드오프다.

화면은 위에서 아래로 6개 블록으로 구성된다: 상단 내비게이션 → 사진 슬라이드 히어로 → 홍보물 제작하기(워크플로 01~04 + 기능 카드 3개) → 홍보물 둘러보기(숏폼 캐러셀) → 성과 대시보드 → FAQ → 푸터.

## About the Design Files
이 번들의 HTML 파일은 **HTML로 만든 디자인 레퍼런스**다. 의도한 외관과 동작을 보여주는 프로토타입이며, 그대로 프로덕션에 넣을 코드가 아니다.

해야 할 일은 이 HTML 디자인을 **대상 코드베이스의 기존 환경(React/Vue/Next 등)과 기존 컴포넌트·유틸 패턴으로 재구현**하는 것이다. 아직 프론트엔드 환경이 없다면 프로젝트에 가장 적합한 프레임워크를 선택해 그 위에 구현한다. 파일 안의 커스텀 태그(`<x-dc>`, `<sc-for>`, `<sc-if>`)와 `support.js`는 프로토타입 실행용 런타임이므로 이식하지 않는다:

- `<sc-for list="..." as="item">` → 배열 `.map()`
- `<sc-if value="...">` → 조건부 렌더링
- `{{ path }}` → 값 바인딩
- `<script data-dc-script>` 안의 `class Component extends DCLogic { renderVals() {...} }` → 컴포넌트 상태/파생값 계산 로직 (`state`, `useState`, `useMemo`에 해당)
- `style-hover="..."` → CSS `:hover` 규칙
- `support.js` → **이식하지 않음** (브라우저에서 프로토타입을 열어보기 위해서만 필요)

`PromHub Home v2D (standalone).html`은 필요한 모든 것이 한 파일에 들어 있어 더블클릭만 하면 그대로 동작한다(사진 슬라이드, 캐러셀, FAQ 아코디언 포함). 별도 파일이나 서버가 필요 없다.

`PromHub Home v2D.dc.html`은 사람이 읽기 좋은 소스 형태다 — 마크업과 로직 구조를 확인하는 용도로만 쓰고, 실제 화면 확인은 standalone 파일로 하면 된다(이 파일 단독으로는 렌더되지 않는다).

## Fidelity
**High-fidelity.** 색상, 타이포그래피, 간격, 반경, 그림자, 트랜지션이 모두 확정값이다. 아래 명세대로 픽셀 단위로 재현하되, 코드베이스에 이미 있는 버튼/카드/토큰이 있으면 그것으로 매핑한다.

단, **이미지와 그래프 데이터는 임시 플레이스홀더**다:
- 히어로 사진 4~6장, 카드뉴스 1:1 이미지, 숏폼 9:16 썸네일 → 전부 CSS 그라데이션 색면. 실제 API 사진으로 교체 대상.
- 워크플로 02·03의 "작업 화면 캡처 (임시)", 04의 "채널 로고 자리 (임시)" → 실제 스크린샷/채널 로고로 교체.
- 대시보드의 막대·도넛·표 수치 → 하드코딩된 더미. 실제 집계 API로 교체.

## Screens / Views

### 1. Global Nav (sticky)
- **Purpose**: 브랜드 표시, 주요 영역 이동, 로그인.
- **Layout**: `position: sticky; top: 0; z-index: 20`. 배경 `rgba(255,255,255,0.9)` + `backdrop-filter: blur(16px)`, 하단 경계선 `1px solid #F0EFF6`. 내부 컨테이너 `max-width: 1240px; margin: 0 auto; padding: 0 44px; height: 66px`, `display:flex; align-items:center; gap:34px`.
- **Components**:
  - 로고: 18×18px 원(`border-radius:50%`), 배경 `linear-gradient(135deg,#7C5CFF,#5AA9FF 55%,#FF7FB0)` + 워드마크 "PromHub" 16.5px/700/`letter-spacing:-0.02em`, "Hub"만 `#7C5CFF`. 로고 묶음 `gap:9px`.
  - 메뉴: 홈(`#14121C`) / 피드(`#78748A`) / 관광 데이터(`#78748A`), 14px/500, `gap:26px`, `white-space:nowrap`.
  - 우측: `API v0.9 BETA` — 모노스페이스 11px, `#AFACBF`, `letter-spacing:0.06em`.
  - 로그인 버튼: 배경 `#191527`, 텍스트 `#FFFFFF` 13px/600, `padding:10px 22px`, `border-radius:10px`, 테두리 없음. Hover: 배경 `#7C5CFF`. `transition: all 200ms ease`.
  - 메뉴와 우측 그룹 사이는 `flex:1` 스페이서.

### 2. Hero — 사진 전폭 슬라이드
- **Purpose**: 서비스 한 줄 정의 + 로그인 유도. 관광 사진이 천천히 교차 전환되며 분위기를 만든다.
- **Layout**: `position:relative; height:680px; overflow:hidden; background:#14121C`. 내부 콘텐츠는 `max-width:1240px; padding:0 44px`, `flex-direction:column; justify-content:center; align-items:center; text-align:center`.
- **레이어 순서 (아래→위)**:
  1. 사진 레이어 N장: 각각 `position:absolute; inset:0`, `transition: opacity 1600ms ease, transform 7000ms ease`. 활성 슬라이드 `opacity:1; transform:scale(1.06)`, 비활성 `opacity:0; transform:scale(1)` (느린 켄번즈 + 크로스페이드).
  2. 상하 어둠막: `linear-gradient(180deg, rgba(12,9,26,0.62) 0%, rgba(12,9,26,0.5) 45%, rgba(12,9,26,0.86) 100%)`.
  3. 텍스트 뒤 소프트 그라데이션: `radial-gradient(58% 52% at 50% 44%, rgba(10,7,22,0.5), transparent 72%)`.
  4. 브랜드 색 틴트: `linear-gradient(120deg, rgba(124,92,255,0.2), rgba(90,169,255,0.08) 48%, rgba(255,127,176,0.16))`.
  - 2~4번 레이어는 사진 위 흰 텍스트 가시성 확보용이다. 실제 사진으로 교체 후에도 유지할 것(밝은 낮 사진에서 특히 필요).
- **Components**:
  - 배지(pill): `padding:7px 15px 7px 11px`, `border-radius:999px`, 배경 `rgba(255,255,255,0.14)`, 테두리 `1px solid rgba(255,255,255,0.28)`, `backdrop-filter:blur(8px)`. 안에 7×7px 흰 원 + 모노 11px `rgba(255,255,255,0.9)` `letter-spacing:0.12em` `white-space:nowrap` 텍스트 `TOURISM PROMOTION SUITE`.
  - H1: "하나의 주제로 / 모든 채널을 채우다" (`<br>` 2행). 64px, `line-height:1.18`, 800, `letter-spacing:-0.045em`, `#FFFFFF`, `text-wrap:balance`, `text-shadow: 0 2px 8px rgba(8,5,20,0.5), 0 8px 42px rgba(8,5,20,0.55)`, 진입 애니메이션 `riseIn 800ms cubic-bezier(0.22,0.7,0.2,1)`.
  - 본문: "한국관광공사 관광 데이터를 기반으로 축제와 관광지 홍보물을 자동으로 만듭니다. 문구부터 카드뉴스, 숏폼까지 한 번에." `max-width:500px`, 16px/1.8, `rgba(255,255,255,0.94)`, `text-shadow:0 2px 14px rgba(8,5,20,0.6)`, `text-wrap:pretty`, `margin-top:24px`.
  - CTA 2개 (`gap:12px`, `margin-top:38px`, 둘 다 16px, `padding` 아래 값, `border-radius:14px`):
    - Primary "로그인하고 시작하기": 배경 `linear-gradient(120deg,#7C5CFF,#9B6BFF)`, 흰 텍스트 700, `padding:17px 36px`, `box-shadow:0 16px 38px rgba(124,92,255,0.48)`. Hover: `translateY(-2px)`, 그림자 `0 20px 46px rgba(124,92,255,0.56)`.
    - Secondary "저장된 홍보물 보기": 테두리 `1px solid rgba(255,255,255,0.4)`, 배경 `rgba(255,255,255,0.1)` + `backdrop-filter:blur(8px)`, 흰 텍스트 600, `padding:17px 30px`. Hover: 배경 `rgba(255,255,255,0.2)`, 테두리 `#FFFFFF`.
  - 하단 바 (`position:absolute; left:44px; right:44px; bottom:30px; display:flex; align-items:center; gap:16px`):
    - 좌: 현재 사진 캡션 — 모노 10.5px, `rgba(255,255,255,0.62)`, `letter-spacing:0.14em`. 형식은 **지역명 + 시간대**, 예: `고창 병바위 · 낮`, `진주 남강유등축제 · 야경`.
    - 중앙(우측 정렬 그룹): 슬라이드 인디케이터 — 각 항목 높이 3px, `border-radius:999px`, `gap:8px`, `transition: all 400ms ease`. 활성 `width:26px; background:#FFFFFF`, 비활성 `width:10px; background:rgba(255,255,255,0.4)`. 클릭 시 해당 슬라이드로 이동.
    - 우: `한국관광공사 API 사진 자리 (임시)` — 모노 10.5px, `rgba(255,255,255,0.62)`. **실제 사진 연동 시 이 라벨은 삭제.**

### 3. 홍보물 제작하기
- **Purpose**: 제작 흐름(01 주제 입력 → 02 생성 → 03 검수 → 04 배포)과 3가지 산출물 설명.
- **Layout**: 컨테이너 `max-width:1240px; padding:120px 44px 0`. 섹션 헤더는 좌측 정렬 `max-width:620px`.
  - 헤더: 모노 kicker `WORKFLOW` 11.5px `letter-spacing:0.16em` `#9C97B5` → H2 "홍보물 제작하기" 36px/800/`-0.035em` → 본문 15.5px/1.8 `#5F5B72`.
- **스텝 블록 (4개)**: 2열 그리드, `gap:64px`, `align-items:center`. 1·3번째는 텍스트 좌/시각 우, 2·4번째는 반대(`1.05fr 1fr` / `1fr 1.05fr`로 시각 쪽을 약간 넓게). 스텝 간 `margin-top: 76px → 104px → 96px → 96px`.
  - 스텝 헤더: 모노 번호(01 `#7C5CFF`, 02 `#3E7FD8`, 03 `#C0417B`, 04 `#7C5CFF`) 12px `letter-spacing:0.1em` + 옆으로 뻗는 1px 페이드 라인 `linear-gradient(90deg,<연한 동색>,transparent)` (`#DDD7F5` / `#D6E3F7` / `#F7D9E6`).
  - 스텝 제목 27px/800/`-0.03em`, 본문 14.5px/1.8 `#5F5B72`, `max-width: 420px(01) / 380px(02~04)`.
  - 01 시각: 폼 카드 — 테두리 `1px solid #EFEDF6`, `border-radius:18px`, 배경 `#FFFFFF`, `box-shadow:0 14px 34px rgba(30,22,70,0.05)`, `padding:26px`. 라벨 "주제" 12px/600 `#8F8BA1`; 입력 필드 높이 46px, `border-radius:12px`, 테두리 `1px solid #E7E5F0`, 배경 `#FCFCFE`, 값 "진주 남강유등축제" 14px. 아래 2열(`gap:16px`)로 "채널"(인스타그램=활성 `#F1EEFF`/`#5B3BE0`, 유튜브=비활성 `#F5F5F9`/`#78748A`), "말투"(친근하게=활성 `#E8F1FF`/`#2B6BC4`, 정보 중심=비활성). 칩: 12px/600, `padding:7px 12px`, `border-radius:999px`, `gap:7px`.
  - 02·03 시각: `aspect-ratio:16/10`, `border-radius:18px`, 테두리 `1px solid #EFEDF6`, 배경 각각 `linear-gradient(150deg,#F3F0FF,#EAF2FF 60%,#FFF0F7)` / `linear-gradient(150deg,#FFF0F7,#F3F0FF 60%,#EAF2FF)`, 좌하단에 모노 11px `#A5A1B8` 라벨("작업 화면 캡처 (임시)" / "검수 화면 캡처 (임시)"). **실제 스크린샷으로 교체.**
  - 04 시각(채널 배포 다이어그램): `aspect-ratio:16/10`, 배경 `linear-gradient(150deg,#F4F1FF,#FBFAFF)`, 테두리 `1px solid #EFEDF6`. 중앙에 104×104px 흰 라운드 사각(`border-radius:26px`, `box-shadow:0 16px 34px rgba(60,40,140,0.12)`, 텍스트 "PromHub" 13px/700 `#5B3BE0`). 주변에 52px 흰 원 8개(`border:1px solid #F0EEF8`, `box-shadow:0 6px 16px rgba(60,40,140,0.09)`, 모노 10px/700 `#8F8BA1`) — 라벨 IG/YT/FB/TT/X/IN/NB/KK, 좌표는 컨테이너 기준 `left/top` 퍼센트에서 26px씩 뺀 값: (50,16) (74,25) (82,50) (72,75) (48,84) (24,75) (16,50) (24,25). **실제 채널 로고로 교체.**
- **기능 카드 3장** (`margin-top:80px`, 3열 `gap:22px`): 테두리 `1px solid #EFEDF6`, `border-radius:20px`, 배경 `#FFFFFF`, `padding:30px 28px 32px`. Hover: `translateY(-4px)` + `box-shadow:0 18px 40px rgba(30,22,70,0.08)`, `transition:all 260ms ease`.
  - 각 카드 상단에 38×38px 아이콘 타일(`border-radius:12px`): 문구=`#F1EEFF`(보라 선 3줄), 이미지=`#E8F1FF`(파란 사진 프레임), 영상=`#FFEBF3`(분홍 세로 프레임).
  - 제목 19px/800/1.45/`-0.025em` (2행 `<br>`), 본문 13.5px/1.8 `#5F5B72`, 링크 "더 알아보기 →" 13px/700 `#14121C`.
  - 카피(그대로 사용):
    1. "한 번에 완성되는 / 문구와 해시태그" — "축제명만 입력해도 채널 톤에 맞춘 게시글 문구와 해시태그가 자동으로 만들어집니다."
    2. "채널 규격에 맞춘 / 카드뉴스 이미지" — "실제 한국관광공사 사진을 기반으로 2048×2048 정사각형 카드뉴스 이미지를 즉시 생성합니다."
    3. "완성도 높은 / 9:16 숏폼 영상" — "카드뉴스와 AI 대본을 이어 15초 분량의 9:16 숏폼 영상까지 자동으로 완성합니다."

### 4. 홍보물 둘러보기 (숏폼 캐러셀)
- **Purpose**: 생성된 홍보물 훑어보기. 카드 클릭 시 해당 홍보물 피드로 이동.
- **Layout**: 섹션 배경 `linear-gradient(180deg,#FBFAFF,#F7F5FF)`, `padding:104px 0 112px`, `margin-top:130px`. 내부 `max-width:1240px; padding:0 44px`.
- **Components**:
  - 헤더 행: 좌측 kicker `GALLERY` + H2 "홍보물 둘러보기" 36px/800 + 설명 "카드를 누르면 해당 홍보물의 피드로 이동합니다." 14.5px `#5F5B72`. 우측 이전/다음 버튼 42×42px 원, 테두리 `1px solid #E4E2EE`, 배경 `#FFFFFF`; Hover 테두리·글자 `#7C5CFF`.
  - 트랙: `display:flex; gap:22px`, `transform: translateX(-clamped * 280px)`, `transition: transform 460ms cubic-bezier(0.22,0.7,0.2,1)`. 카드 폭 258px (258 + 22 gap = 280px step). 부모 `overflow:hidden`.
  - 카드: `aspect-ratio:9/16`, `border-radius:18px`, `box-shadow:0 14px 32px rgba(40,30,90,0.12)`, Hover `translateY(-6px)` (`transition:transform 260ms ease`). 내부: 사진 레이어(현재는 그라데이션) + 하단 어둠막 `linear-gradient(180deg, rgba(0,0,0,0) 46%, rgba(10,8,26,0.74) 100%)` + 상단 진행바(높이 3px, 트랙 `rgba(255,255,255,0.28)`, 진행 34% 흰색) + 하단 메타(모노 10.5px `rgba(255,255,255,0.74)` `0:00 / 0:22 · 1080×1920`) + 제목 15.5px/700/1.42 흰색 2행.
  - 카드 제목(임시 콘텐츠): "해 지는 순간에만/열리는 야시장", "유등에 불이 켜지는/저녁 일곱 시", "가을 억새가/먼저 눕는 언덕", "첫차보다 이른/새벽 시장 풍경", "눈이 오면/문을 여는 온천".
  - 하단 도트: 흰 pill 컨테이너(`border-radius:999px`, 테두리 `1px solid #EFEDF6`, `padding:9px 14px`, `gap:9px`) 안에 높이 6px 항목. 활성 `width:20px; background:#7C5CFF`, 비활성 `width:6px; background:#DEDBEC`, `transition:all 220ms ease`. 클릭으로 이동.

### 5. 성과 대시보드
- **Purpose**: 배포 성과 요약. 예산/지출, 캠페인별 비교, 핵심 지표, 상세 표.
- **Layout**: `max-width:1240px; padding:112px 44px 0`. 좌측 정렬 헤더(kicker `ANALYTICS` → H2 "성과 대시보드" → 본문 "SNS 전체 반응과 배포한 글의 성과를 날짜별로 비교합니다.").
- **패널**: `margin-top:48px`, 테두리 `1px solid #EFEDF6`, `border-radius:22px`, 배경 `#FFFFFF`, `box-shadow:0 20px 48px rgba(30,22,70,0.05)`, `overflow:hidden`.
  - 패널 헤더: `padding:20px 26px`, 하단선 `1px solid #F4F3F9`. 좌 "온라인 마케팅 분석 대시보드" 14px/700, 우 기간 모노 11px `#AFACBF` `2026.08.01 – 2026.08.31`.
  - 예산 카드 3개: 3열 `gap:14px`, `padding:24px 26px 0`, 각 카드 `border-radius:14px; padding:16px 20px`, 배경 순서대로 `#F5F3FF` / `#EDF4FF` / `#FFF1F7`. 라벨 12px/600 `#8F8BA1`, 값 21px/800/`-0.03em`. 값: 총 예산 ₩248,380(`#191527`) / 총 지출 ₩67,619(`#191527`) / 지출 대비 수익 ₩180,761(`#5B3BE0`).
  - 본문 3열 `grid-template-columns: 1.35fr 1.2fr 0.85fr`, `gap:18px`, `padding:20px 26px 26px`:
    - 막대 차트 카드: 테두리 `1px solid #F1F0F7`, `border-radius:14px`, `padding:20px`. 제목 12px/700 `#6B6780` "캠페인별 예산 / 지출 비교". 막대 영역 `min-height:200px`, `display:flex; align-items:flex-end; gap:9px`, 막대 12개 값(%) `62,48,90,74,38,55,100,81,44,67,30,58`, 3번째마다 `#7C5CFF`(지출) 나머지 `#E1DEF0`(예산), `border-radius:5px 5px 0 0`. 하단 범례 11px `#8F8BA1` (9×9px 색 사각 + 라벨).
    - 도넛 4개 카드: 2×2 그리드 `gap:18px`. 각 도넛 100×100px `conic-gradient`, 중앙에 58px 흰 원. 라벨 11px/700 `#6B6780`: 캠페인별 CPA / CPC / 고객 문의 수 / 노출 수. 색 구성은 보라 `#7C5CFF`, 하늘 `#5AA9FF`, 분홍 `#FF7FB0`, 연회색 `#E1DEF0` 조합.
    - 지표 스택: 테두리 `1px solid #F1F0F7`, `border-radius:14px`, 행마다 `padding:11px 16px`, 하단선 `1px solid #F4F3F9`, 가운데 정렬. 라벨 11px/600 `#8F8BA1` + 값 15px/800. 항목: 총 노출 수 1,969,445 / 총 고객 문의 수 169 / 총 클릭 수 153,133 / 평균 클릭률 (CTR) 7.78% / 총 클릭당 비용 (CPC) ₩0.44 / 총 광고 수익률 (ROI) 2975.47%.
  - 상세 표(토글 가능, 기본 표시): 상단선 `1px solid #F4F3F9`, `padding:22px 26px 26px`. 제목 12px/700 `#6B6780` "캠페인 상세". 그리드 `2fr repeat(5,1fr)`, 셀 `padding:11px 8px`, 하단선 `1px solid #F6F5FA`, 12px. 헤더행 `#8F8BA1`/700, 본문행 `#3A3648`/500, 합계행 700. 첫 열 좌측 정렬, 나머지 우측 정렬.
    - 열: 캠페인 / 노출 수 / 클릭 수 / CTR / 예산 / 지출
    - 소셜 미디어 광고 · 850,601 · 52,120 · 6.13% · ₩75,000 · ₩22,881
    - 이메일 마케팅 · 768,931 · 78,528 · 9.98% · ₩60,000 · ₩21,802
    - 인플루언서 마케팅 · 598,051 · 22,590 · 4.38% · ₩30,000 · ₩22,678
    - 합계 · 1,969,445 · 153,133 · 7.78% · ₩248,380 · ₩67,619

### 6. FAQ
- **Layout**: `max-width:760px; padding:130px 44px 0`. H2 "FAQ" 38px/800/`-0.04em` 중앙 정렬. 목록 `margin-top:48px`, 상단선 `1px solid #EFEDF6`, 각 항목 하단선 동일.
- **Components**: 질문 행 `padding:24px 4px`, `cursor:pointer`, 질문 15px/700/`-0.015em`, 우측 캐럿 `▾` 13px `#AFACBF` (열림 시 `rotate(180deg)`, `transition: transform 220ms ease`). 답변 `padding:0 4px 26px`, 14px/1.85 `#5F5B72`, `max-width:600px`, `text-wrap:pretty`. 기본으로 첫 항목 열림.
- **콘텐츠(그대로 사용)**:
  1. "AI 사진 편집 기능이 있나요?" — "한국관광공사 오픈 API에서 받아온 원본 사진을 채널 규격에 맞게 자동으로 잘라내고 밝기와 색을 보정합니다. 인물이나 배경을 새로 만들어내는 생성 편집은 v1.0에서 지원 예정입니다."
  2. "만들어진 문구를 직접 수정할 수 있나요?" — "검수 단계에서 문구, 해시태그, 카드뉴스 문안을 모두 수정할 수 있습니다. 담당자가 승인하기 전에는 어떤 채널로도 배포되지 않습니다."
  3. "어떤 채널로 바로 배포되나요?" — "인스타그램, 유튜브, 페이스북, 틱톡을 지원하며 계정을 한 번 연결하면 이후에는 채널을 선택해 한 번에 내보낼 수 있습니다."
  4. "숏폼 영상은 얼마나 걸리나요?" — "카드뉴스 생성 후 대본과 자막, 음성을 이어 붙여 15초 분량 영상을 평균 2분 안에 완성합니다."

### 7. Footer
- `margin-top:120px`, 배경 `linear-gradient(120deg,#F3F0FF,#EAF2FF 50%,#FFF0F7)`, 상단선 `1px solid #EFEDF6`. 내부 `max-width:1240px; padding:44px; display:flex; align-items:center`.
- 좌: 14px 그라데이션 원 + "PromHub" 13px/700. 우: "한국관광공사 오픈 API 연동" 12px `#6B6780`, 모노 11px `#AFACBF` `v0.9 BETA`.

## Interactions & Behavior
- **히어로 사진 슬라이드**: 기본 6초 간격 자동 전환(조절 가능, 3~12초). 전환은 `opacity 1600ms ease` 크로스페이드 + 활성 슬라이드 `scale(1.06)`로 `transform 7000ms ease` 느린 줌. 순서는 **완전 무작위**(마운트 시 한 번 셔플, 그 순서로 계속 순환). 장수는 배열 길이에 따라 자동 — API가 주는 만큼 그대로 쓰며 UI 상 상한 없음. 인디케이터 클릭 시 해당 슬라이드로 즉시 이동(자동 타이머는 계속 동작).
- **캐러셀**: 이전/다음 버튼으로 인덱스 ±1(0 ~ 마지막에서 클램프). 트랙 이동량은 `min(idx, 2) * 280px`(마지막 카드 묶음에서 빈 공간이 생기지 않도록 오프셋 상한). 도트 클릭으로 직접 이동. 자동 재생은 옵션(기본 꺼짐, 3.8초 간격). 카드 Hover `translateY(-6px)`.
- **FAQ**: 단일 아코디언 — 열린 항목을 다시 누르면 모두 닫힘. 기본값은 첫 항목 열림.
- **대시보드 상세 표**: 표시/숨김 토글(기본 표시).
- **Hover 상태**: 내비 로그인(배경 `#7C5CFF`), 히어로 CTA(상승 + 그림자 강화 / 배경 밝아짐), 기능 카드(상승 + 그림자), 캐러셀 화살표(테두리·글자 `#7C5CFF`), 링크 `a:hover` `#4B2FD6`.
- **진입 애니메이션**: `riseIn` = `opacity 0→1`, `translateY(14~16px)→0`, 700~800ms `cubic-bezier(0.22,0.7,0.2,1)`. 히어로 H1에 적용.
- **반응형**: 시안은 데스크톱(1240px 컨테이너) 기준으로만 정의됨. 태블릿/모바일 규칙은 미정 — 구현 시 2열 그리드를 1열로 접고, 히어로 H1을 40~44px로 줄이고, 대시보드 3열을 세로 스택으로 바꾸는 선에서 시작할 것. 최종 규칙은 디자인 확인 필요.

## State Management
프로토타입의 상태는 3개뿐이다:
- `slide: number` — 히어로 현재 사진 인덱스. 타이머로 증가, 항상 `length`로 모듈러. 셔플된 순서 배열은 상태가 아니라 마운트 1회 계산값(리렌더에도 유지되어야 함 — `useRef`/`useMemo([])` 상당).
- `idx: number` — 캐러셀 현재 인덱스. 0 ~ `reels.length - 1`로 클램프.
- `openFaq: number` — 열린 FAQ 인덱스, 닫힘은 `-1`. 초기값 `0`.

옵션 값(프로토타입에서는 props):
- `heroIntervalSec` (기본 6, 범위 3~12) — 히어로 전환 간격
- `showDashboardTable` (기본 true) — 대시보드 상세 표 표시
- `autoplayCarousel` (기본 false) — 캐러셀 자동 재생

**데이터 요구사항** (전부 현재 하드코딩, 실제 API 연결 필요):
- 히어로 사진 목록: `{ imageUrl, 지역명, 시간대 }[]` — 무작위 순서로 노출, 캡션은 `지역명 · 시간대`
- 갤러리 숏폼 목록: `{ thumbnailUrl, 제목 2행, 길이, 해상도, 피드 링크 }[]`
- 대시보드: 기간, 예산/지출/수익 합계, 캠페인별 예산·지출 시리즈, CPA/CPC/문의수/노출수 분포, KPI 6종, 캠페인 상세 행

## Design Tokens

**색상 — 브랜드/액센트**
- 보라(primary) `#7C5CFF`, 밝은 보라 `#9B6BFF`, 진한 보라 `#5B3BE0`, 링크 hover `#4B2FD6`
- 하늘 `#5AA9FF`, 텍스트용 파랑 `#2B6BC4`, 아이콘 파랑 `#3E7FD8`
- 분홍 `#FF7FB0`, 텍스트용 분홍 `#C0417B`
- 그라데이션(로고·푸터): `linear-gradient(135deg,#7C5CFF,#5AA9FF 55%,#FF7FB0)`

**색상 — 중립/텍스트**
- 본문 강조 `#14121C`, 헤딩 `#191527`, 표 본문 `#3A3648`, 딥 `#2B2740`
- 본문 보조 `#5F5B72`, 라벨 `#6B6780`, 메뉴 비활성 `#78748A`, 폼 라벨 `#8F8BA1`, 모노 메타 `#AFACBF`, 플레이스홀더 `#A5A1B8` / `#B3AECB`, kicker `#9C97B5`
- 배경 `#FFFFFF`, `#FBFAFF`, `#FCFCFE`; 히어로 베이스 `#14121C`
- 파스텔 면: `#F5F3FF`, `#F5F2FF`, `#F1EEFF`, `#EDF4FF`, `#E8F1FF`, `#FFF1F7`, `#FFEBF3`, `#F5F5F9`
- 헤어라인: `#F0EFF6`, `#EFEDF6`, `#F1F0F7`, `#F4F3F9`, `#F6F5FA`, `#E4E2EE`, `#E7E5F0`, `#E1DEF0`, `#DEDBEC`
- 어둠막: `rgba(12,9,26,0.5~0.86)`, `rgba(10,8,26,0.74)`, 텍스트 그림자 `rgba(8,5,20,0.5~0.6)`

**타이포그래피** — Pretendard (`https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css`), 폴백 `-apple-system, sans-serif`. 모노 라벨은 `ui-monospace, Menlo, monospace`.
| 용도 | size / weight / line-height / letter-spacing |
|---|---|
| 히어로 H1 | 64 / 800 / 1.18 / -0.045em |
| 섹션 H2 | 36 / 800 / — / -0.035em |
| FAQ H2 | 38 / 800 / — / -0.04em |
| 스텝 H3 | 27 / 800 / — / -0.03em |
| 카드 H4 | 19 / 800 / 1.45 / -0.025em |
| 히어로 본문 | 16 / 400 / 1.8 / — |
| 섹션 본문 | 15.5 / 400 / 1.8 / — |
| 스텝 본문 | 14.5 / 400 / 1.8 / — |
| 카드 본문 | 13.5 / 400 / 1.8 / — |
| FAQ 질문 | 15 / 700 / — / -0.015em |
| FAQ 답변 | 14 / 400 / 1.85 / — |
| 지표 값 | 15 / 800 / — / -0.02em |
| 예산 값 | 21 / 800 / — / -0.03em |
| 칩·라벨 | 12 / 600 |
| 모노 kicker | 11.5 / letter-spacing 0.16em |
| 모노 메타 | 10~11 / letter-spacing 0.04~0.14em |

**간격** — 컨테이너 `max-width:1240px`(FAQ 760px), 좌우 패딩 44px. 섹션 상단 간격 96~130px, 블록 간 20~24px, 그리드 gap 14/18/20/22/64px. 카드 패딩 20/26/30 28 32px.

**반경** — 10(버튼 sm) / 12(입력·아이콘 타일) / 14(CTA·대시보드 카드) / 18(스텝 시각·캐러셀 카드) / 20(기능 카드) / 22(대시보드 패널) / 26(다이어그램 중앙) / 999px(칩·pill·도트).

**그림자**
- 카드 기본 `0 14px 34px rgba(30,22,70,0.05)`
- 카드 hover `0 18px 40px rgba(30,22,70,0.08)`
- 대시보드 패널 `0 20px 48px rgba(30,22,70,0.05)`
- 캐러셀 카드 `0 14px 32px rgba(40,30,90,0.12)`
- CTA `0 16px 38px rgba(124,92,255,0.48)` → hover `0 20px 46px rgba(124,92,255,0.56)`
- 다이어그램 중앙 `0 16px 34px rgba(60,40,140,0.12)`, 채널 원 `0 6px 16px rgba(60,40,140,0.09)`

**모션** — 이징 `cubic-bezier(0.22,0.7,0.2,1)`(진입·캐러셀), `ease`(그 외). 지속: hover 200~260ms, 캐럿 220ms, 인디케이터 400ms, 캐러셀 460ms, 진입 700~800ms, 히어로 크로스페이드 1600ms, 히어로 줌 7000ms.

## Assets
현재 번들에 실제 이미지 파일은 **없다**. 사진이 들어갈 자리는 모두 CSS 그라데이션 색면 + 모노 라벨 플레이스홀더다.

교체가 필요한 자리:
1. 히어로 사진 N장 — 한국관광공사 오픈 API 사진(무작위), 가로 전폭 `680px` 높이를 `cover`로 채움. 캡션용 지역명·시간대 메타 필요.
2. 갤러리 숏폼 썸네일 5장 — 9:16.
3. 워크플로 02·03 — 실제 제작/검수 화면 스크린샷, 16:10.
4. 워크플로 04 — 인스타그램·유튜브·페이스북·틱톡 등 채널 로고(현재 IG/YT/FB/TT/X/IN/NB/KK 텍스트 자리표시).
5. 아이콘 3종(문구/이미지/영상)은 CSS 도형으로 그려져 있음 — 코드베이스의 아이콘 세트로 교체 권장.

폰트만 외부 의존: Pretendard v1.3.9 (jsDelivr CDN). 셀프호스팅으로 바꿔도 무관.

## Files
- `PromHub Home v2D.dc.html` — 확정 시안(v2D) 소스. 사진 전폭 슬라이드 헤드 + 전체 홈 화면. **이 파일이 유일한 구현 기준이다.**
- `PromHub Home v2D (standalone).html` — 위 시안의 **단독 실행본**. 브라우저로 열어 실제 동작(사진 슬라이드, 캐러셀, FAQ)을 확인하는 용도.
- `screenshots/01~08-screen.png` — 시안을 위에서 아래로 훑은 참고 캡처(브라우저 뷰포트 폭 기준이므로 1240px 기준 최종 비율과 다를 수 있음. 정확한 수치는 위 명세와 HTML을 기준으로 할 것).

원본 프로젝트에는 이전 탐색안(v1, v2A, v2B, v2C)도 남아 있으나 이 핸드오프에는 포함하지 않았다.
