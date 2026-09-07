# Handoff: PromHub 홈 시작화면 + 인증 화면 + 반응형 (확정안 v2D)

## Overview
PromHub는 한국관광공사 오픈 API의 관광 데이터·사진을 기반으로 축제/관광지 홍보물(게시글 문구, 카드뉴스 1:1, 숏폼 9:16)을 자동 생성하고, 검수 후 인스타그램·유튜브·페이스북·X로 배포하며, SNS 반응을 대시보드로 확인하는 서비스다. 이 문서는 **홈 화면 확정 시안**을 실제 코드베이스에 구현하기 위한 핸드오프다.

화면은 로그인 상태에 따라 두 가지이고, 그 사이에 인증 페이지가 있다.

- **로그인 전 (랜딩)**: 전체 화면 사진 슬라이드 위에 로고 락업, H1, 소개 문구, `로그인` / `회원가입` 버튼, 서비스 요약 3줄. 상단 바 없음. 스크롤할 홈 콘텐츠 없음.
- **로그인 후 (홈)**: 상단 바(로고 · 홈 · 워크스페이스 · 성과 데이터 · 피드 · 관광 데이터 · 계정 칩 · 로그아웃) → 사진 슬라이드 히어로(CTA는 `홍보물 만들기` / `워크스페이스 열기`) → 홍보물 제작하기(워크플로 01~04 + 기능 카드 3장) → 홍보물 둘러보기(형식 탭 + 캐러셀) → 성과 대시보드 → FAQ → 푸터.
- **인증 페이지 (로그인 · 회원가입)**: 좌측은 랜딩과 같은 사진 슬라이드 패널, 우측은 폼. 별도 페이지이며 모달이 아니다. 7개 상태(로그인, 로그인 에러, 비밀번호 찾기, 메일 발송, 회원가입 01·02, 가입 완료).

## About the Design Files
이 번들의 HTML은 **HTML로 만든 디자인 레퍼런스**다. 의도한 외관과 동작을 보여주는 프로토타입이며 그대로 프로덕션에 넣을 코드가 아니다.

해야 할 일은 이 디자인을 **대상 코드베이스의 기존 환경(React/Vue/Next 등)과 기존 컴포넌트·유틸 패턴으로 재구현**하는 것이다. 프론트엔드 환경이 아직 없다면 프로젝트에 적합한 프레임워크를 골라 그 위에 구현한다. 파일 안의 커스텀 태그는 프로토타입 실행용이므로 이식하지 않는다:

- `<sc-for list="..." as="item">` → 배열 `.map()`
- `<sc-if value="...">` → 조건부 렌더링
- `{{ path }}` → 값 바인딩
- `class Component extends DCLogic { renderVals() {...} }` → 컴포넌트 상태/파생값 계산 (`state`/`useState`/`useMemo`에 해당)
- `style-hover="..."` → CSS `:hover` 규칙
- `<x-dc>`, `<script data-dc-script>`, `support.js` → **이식 대상 아님**

`PromHub Home v2D (standalone).html`은 필요한 모든 것이 한 파일에 들어 있어 더블클릭하면 그대로 동작한다(로그인 전환, 히어로 슬라이드, 갤러리 탭·캐러셀, FAQ 아코디언 포함). 서버나 다른 파일이 필요 없다. 랜딩의 `로그인` 버튼을 누르면 홈으로, 상단 바의 `로그아웃`을 누르면 랜딩으로 돌아간다.

`PromHub Home v2D.dc.html`은 사람이 읽기 좋은 소스 형태다(약 48KB) — 마크업과 로직 구조 확인용으로 쓰고, 화면 확인은 standalone 파일로 한다(이 파일 단독으로는 렌더되지 않는다).

> **standalone 파일은 읽지 말 것.** 실행에 필요한 런타임이 전부 인라인돼 약 21MB이며, 그 대부분은 이 디자인과 무관한 프로토타입 엔진 코드다. 코드를 읽거나 분석할 때는 **`PromHub Home v2D.dc.html`(48KB)과 이 README만** 보면 된다. standalone은 사람이 브라우저로 눈으로 확인하는 용도다.

## Fidelity
**High-fidelity.** 색상, 타이포그래피, 간격, 반경, 그림자, 트랜지션이 모두 확정값이다. 아래 명세대로 재현하되, 코드베이스에 이미 있는 버튼/카드/토큰이 있으면 그것으로 매핑한다.

단, **이미지와 그래프 데이터는 임시 플레이스홀더**다:
- 히어로 사진(현재 6장), 갤러리 카드 썸네일 → 전부 CSS 그라데이션 색면. 실제 API 사진으로 교체 대상.
- 워크플로 02·03의 "작업 화면 캡처 (임시)" → 실제 스크린샷으로 교체.
- 대시보드의 막대·도넛·표 수치 → 하드코딩된 더미. 실제 집계 API로 교체.
- SNS 아이콘 4종은 브랜드 마크를 SVG로 근사한 것 → **공식 브랜드 애셋으로 교체**(각 플랫폼의 브랜드 가이드라인 준수).

## Screens / Views

### A. 로그인 전 — 랜딩
- **Layout**: `position:relative; min-height:100vh; overflow:hidden; background:#14121C`. 내부 콘텐츠 `min-height:100vh; max-width:1240px; margin:0 auto; padding:120px 44px`, `display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center`.
- **레이어 순서 (아래→위)** — 2~4번은 흰 텍스트 가시성 확보용이며 실제 사진으로 교체 후에도 유지할 것:
  1. 사진 레이어 N장: `position:absolute; inset:0`, `transition: opacity 1600ms ease, transform 7000ms ease`. 활성 `opacity:1; transform:scale(1.06)`, 비활성 `opacity:0; transform:scale(1)`.
  2. `linear-gradient(180deg, rgba(12,9,26,0.66) 0%, rgba(12,9,26,0.54) 45%, rgba(12,9,26,0.88) 100%)`
  3. `radial-gradient(58% 52% at 50% 46%, rgba(10,7,22,0.52), transparent 72%)`
  4. `linear-gradient(120deg, rgba(124,92,255,0.2), rgba(90,169,255,0.08) 48%, rgba(255,127,176,0.16))`
- **로고 락업**: 흰색 마크 46×52px(`filter:drop-shadow(0 4px 18px rgba(8,5,20,0.45))`, 카운터는 배경 톤 `#14121C`로 뚫음) + 워드마크 34px/700/`-0.03em` — `Prom` 흰색, `Hub` `#C3B0FF`, `text-shadow:0 2px 14px rgba(8,5,20,0.5)`. 마크와 글자 간격 14px.
- **H1**: "하나의 주제로 / 모든 채널을 채우다"(`<br>` 2행). `margin-top:26px`, 64px/1.18/800/`-0.045em`, `#FFFFFF`, `text-wrap:balance`, `text-shadow: 0 2px 8px rgba(8,5,20,0.5), 0 8px 42px rgba(8,5,20,0.55)`, 진입 `riseIn 800ms cubic-bezier(0.22,0.7,0.2,1)`.
- **본문**: "한국관광공사 관광 데이터를 기반으로 축제와 관광지 홍보물을 자동으로 만듭니다. 문구부터 카드뉴스, 숏폼까지 한 번에." `margin-top:24px`, `max-width:500px`, 16px/1.8, `rgba(255,255,255,0.94)`, `text-shadow:0 2px 14px rgba(8,5,20,0.6)`.
- **버튼 2개** (`margin-top:40px`, `display:flex; flex-wrap:wrap; justify-content:center; gap:12px`, 둘 다 16px, `white-space:nowrap`, `border-radius:14px`):
  - `로그인` — `linear-gradient(120deg,#7C5CFF,#9B6BFF)`, 흰 텍스트 700, `padding:17px 40px`, `box-shadow:0 16px 38px rgba(124,92,255,0.48)`. Hover `translateY(-2px)` + `0 20px 46px rgba(124,92,255,0.56)`.
  - `회원가입` — 테두리 `1px solid rgba(255,255,255,0.4)`, 배경 `rgba(255,255,255,0.1)` + `backdrop-filter:blur(8px)`, 흰 텍스트 600, `padding:17px 34px`. Hover 배경 `rgba(255,255,255,0.2)`, 테두리 `#FFFFFF`.
  - 각각 인증 페이지의 `login` / `signup1` 화면으로 연결한다(아래 인증 명세 참조).
- **요약 3줄** (`margin-top:44px`, `display:flex; gap:26px; flex-wrap:wrap; justify-content:center`): 6px 원(`#C3B0FF`) + 13.5px `rgba(255,255,255,0.86)` `text-shadow:0 1px 8px rgba(8,5,20,0.6)`. 항목: "한국관광공사 오픈 API 연동", "카드뉴스 1:1 · 숏폼 9:16 자동 생성", "검수 후 4개 채널 동시 배포".
- **하단 바** (`position:absolute; left:44px; right:44px; bottom:30px; display:flex; align-items:center; gap:16px`): 좌측 사진 캡션(모노 11.5px/500, `rgba(255,255,255,0.95)`, `letter-spacing:0.1em`, `text-shadow:0 1px 6px rgba(8,5,20,0.75)`, 형식 `지역명 · 시간대`), 우측 슬라이드 인디케이터(높이 3px, `border-radius:999px`, `gap:8px`, `transition:all 400ms ease`; 활성 `width:26px; background:#FFFFFF`, 비활성 `width:10px; background:rgba(255,255,255,0.4)`).

### B. 로그인 후 — 상단 바 (sticky)
- **Layout**: `position:sticky; top:0; z-index:20`, 배경 `rgba(255,255,255,0.9)` + `backdrop-filter:blur(16px)`, 하단선 `1px solid #F0EFF6`. 내부 `max-width:1240px; margin:0 auto; padding:0 44px; height:66px; display:flex; align-items:center; gap:34px`.
- **로고**: 마크 22×25px(`#6E4BFF`) + 워드마크 `Prom`(#241E3A) + `Hub`(#6E4BFF) 17px/700/`-0.02em`. 간격 **12px**. 전체가 `<a href="#home">`.
- **메뉴** (14px/500, `gap:26px`, `white-space:nowrap`): 홈(`#14121C`, 현재 위치) / 워크스페이스 / 성과 데이터 / 피드 / 관광 데이터 (나머지 `#78748A`).
- **우측**: `flex:1` 스페이서 → 계정 칩(`padding:6px 14px 6px 6px`, `border-radius:999px`, 배경 `#F5F3FF`, 테두리 `1px solid #DFDCEC`; 26px 원 아바타 `#6E4BFF` + 흰 이니셜 12px/700, 이름 13px/600 `#241E3A`) → 로그아웃 버튼(테두리 `1px solid #DFDCEC`, 배경 `#FFFFFF`, `#57536B` 13px/600, `padding:9px 16px`, `border-radius:10px`, hover 테두리·글자 `#7C5CFF`).

### C. 로그인 후 — 히어로
랜딩과 같은 4겹 레이어 구조를 쓰되 높이는 `680px`이고 어둠막이 한 단 옅다: `linear-gradient(180deg, rgba(12,9,26,0.62) 0%, rgba(12,9,26,0.5) 45%, rgba(12,9,26,0.86) 100%)`, `radial-gradient(58% 52% at 50% 44%, rgba(10,7,22,0.5), transparent 72%)`, 브랜드 틴트는 동일.
- **로고 락업은 넣지 않는다** — 상단 바에 이미 로고가 있어 중복이 된다.
- H1(`margin:0`)·본문·하단 캡션·인디케이터는 랜딩과 동일한 값.
- **CTA 2개** (`margin-top:38px`, 동일한 wrap 규칙): `홍보물 만들기`(Primary, `padding:17px 36px`) / `워크스페이스 열기`(Secondary, `padding:17px 30px`). 로그인·회원가입 버튼은 이 상태에서 존재하지 않는다.

### D. 홍보물 제작하기 (`id="workflow"`, `scroll-margin-top:80px`)
- **Layout**: `max-width:1240px; padding:120px 44px 0`. 헤더 좌측 정렬 `max-width:620px`.
- **섹션 배지** (세 섹션 공통): `display:inline-flex; align-items:center; gap:9px; padding:7px 14px 7px 12px; border-radius:999px; background:#EFEAFF; border:1px solid #C9BCFF`, 모노 12px/700 `letter-spacing:0.14em` `color:#3E2BC0`, 앞에 14×14px 아이콘(`#4B37D6` 단색).
  - WORKFLOW: 좌측 노드 1개 → 우측 노드 2개로 갈라지는 선 (r2.6 원 3개 + 선 2개, `stroke-width:1.8`)
  - GALLERY: 1:1 사각형 외곽선(`stroke-width:1.9`) + 9:16 세로 사각형 면 겹침
  - ANALYTICS: 높이가 다른 막대 3개 (`rx:1.6`)
- **헤더**: H2 "홍보물 제작하기" 36px/800/`-0.035em` → 본문 15.5px/1.8 `#5F5B72`.
- **스텝 블록 4개**: 2열 그리드 `gap:64px; align-items:center`. 1·3번째 텍스트 좌 / 2·4번째 텍스트 우(`1fr 1.05fr` ↔ `1.05fr 1fr`). 스텝 간 `margin-top: 76px → 104px → 96px → 96px`.
  - 스텝 헤더: 모노 번호 13px/700 `letter-spacing:0.08em` (01·04 `#5B3BE0`, 02 `#2A6BC0`, 03 `#B02F6B`) + 1px 페이드 라인 `linear-gradient(90deg,<#BCB0EA|#AFC7EC|#EFB6CE>,transparent)`.
  - 제목 27px/800/`-0.03em`, 본문 14.5px/1.8 `#5F5B72`, `max-width: 420px(01) / 380px(02~04)`.
  - **01 시각(폼 카드)**: 테두리 `1px solid #DFDCEC`, `border-radius:18px`, 배경 `#FFFFFF`, `box-shadow:0 8px 24px rgba(30,22,70,0.07)`, `padding:26px`. 라벨 "주제" 12px/600 `#6E6986`; 입력 필드 높이 46px, `border-radius:12px`, 테두리 `1px solid #DCD9EA`, 배경 `#FCFCFE`, 값 "진주 남강유등축제" 14px. 아래 2열(`gap:16px`) — "채널"(인스타그램 활성 `#F1EEFF`/`#5B3BE0`, 유튜브 비활성 `#F5F5F9`/`#78748A`), "말투"(친근하게 활성 `#E8F1FF`/`#2B6BC4`, 정보 중심 비활성). 칩 12px/600, `padding:7px 12px`, `border-radius:999px`, `gap:7px`.
  - **02·03 시각**: `aspect-ratio:16/10`, `border-radius:18px`, 테두리 `1px solid #DFDCEC`, 배경 `linear-gradient(150deg,#F3F0FF,#EAF2FF 60%,#FFF0F7)` / `linear-gradient(150deg,#FFF0F7,#F3F0FF 60%,#EAF2FF)`, 좌하단 모노 11px `#7D7897` 라벨. **실제 스크린샷으로 교체.**
  - **04 시각(배포 다이어그램)**: `aspect-ratio:16/10`, 배경 `linear-gradient(150deg,#F4F1FF,#FBFAFF)`, 테두리 `1px solid #DFDCEC`. 중앙 104×104px 흰 라운드 사각(`border-radius:26px`, `box-shadow:0 16px 34px rgba(60,40,140,0.12)`)에 로고 마크 25×28px + 워드마크 12px/700 세로 배치(`gap:9px`). 주변 52px 흰 원 **4개**(테두리 `1px solid #F0EEF8`, `box-shadow:0 6px 16px rgba(60,40,140,0.09)`)에 각 SNS 아이콘 26×26px. 위치는 컨테이너 기준 `left/top` 퍼센트에서 각 26px 뺀 값: 인스타그램 (76%,24%), 유튜브 (76%,76%), 페이스북 (24%,76%), X (24%,24%).
    - 아이콘 현재 구현: 인스타그램 = 라운드 사각 외곽선 + 원 + 점(`#E1306C`), 유튜브 = 라운드 사각 면 + 흰 삼각(`#FF0000`), 페이스북 = 원 + 흰 f(`#1877F2`), X = 라운드 사각 + 흰 X(`#0F1419`). **공식 브랜드 애셋으로 교체.**
- **기능 카드 3장** (`margin-top:80px`, 3열 `gap:22px`): 테두리 `1px solid #DFDCEC`, `border-radius:20px`, 배경 `#FFFFFF`, `padding:30px 28px 32px`, `box-shadow:0 4px 14px rgba(30,22,70,0.06)`. Hover `translateY(-4px)` + `0 18px 40px rgba(30,22,70,0.08)`, `transition:all 260ms ease`.
  - 상단 38×38px 아이콘 타일(`border-radius:12px`): 문구 `#F1EEFF`, 이미지 `#E8F1FF`, 영상 `#FFEBF3`.
  - 제목 19px/800/1.45/`-0.025em`(2행), 본문 14px/1.75 `#57536B`, 링크 "더 알아보기 →" 13px/700 `#14121C`.
  - 카피(그대로 사용):
    1. "한 번에 완성되는 / 문구와 해시태그" — "축제명만 입력해도 채널 톤에 맞춘 게시글 문구와 해시태그가 자동으로 만들어집니다."
    2. "채널 규격에 맞춘 / 카드뉴스 이미지" — "실제 한국관광공사 사진을 기반으로 1024×1024 정사각형 카드뉴스 이미지를 즉시 생성합니다."
    3. "완성도 높은 / 9:16 숏폼 영상" — "카드뉴스와 AI 대본을 이어 15초 분량의 9:16 숏폼 영상까지 자동으로 완성합니다."

### E. 홍보물 둘러보기 (형식 탭 + 캐러셀)
- **Layout**: `margin-top:130px; padding:104px 0 112px`, 배경 `linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.55) 22%, rgba(255,255,255,0.55) 78%, rgba(255,255,255,0) 100%)`. 내부 `max-width:1240px; padding:0 44px`.
- **헤더 행**: 좌측 GALLERY 배지 + H2 "홍보물 둘러보기" + 설명 "형식을 골라서 봅니다. 카드를 누르면 해당 홍보물의 피드로 이동합니다." 14.5px/1.7 `#5F5B72`. 우측 이전/다음 42×42px, `border-radius:12px`, 테두리 `1px solid #DFDCEC`, 배경 `#FFFFFF`, hover 테두리·글자 `#7C5CFF`.
- **형식 탭** (`margin-top:28px`): `display:inline-flex; gap:4px; padding:4px; border-radius:12px; background:#FFFFFF; border:1px solid #DFDCEC`. 버튼 13.5px/600, `padding:9px 18px`, `border-radius:9px`, `white-space:nowrap`. 활성 배경 `#191527`/글자 `#FFFFFF`, 비활성 `transparent`/`#6B6780`. 라벨 `카드뉴스 1:1`, `숏폼 9:16`.
- **트랙** (`margin-top:28px`, 부모 `overflow:hidden`): `display:flex; align-items:flex-start; gap:22px`, `transform: translateX(-idx * 280px)`, `transition: transform 460ms cubic-bezier(0.22,0.7,0.2,1)`. 카드 폭 258px.
- **카드**: 이미지 영역 `border-radius:18px`, `box-shadow:0 14px 32px rgba(40,30,90,0.12)`, hover `translateY(-6px)`, **`aspect-ratio`는 탭에 따라 `1/1` 또는 `9/16`**. 내부: 사진 + 어둠막 `linear-gradient(180deg, rgba(0,0,0,0) 48%, rgba(10,8,26,0.74) 100%)` + 제목 16px/700/1.45/`-0.015em` 흰색 2행 `text-shadow:0 1px 8px rgba(8,5,20,0.4)`. 아래 캡션 행(`margin-top:11px`, 12.5px `#57536B`): 좌 지역명 600, 우 모노 해상도 `#7D7897`.
- **도트** (`margin-top:32px`, 중앙): 흰 pill(`border-radius:999px`, 테두리 `1px solid #DFDCEC`, `padding:9px 14px`, `gap:9px`), 높이 6px. 활성 `width:20px; background:#7C5CFF`, 비활성 `width:6px; background:#DEDBEC`, `transition:all 220ms ease`.

### F. 성과 대시보드
- **Layout**: `max-width:1240px; padding:112px 44px 0`. 헤더: ANALYTICS 배지 → H2 "성과 대시보드" → "채널별 조회 수와 좋아요, 댓글, 저장·공유 반응을 한 화면에서 비교합니다."
- **패널**: `margin-top:48px`, 테두리 `1px solid #DFDCEC`, `border-radius:22px`, 배경 `#FFFFFF`, `box-shadow:0 10px 30px rgba(30,22,70,0.08)`, `overflow:hidden`.
  - 헤더: `padding:20px 26px`, 하단선 `1px solid #ECEAF4`. 좌 "SNS 채널 반응 분석" 14.5px/700/`-0.015em`, 우 기간 모노 11px `#7D7897` `2026.08.01 – 2026.08.31`.
  - **요약 카드 3개**: 3열 `gap:14px`, `padding:24px 26px 0`, 테두리 `1px solid #E1DDF0`, `border-radius:14px`, `padding:16px 20px`, 배경 `#F5F3FF` / `#EDF4FF` / `#FFF1F7`. 라벨 12px/600 `#6E6986`, 값 22px/700/`-0.02em` + `tabular-nums`. 총 조회 수 1,969,445 / 총 참여 수 153,133 / 평균 참여율 7.78%(`#5B3BE0`).
  - **본문 3열** `grid-template-columns:1.35fr 1.2fr 0.85fr`, `gap:18px`, `padding:20px 26px 26px`. 공통: 테두리 `1px solid #E6E3F1`, `border-radius:14px`, `box-shadow:0 2px 8px rgba(30,22,70,0.04)`.
    - 막대 차트: 제목 12.5px/600 `#6B6780` "홍보물별 조회 수 / 참여 수 비교". 영역 `min-height:200px`, `display:flex; align-items:flex-end; gap:9px`, 12개 값(%) `62,48,90,74,38,55,100,81,44,67,30,58`, 3번째마다 `#7C5CFF`(참여 수) 나머지 `#E1DEF0`(조회 수), `border-radius:5px 5px 0 0`. 범례 11.5px `#6E6986`.
    - 도넛 4개: 2×2 `gap:18px`, 각 100×100px `conic-gradient` + 중앙 58px 흰 원. 라벨 11.5px/600 `#6B6780`: 채널별 조회 수 / 채널별 좋아요 / 채널별 댓글 / 형식별 조회 수.
    - 지표 스택: 행 `padding:11px 16px`, 하단선 `1px solid #ECEAF4`, 가운데 정렬. 라벨 11.5px/600 `#6E6986` + 값 15px/700 + `tabular-nums`. 좋아요 104,281 / 댓글 12,940 / 저장 21,376 / 공유 14,536 / 팔로워 증가 +3,182 / 프로필 방문 48,715.
  - **상세 표**(토글, 기본 표시): 상단선 `1px solid #ECEAF4`, `padding:22px 26px 26px`. 제목 12.5px/600 `#6B6780` "채널별 상세". 그리드 `2fr repeat(5,1fr)`, 셀 `padding:11px 8px`, 하단선 `1px solid #EDEBF4`, 12.5px + `tabular-nums`. 헤더행 `#8F8BA1`/700, 본문행 `#3A3648`/500, 합계행 700. 첫 열 좌측, 나머지 우측 정렬.
    - 채널 / 조회 수 / 좋아요 / 댓글 / 공유 / 참여율
    - 인스타그램 · 812,406 · 48,920 · 5,841 · 6,204 · 7.51%
    - 유튜브 · 624,118 · 31,447 · 4,206 · 3,918 · 6.34%
    - 페이스북 · 341,690 · 15,832 · 1,974 · 2,806 · 5.98%
    - X · 191,231 · 8,082 · 919 · 1,608 · 5.55%
    - 합계 · 1,969,445 · 104,281 · 12,940 · 14,536 · 7.78%
  - 수치 정합성: 채널 행의 조회 수·좋아요·댓글·공유 합이 합계 행과 정확히 일치하고, 좋아요+댓글+저장+공유 = 153,133 = 총 참여 수, 153,133 / 1,969,445 = 7.78%. 실제 데이터로 교체할 때도 이 관계를 유지할 것.

### G. FAQ
- **Layout**: `max-width:760px; padding:130px 44px 0`. H2 "FAQ" 36px/800/`-0.035em` 중앙. 목록 `margin-top:48px`, 상단·항목 하단선 `1px solid #E4E1EF`.
- **행**: `padding:24px 4px`, `cursor:pointer`, `gap:16px`. 질문 15px/700/`-0.015em`, 캐럿 `▾` 13px `#57536B`(열림 `rotate(180deg)`, `transition:transform 220ms ease`). 답변 `padding:0 4px 26px`, 14px/1.85 `#5F5B72`, `max-width:600px`. 기본 첫 항목 열림.
- **콘텐츠(그대로 사용)**:
  1. "AI 사진 편집 기능이 있나요?" — "한국관광공사 오픈 API에서 받아온 원본 사진을 채널 규격에 맞게 자동으로 잘라내고 밝기와 색을 보정합니다. 인물이나 배경을 새로 만들어내는 생성 편집은 v1.0에서 지원 예정입니다."
  2. "만들어진 문구를 직접 수정할 수 있나요?" — "검수 단계에서 문구, 해시태그, 카드뉴스 문안을 모두 수정할 수 있습니다. 담당자가 승인하기 전에는 어떤 채널로도 배포되지 않습니다."
  3. "어떤 채널로 바로 배포되나요?" — "인스타그램, 유튜브, 페이스북, X를 지원하며 계정을 한 번 연결하면 이후에는 채널을 선택해 한 번에 내보낼 수 있습니다."
  4. "숏폼 영상은 얼마나 걸리나요?" — "카드뉴스 생성 후 대본과 자막, 음성을 이어 붙여 15초 분량 영상을 평균 2분 안에 완성합니다."

### H. Footer
- `margin-top:120px`, 배경 `rgba(255,255,255,0.5)`, 상단선 `1px solid #E4E1EF`. 내부 `max-width:1240px; padding:44px; display:flex; align-items:center; gap:16px`.
- 좌: 소형 마크 16×18px + `Prom`(#241E3A) / `Hub`(#6E4BFF) 13.5px/700, 간격 **11px**. 우: "한국관광공사 오픈 API 연동" 12.5px `#6B6780`.

## Screens / Views — 인증 (로그인 · 회원가입)

구현 파일: `PromHub Auth.dc.html` (소스) / `PromHub Auth (standalone).html` (단독 실행 확인용). 홈과 **별도 페이지**다. 모달이 아니다.

라우팅 흐름: 랜딩 `로그인`/`회원가입` → 이 페이지 → 로그인·가입 성공 → 홈(로그인 후). 페이지 내부 이동은 로그인 ↔ 비밀번호 찾기 ↔ 회원가입 01 ↔ 02.

### 공통 레이아웃 (좌 사진 / 우 폼 2단)
- 루트: `min-height:100vh; display:grid; grid-template-columns:1.05fr 1fr`. 페이지 배경 워시는 홈과 **동일한 4겹 radial-gradient**(위 Design Tokens 참조).
- **좌측 사진 패널**: `position:relative; overflow:hidden; background:#14121C; min-height:100vh`, 진입 `screenIn 520ms cubic-bezier(0.22,0.7,0.2,1) both`. 히어로와 **같은 4겹 레이어 구조**(사진 N장 크로스페이드 1600ms + 줌 7000ms → `rgba(12,9,26,0.62/0.5/0.88)` 세로 그라데이션 → `radial-gradient(58% 52% at 50% 46%, rgba(10,7,22,0.5), transparent 72%)` → 브랜드 틴트). 사진 배열·셔플·타이머는 히어로와 공유한다.
  - 내부 `padding:56px 60px 88px; display:flex; flex-direction:column`.
  - 상단 로고 락업: 흰 마크 34×38px(`drop-shadow(0 4px 18px rgba(8,5,20,0.45))`) + 워드마크 26px/700/`-0.03em`, 간격 14px. 전체가 홈 링크.
  - 스페이서(`flex:1`) → H2 "하나의 주제로 / 모든 채널을 채우다" 38px/1.24/800/`-0.04em`, `max-width:440px`, `riseIn 800ms` → 본문 15px/1.8 `rgba(255,255,255,0.92)`, `max-width:420px`, `margin-top:20px` → 요약 3줄(`margin-top:34px`, **세로** `flex-direction:column; gap:12px`, 6px `#C3B0FF` 원 + 13.5px).
  - 하단 바(`position:absolute; left:60px; right:60px; bottom:30px`): 좌 사진 캡션(모노 11.5px, `지역명 · 시간대`), 우 슬라이드 인디케이터 — 값은 랜딩과 동일.
- **우측 폼 패널**: `display:flex; align-items:center; justify-content:center; padding:72px 64px; min-height:100vh`. 폼 컬럼 `width:100%; max-width:412px`. 배경 없음(페이지 워시가 그대로 보임). 화면 교체 시 `panelIn 460ms cubic-bezier(0.22,0.7,0.2,1) both`.

### 폼 요소 (전 화면 공통)
- **라벨**: 12.5px/600 `#6E6986`, 입력과 `gap:7px`, 필드 그룹 간 `gap:16px`.
- **입력**: `height:48px; padding:0 15px; font-size:14px; color:#14121C; border-radius:12px; background:#FCFCFE; border:1px solid #DCD9EA`. 플레이스홀더 `#A9A5BC`. Focus `border:1px solid #7C5CFF; background:#FFFFFF; box-shadow:0 0 0 3px rgba(124,92,255,0.12)`, `transition:all 200ms ease`.
- **에러 상태**: 테두리 `#E39BBB`, 아래 메시지 12px/500 `#C0417B`. 해당 필드를 다시 입력하면 즉시 해제된다.
- **힌트**: 12px `#8F8BA1` (비밀번호 필드에만).
- **체크박스**: 18×18px, `border-radius:6px`; 꺼짐 `1px solid #DCD9EA`/`#FFFFFF`, 켜짐 `#6E4BFF` 면 + 흰 체크 SVG(`stroke-width:1.8`), `transition:all 180ms ease`. 라벨 전체가 클릭 영역.
- **Primary 버튼**: `width:100%; height:52px; border-radius:14px; background:linear-gradient(120deg,#7C5CFF,#9B6BFF)`, 흰 텍스트 15.5px/700, `box-shadow:0 14px 32px rgba(124,92,255,0.38)`. Hover `translateY(-2px)` + `0 18px 40px rgba(124,92,255,0.48)`.
- **Secondary 버튼**: `height:52px; border:1px solid #DFDCEC; background:#FFFFFF; color:#57536B; 15px/600; border-radius:14px`. Hover 테두리·글자 `#7C5CFF`.
- **하단 전환 링크 행**: `margin-top:24px; padding-top:22px; border-top:1px solid #E4E1EF`, 중앙 정렬, 13.5px `#6B6780` + 링크 700 `#5B3BE0`.

### 1. 로그인
- H1 "로그인" 27px/800/`-0.03em` `#191527` → 본문 "기관 담당자 계정으로 접속하세요." 14.5px/1.75 `#5F5B72`.
- 필드 2개(`margin-top:26px`): 이메일(`name@organization.go.kr`), 비밀번호(`비밀번호 입력`).
- 옵션 행(`margin-top:16px`): 좌 `로그인 상태 유지` 체크박스(기본 켜짐) + 13px `#57536B`, 우 `비밀번호 찾기` 링크 13px/600 `#6B6780`(hover `#6E4BFF`).
- Primary `로그인`(`margin-top:26px`) → 하단 "아직 계정이 없으신가요? **회원가입**".

### 2. 로그인 에러
- 제목 아래 **에러 배너**(`margin-top:22px; padding:13px 15px; border:1px solid #F3C6D9; border-radius:12px; background:#FFF1F7`): 16px 경고 아이콘(`#C0417B`) + 13px/1.65/500 `#B02F6B` "이메일 또는 비밀번호가 일치하지 않습니다. 5회 연속 실패하면 계정이 잠깁니다."
- 동시에 비밀번호 필드가 에러 상태 + "비밀번호가 올바르지 않습니다."
- 빈 필드로 제출하면 배너 없이 필드 에러만("이메일을 입력하세요." / "비밀번호를 입력하세요."). 실제 구현에서는 서버 응답 기준으로 분기한다.

### 3. 비밀번호 찾기
- 상단 뒤로가기 링크: 좌향 캐럿 14px + "로그인으로 돌아가기" 13px/600 `#6B6780`.
- H1 "비밀번호 찾기"(`margin-top:20px`) → "가입한 이메일로 재설정 링크를 보내드립니다."
- 이메일 필드 1개 → Primary `재설정 링크 보내기`(`margin-top:24px`). 빈 값이면 "가입한 이메일을 입력하세요."

### 4. 메일 발송 완료
- 중앙 정렬. 56×56px 아이콘 타일(`border-radius:18px; background:#F1EEFF; border:1px solid #DFDCEC`) + 26px 봉투 SVG(`#5B3BE0`).
- H1 "메일을 보냈습니다" 25px/800(`margin-top:24px`) → 본문 `max-width:320px`, 14.5px/1.8: "**{이메일}** 으로 재설정 링크를 보냈습니다. 링크는 30분간 유효합니다." (이메일만 700 `#241E3A`)
- Secondary `로그인으로 돌아가기`.

### 5. 회원가입 01 — 계정 정보
- H1 "회원가입" → 본문 "기관 이메일로 계정을 만드세요."
- **단계 인디케이터**(`margin-top:24px; display:flex; gap:10px`): 2칸, 각 `flex:1`. 위 3px 바(`border-radius:999px`, 활성 `#7C5CFF` / 비활성 `#E1DEF0`, `transition:background 260ms ease`) + 아래 행(모노 번호 11.5px/700/`0.08em` + 라벨 12.5px/600). 활성 번호 `#5B3BE0`·라벨 `#241E3A`, 비활성 둘 다 `#A9A5BC`. 라벨: `01 계정 정보`, `02 담당 정보`.
- 필드 4개: 이메일 / 비밀번호(플레이스홀더 "8자 이상, 영문·숫자 조합", 힌트 "영문과 숫자를 포함해 8자 이상 입력하세요.") / 비밀번호 확인 / 담당자명.
- Primary `다음` → 하단 "이미 계정이 있으신가요? **로그인**".
- 검증: 이메일 빈 값 "이메일을 입력하세요." · 비밀번호 8자 미만 "비밀번호는 8자 이상이어야 합니다." · 불일치 "비밀번호가 일치하지 않습니다."(확인 필드) · 이름 빈 값 "담당자명을 입력하세요." 전부 통과해야 02로 넘어간다.

### 6. 회원가입 02 — 담당 정보
- 본문 "소속과 담당 지역을 알려주세요. 홍보물 추천에 사용됩니다." 단계 인디케이터 2번째 칸 활성.
- 필드 3개: 소속 기관("예) 진주시청 관광진흥과") / 연락처(`type="tel"`, "010-0000-0000") / 담당 지역("예) 경상남도 진주시"). 담당 지역은 실제 구현에서 시도·시군구 셀렉트로 대체 가능.
- **약관 박스**(`margin-top:20px; padding:16px 18px; border:1px solid #E1DDF0; border-radius:14px; background:#F5F3FF`): 체크박스 + 13px/1.7 `#3A3648` "이용약관 및 개인정보 처리방침에 동의합니다." + `(필수)` 700 `#C0417B`. 아래 `padding-left:28px`에 링크 2개 12.5px/600 `#6B6780`(이용약관 보기 / 개인정보 처리방침 보기). 미동의 시 같은 들여쓰기로 에러 "이용약관에 동의해야 가입할 수 있습니다."
- 버튼 행(`margin-top:26px; display:flex; gap:10px`): Secondary `이전`(`padding:0 22px`) + Primary `가입 완료`(`flex:1`).
- 마케팅 수신 동의는 이번 범위에서 제외했다.

### 7. 가입 완료
- 중앙 정렬. 56×56px 타일(`background:#EFEAFF; border:1px solid #C9BCFF`) + 26px 체크 원 SVG(`#5B3BE0`).
- H1 "가입이 완료되었습니다" 25px/800 → 본문 `max-width:330px`: "이제 홍보물을 만들 수 있습니다. 첫 홍보물은 주제만 입력하면 문구부터 숏폼까지 한 번에 완성됩니다."
- Primary `홈으로 이동` → 로그인 후 홈.

### 인증 화면 상태
- `screen`: `login | login-error | forgot | sent | signup1 | signup2 | done`. 프로토타입 prop `initialScreen`(기본 `login`).
- `email, pw, pw2, name, org, tel, region`: 입력값. `keep`(로그인 상태 유지, 기본 true), `agree`(약관, 기본 false).
- `errors`: 필드키 → 메시지 맵. `banner`: 로그인 실패 배너 문구.
- 우하단 `STATES` 스위처는 **디자인 확인용 도구다. 구현에 옮기지 않는다**(프로토타입 prop `showStateSwitcher`).
- 지원 로그인 방식은 **이메일 + 비밀번호만**이다. 소셜·SSO 버튼은 시안에 없다.
- `prefers-reduced-motion: reduce`에서는 `screenIn`·`riseIn`·`panelIn`을 끄고 최종 상태로 표시한다.

## 화면 전환 (반드시 반영)
로그인/로그아웃으로 화면이 갈릴 때 **즉시 교체하지 않고 부드럽게 넘어가야 한다.** 프로토타입은 다음 두 키프레임으로 처리했고, 같은 값을 그대로 옮기면 된다.

```css
@keyframes screenIn {
  from { opacity: 0; transform: scale(1.012); }
  to   { opacity: 1; transform: none; }
}
@keyframes barDrop {
  from { opacity: 0; transform: translateY(-100%); }
  to   { opacity: 1; transform: none; }
}
@keyframes riseIn {
  from { opacity: 0; transform: translateY(14px); }
  to   { opacity: 1; transform: none; }
}
@keyframes panelIn {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: none; }
}
```

적용 위치와 값:

| 대상 | 애니메이션 |
|---|---|
| 랜딩 화면 루트 | `screenIn 520ms cubic-bezier(0.22,0.7,0.2,1) both` |
| 로그인 후 상단 바 | `barDrop 420ms cubic-bezier(0.22,0.7,0.2,1) both` |
| 로그인 후 히어로 | `screenIn 560ms cubic-bezier(0.22,0.7,0.2,1) both` |
| 두 화면의 H1 | `riseIn 800ms cubic-bezier(0.22,0.7,0.2,1) both` |
| 인증 페이지 좌측 사진 패널 | `screenIn 520ms cubic-bezier(0.22,0.7,0.2,1) both` |
| 인증 폼 패널 (화면 교체 시) | `panelIn 460ms cubic-bezier(0.22,0.7,0.2,1) both` |

동작 규칙:
- 이징은 전 구간 `cubic-bezier(0.22,0.7,0.2,1)`로 통일한다. 다른 이징을 섞으면 화면마다 속도감이 달라진다.
- `screenIn`은 `scale(1.012)`에서 시작해 아주 약하게 축소되며 자리를 잡는다. 값을 키우면 페이지가 튀어 보이므로 1.01~1.015 범위를 넘기지 말 것.
- 상단 바는 히어로보다 먼저(420ms) 끝나고 히어로가 뒤이어(560ms) 안착해, 바가 내려온 뒤 본문이 채워지는 순서로 읽힌다. 두 요소를 같은 길이로 맞추면 이 위계가 사라진다.
- H1은 화면 진입 애니메이션과 겹쳐 돌면서 한 단 늦게 올라온다(800ms). 별도 지연(`animation-delay`)은 주지 않는다.
- 조건부 렌더링으로 화면을 교체하는 구조이므로, 프레임워크에서도 **상태가 바뀔 때 해당 트리가 새로 마운트되어야 애니메이션이 재생된다**. React라면 두 화면 루트에 서로 다른 `key`를 주거나 조건부 렌더로 분기한다. 트랜지션 라이브러리(예: framer-motion)를 쓸 경우 나가는 화면에 `opacity 1→0` 220ms를 추가하면 더 매끄럽다(프로토타입에는 없음).
- 사진 슬라이드 전환(크로스페이드 1600ms + 줌 7000ms)은 화면 전환과 독립적으로 계속 돈다. 화면이 바뀌어도 타이머를 리셋하지 않는다.
- `prefers-reduced-motion: reduce` 환경에서는 세 키프레임 모두 끄고 최종 상태로 즉시 표시할 것.

## Interactions & Behavior
- **로그인 상태 분기**: 로그인 전에는 랜딩만, 로그인 후에는 상단 바 + 홈 전체가 렌더된다. 프로토타입은 랜딩의 `로그인` 버튼과 상단 바의 `로그아웃` 버튼으로 상태를 토글한다(초기값은 `loggedIn` prop, 기본 `false`). 실제 구현에서는 인증 세션을 기준으로 판단한다.
- **히어로 사진 슬라이드**: 기본 6초 간격 자동 전환(3~12초 조절 가능). 순서는 **완전 무작위** — 마운트 시 한 번 셔플(Fisher–Yates)해 그 순서로 계속 순환하며, 셔플 결과는 리렌더에도 유지되어야 한다(`useRef`/`useMemo([])` 상당). 장수는 배열 길이에 따라 자동. 인디케이터 클릭 시 즉시 이동(타이머는 계속 동작).
- **갤러리 탭**: `카드뉴스 1:1` / `숏폼 9:16` 전환. 전환 시 캐러셀 인덱스를 0으로 리셋. 한 화면에는 같은 비율만 놓이므로 카드 높이가 정렬된다.
- **캐러셀 페이징**: 한 화면 4장 기준. `maxIdx = max(0, 항목수 - 4)`, 인덱스는 `0 ~ maxIdx` 클램프. 트랙 이동 `-idx * 280px`, 도트 개수 `maxIdx + 1`. 이전/다음·도트·트랙이 모두 같은 값을 쓴다. 자동 재생은 옵션(기본 꺼짐, 3.8초).
- **FAQ**: 단일 아코디언 — 열린 항목을 다시 누르면 모두 닫힘(`-1`). 기본 첫 항목 열림.
- **대시보드 상세 표**: 표시/숨김 토글(기본 표시).
- **Hover**: 로그아웃(테두리·글자 `#7C5CFF`), 히어로 CTA(상승 + 그림자 강화 / 배경 밝아짐), 기능 카드(상승 + 그림자), 캐러셀 화살표·갤러리 카드, 링크 `a:hover` `#4B2FD6`. 지속 200~260ms.
- **버튼 줄바꿈 방지**: 히어로·랜딩 CTA와 탭 버튼은 한글 텍스트가 딱 맞아떨어지는 폭이라 폰트 폴백 시 두 줄로 잘린다. 모두 `white-space:nowrap`을 유지하고, 버튼 행에는 `flex-wrap:wrap`을 둔다.
- **반응형**: 아래 "반응형" 절에 확정 규칙이 있다.

## 반응형 (확정)

시안 파일: `PromHub Responsive.dc.html` / `PromHub Responsive (standalone).html`. 모바일 390px과 태블릿 834px 두 폭에서 전 섹션을 접은 결과다. 상단 탭으로 폭을 바꿔 비교할 수 있다.

### 브레이크포인트
| 이름 | 범위 | 컨테이너 | 좌우 패딩 |
|---|---|---|---|
| 모바일 | ~ 699px | 100% | 20px |
| 태블릿 | 700 ~ 1023px | 100% | 32px |
| 데스크톱 | 1024px ~ | max-width 1240px | 44px |

경계는 **700px과 1024px** 두 곳이다. 700px 미만이 모바일 규칙, 1024px 이상이 기존 데스크톱 시안 그대로다.

### 폭에 따라 바뀌는 값
| 항목 | 모바일 (~699) | 태블릿 (700~1023) | 데스크톱 (1024~) |
|---|---|---|---|
| H1 (랜딩·히어로) | 38 / 1.2 | 46 / 1.2 | 64 / 1.18 |
| 섹션 H2 | 26 | 31 | 36 |
| 스텝 H3 | 20 | 23 | 27 |
| 랜딩 워드마크 | 25 | 30 | 34 |
| 섹션 상하 패딩 | 36px 20px | 44px 32px | 104~130px 44px |
| 히어로 높이 | 420px | 460px | 680px |
| 랜딩 패딩 | 48px 20px | 60px 44px | 120px 44px |
| CTA 버튼 배치 | `flex-direction:column`, 각 100%, `max-width:340px` | `row`, 각 `flex:1` | `row`, 콘텐츠 폭 |
| 기능 카드 | 1열 | 2열 (`1fr 1fr`) | 3열 |
| 대시보드 요약 카드 | 1열 | 3열 | 3열 |
| 갤러리 카드 폭 | `(vw - 40 - 14) / 1.6` ≈ 210px | 244px | 258px |

본문 크기는 줄이지 않는다(섹션 본문 14.5px, 카드 본문 13.5~14px 유지). 로고 마크, 입력 높이 48px, 버튼 높이 52px, 반경, 그림자는 전 폭 동일하다.

### 섹션별 재배치 규칙
- **랜딩**: 세로 중앙 정렬 유지. 요약 3줄은 가로 배치를 버리고 `flex-direction:column; gap:11px`, 좌측 정렬 텍스트 + 중앙 정렬 블록. 슬라이드 인디케이터는 하단 **중앙**으로 옮기고 사진 캡션은 모바일에서 숨긴다(태블릿부터 표시).
- **상단 바**: 높이 66px → **58px**, 패딩 20px. 메뉴 5개를 **햄버거(34×34px, `border-radius:10px`, 1px `#DFDCEC` 테두리, 15×1.6px 바 2개, `gap:4px`)**로 접는다. 열면 전체 폭 시트로 5개 메뉴 + 로그아웃을 세로 나열(항목 높이 최소 48px). 태블릿에서는 홈·워크스페이스·성과 3개만 노출하고 나머지는 햄버거에 남긴다. 계정 칩은 이름을 떼고 **26px 아바타 원만** 남긴다.
- **히어로**: 로고 락업 없음(데스크톱과 동일). 패딩 `36px 20px 56px`.
- **워크플로 01~04**: 2열 그리드를 **1열 스택**으로 접고 순서는 항상 `번호 라인 → 제목 → 본문 → 시각`(좌우 교차 배치 없음). 스텝 간 간격 40px. 02·03 시각의 `aspect-ratio`는 16/10 유지, 04 배포 다이어그램은 **16/11**로 살짝 높이고 중앙 로고 타일 104 → 86px, 채널 원 52 → 44px, 위치는 `left 10%/68%`·`top 18%/60%`로 좁힌다.
- **갤러리**: 좌우 화살표를 숨기고 **터치 스와이프 + peek**로 바꾼다(다음 카드가 약 0.6장 보이는 폭). 트랙 `gap:14px`, 좌우 패딩은 섹션 패딩과 같게 두어 첫 카드가 정렬된다. 도트 pill은 유지. 형식 탭은 그대로.
- **대시보드**: 본문 3열(`1.35fr 1.2fr 0.85fr`)을 **세로 스택**으로 — 막대 차트(높이 150px) → 도넛 2×2(각 84px, 중앙 흰 원 48px) → 지표 스택 6행 순서. 채널별 상세 표는 **`overflow-x:auto` + `min-width:520px`** 로 좌우 스크롤하고, 표 아래에 "← 좌우로 스크롤" 힌트(모노 10.5px `#A9A5BC`)를 둔다. 열 폭 `1.6fr repeat(5,1fr)`.
- **FAQ**: 컨테이너 760px 대신 100%. 행 패딩 `20px 2px`, 질문 14.5px.
- **푸터**: 가로 1행을 **세로 중앙 정렬**로 바꾼다(로고 → 문구, `gap:12px`, 패딩 `26px 20px`).
- **인증 페이지**: 좌측 사진 패널을 **높이 148px 상단 배너**로 축약한다 — 같은 사진 레이어 + `linear-gradient(180deg, rgba(12,9,26,0.6), rgba(12,9,26,0.72))`, 안에 로고 락업(26×29 마크 + 21px 워드마크)과 한 줄 태그라인 "하나의 주제로 모든 채널을 채우다" 13.5px만 남긴다. 슬라이드 전환은 계속 돈다. 폼은 그 아래 1단(`padding:28px 20px 32px`, 태블릿 `36px 44px 40px`). 필드·버튼 크기는 데스크톱과 동일. 회원가입 단계 인디케이터도 그대로 2칸을 유지한다.

### 주의
- 히어로·랜딩 CTA는 모바일에서 세로로 쌓이므로 `white-space:nowrap`을 유지해도 잘리지 않는다. 폭을 `max-width:340px`로 묶어 버튼이 화면 폭 전체로 늘어나지 않게 한다.
- 대시보드 표를 `font-size`로 줄여 억지로 맞추지 말 것. 12.5px + 좌우 스크롤이 확정 규칙이다.
- 갤러리 카드 폭은 고정값이 아니라 화면 폭에서 계산한다(위 표의 식). 1:1과 9:16 모두 같은 폭을 쓰고 높이만 비율로 달라진다.

## State Management
- `loggedIn: boolean` — 랜딩/홈 분기. 프로토타입은 `null`(미지정) → prop 기본값 `false`.
- `slide: number` — 히어로 현재 사진 인덱스. 타이머로 증가, `length`로 모듈러. 셔플 순서는 마운트 1회 계산값.
- `tab: number` — 갤러리 형식 탭(0 = 카드뉴스, 1 = 숏폼).
- `idx: number` — 캐러셀 인덱스. `0 ~ maxIdx` 클램프.
- `openFaq: number` — 열린 FAQ 인덱스, 닫힘 `-1`. 초기값 `0`.

옵션 값(프로토타입 props):
- `loggedIn` (기본 false) — 초기 로그인 상태
- `heroIntervalSec` (기본 6, 3~12) — 히어로 전환 간격
- `showDashboardTable` (기본 true) — 상세 표 표시
- `autoplayCarousel` (기본 false) — 캐러셀 자동 재생

**데이터 요구사항** (전부 현재 하드코딩):
- 히어로 사진: `{ imageUrl, 지역명, 시간대 }[]` — 무작위 순서, 캡션 `지역명 · 시간대`
- 갤러리: `{ thumbnailUrl, 형식(카드뉴스|숏폼), 제목 2행, 지역명, 해상도, 피드 링크 }[]`
- 대시보드: 기간, 조회/참여 합계와 참여율, 홍보물별 조회·참여 시리즈, 채널별 조회·좋아요·댓글 분포, 형식별 조회 분포, 반응 지표 6종, 채널별 상세 행
- 계정: 표시 이름, 이니셜(아바타)

## Design Tokens

**색상 — 브랜드/액센트**
- 로고·주요 액센트 `#6E4BFF` / 진한 보라 `#5B3BE0`, `#4B37D6`, `#3E2BC0` / 밝은 보라 `#7C5CFF`, `#9B6BFF`, `#B7A5FF`, `#C3B0FF` / 링크 hover `#4B2FD6`
- 하늘 `#5AA9FF`, 텍스트용 파랑 `#2B6BC4`, `#2A6BC0`, 아이콘 파랑 `#3E7FD8`
- 분홍 `#FF7FB0`, `#FFC4DC`, 텍스트용 분홍 `#C0417B`, `#B02F6B`
- 다크 잉크 `#191527`, `#241E3A`, 히어로 베이스 `#14121C`
- SNS 브랜드색(참고): 인스타그램 `#E1306C`, 유튜브 `#FF0000`, 페이스북 `#1877F2`, X `#0F1419`

**색상 — 중립/텍스트**
- 본문 강조 `#14121C`, 헤딩 `#191527`, 표 본문 `#3A3648`
- 본문 보조 `#5F5B72`, 카드 본문 `#57536B`, 라벨 `#6B6780`, `#6E6986`, 메뉴 비활성 `#78748A`, 모노 메타 `#7D7897`
- 배경 `#FFFFFF`, `#FBFAFF`, `#FCFCFE`
- 파스텔 면: `#F5F3FF`, `#F1EEFF`, `#EFEAFF`, `#EDF4FF`, `#E8F1FF`, `#FFF1F7`, `#FFEBF3`, `#F5F5F9`
- 헤어라인: `#DFDCEC`(카드·패널 기본), `#E6E3F1`(대시보드 내부), `#E1DDF0`(요약 카드), `#DCD9EA`(입력), `#E4E1EF`(FAQ·푸터), `#ECEAF4`·`#EDEBF4`(표·행), `#F0EFF6`(상단 바), `#C9BCFF`(섹션 배지), `#E1DEF0`·`#DEDBEC`(차트·도트)
- 어둠막: `rgba(12,9,26,0.5~0.88)`, `rgba(10,8,26,0.74)`, 텍스트 그림자 `rgba(8,5,20,0.4~0.75)`

**페이지 배경 워시** (로그인 후 전체 페이지, `background-image` 4겹):
```
radial-gradient(120% 62% at 4% -6%, #E9E2FF 0%, rgba(233,226,255,0) 58%),
radial-gradient(110% 58% at 98% -4%, #FFE4EF 0%, rgba(255,228,239,0) 56%),
radial-gradient(90% 46% at 50% 8%, #EAF1FF 0%, rgba(234,241,255,0) 62%),
radial-gradient(140% 40% at 50% 104%, #F3EEFF 0%, rgba(243,238,255,0) 60%)
```
그 위 섹션은 반투명 흰색(`rgba(255,255,255,0.5~0.55)`)만 얹어 워시가 페이지 전체로 이어지게 한다.

**타이포그래피** — Pretendard. 스택: `'Pretendard','Pretendard Variable',-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif`, `font-feature-settings:'ss01','tnum'`, 기본 `line-height:1.6`. 모노 라벨 `ui-monospace, Menlo, monospace`. 숫자에 `font-variant-numeric:tabular-nums`.
| 용도 | size / weight / line-height / letter-spacing |
|---|---|
| H1 | 64 / 800 / 1.18 / -0.045em |
| 랜딩 워드마크 | 34 / 700 / — / -0.03em |
| 섹션 H2 | 36 / 800 / — / -0.035em |
| 스텝 H3 | 27 / 800 / — / -0.03em |
| 카드 H4 | 19 / 800 / 1.45 / -0.025em |
| 상단 바 워드마크 | 17 / 700 / — / -0.02em |
| 히어로 본문 | 16 / 400 / 1.8 / — |
| CTA | 16 / 600~700 |
| 섹션 본문 | 15.5 / 400 / 1.8 / — |
| 스텝 본문 | 14.5 / 400 / 1.8 / — |
| 상단 메뉴 | 14 / 500 |
| 카드 본문 | 14 / 400 / 1.75 / — |
| FAQ 질문 | 15 / 700 / — / -0.015em |
| FAQ 답변 | 14 / 400 / 1.85 / — |
| 갤러리 카드 제목 | 16 / 700 / 1.45 / -0.015em |
| 지표 값 | 15 / 700 / — / -0.01em |
| 요약 값 | 22 / 700 / — / -0.02em |
| 탭 버튼 | 13.5 / 600 |
| 칩·라벨 | 12 / 600 |
| 섹션 배지(모노) | 12 / 700 / letter-spacing 0.14em |
| 스텝 번호(모노) | 13 / 700 / letter-spacing 0.08em |
| 모노 메타 | 11~11.5 / letter-spacing 0.06~0.1em |

**간격** — 컨테이너 `max-width:1240px`(FAQ 760px), 좌우 패딩 44px. 섹션 상단 104~130px, 블록 간 18~28px, 그리드 gap 14/18/20/22/64px.

**반경** — 9(탭) / 10(바 버튼) / 12(입력·아이콘 타일·캐러셀 버튼) / 14(CTA·대시보드 카드) / 18(스텝 시각·갤러리 카드) / 20(기능 카드) / 22(대시보드 패널) / 26(다이어그램 중앙) / 999px(칩·pill·도트·배지).

**그림자**
- 카드 기본 `0 4px 14px rgba(30,22,70,0.06)`, hover `0 18px 40px rgba(30,22,70,0.08)`
- 01 폼 카드 `0 8px 24px rgba(30,22,70,0.07)`
- 대시보드 패널 `0 10px 30px rgba(30,22,70,0.08)`, 내부 카드 `0 2px 8px rgba(30,22,70,0.04)`
- 갤러리 카드 `0 14px 32px rgba(40,30,90,0.12)`
- CTA `0 16px 38px rgba(124,92,255,0.48)` → hover `0 20px 46px rgba(124,92,255,0.56)`
- 다이어그램 중앙 `0 16px 34px rgba(60,40,140,0.12)`, 채널 원 `0 6px 16px rgba(60,40,140,0.09)`
- 랜딩 로고 마크 `drop-shadow(0 4px 18px rgba(8,5,20,0.45))`

**모션 요약** — 이징 `cubic-bezier(0.22,0.7,0.2,1)`(화면 전환·진입·캐러셀), `ease`(그 외). 지속: hover 200~260ms, 캐럿·도트 220ms, 상단 바 진입 420ms, 캐러셀 460ms, 화면 전환 520~560ms, H1 진입 800ms, 히어로 인디케이터 400ms, 사진 크로스페이드 1600ms, 사진 줌 7000ms.

## Assets

### 로고 (확정)
`assets/`에 SVG로 들어 있다. 100×112 뷰박스, 단색 `#6E4BFF`.
- `promhub-mark.svg` — 기본 마크. P의 기둥(폭 17)과 볼(링 36) 안 카운터(36×36, r8)에 진행 토막 두 개(14 + 7)와 앉은 사람(머리 r6.5 + 어깨)이 들어간다. 24px 이상에서 사용.
- `promhub-mark-small.svg` — 소형 전용. 진행 토막을 생략하고 머리를 r8로 키워 20px 이하(푸터·파비콘)에서도 형태가 유지된다.
- `promhub-mark-white.svg` — 화이트 마크. 랜딩·히어로 등 다크 배경에 쓰며 카운터만 배경 톤(`#14121C`)으로 뚫려 있다.
- `promhub-mark-mono.svg` — `fill="currentColor"`. 1색 인쇄·임의 색 지정용.
- 워드마크는 이미지가 아니라 텍스트로 조판한다: `Prom` = `#241E3A`(다크 배경에서는 `#FFFFFF`), `Hub` = `#6E4BFF`(다크 배경에서는 `#C3B0FF`), weight 700, `letter-spacing:-0.02em~-0.03em`. 간격은 상단 바 12px / 푸터 11px / 랜딩 14px.
### 아이콘 · OG 이미지 (확정)
`assets/`에 PNG로 들어 있다. 아이콘 타일은 **모서리 반경 = 변의 22%**, 배경 `linear-gradient(135deg,#7C5CFF,#5B3BE0)`, 흰 마크를 중앙에 두고 카운터만 `#6B4CE8`로 뚫는다.
- `favicon-16.png`, `favicon-32.png` — 소형 변형 마크(진행 토막 생략, 머리 r8), 여백 13%.
- `apple-touch-icon-180.png` — 기본 마크, 여백 20%.
- `app-icon-512.png` — 기본 마크, 여백 20%. 앱 스토어·PWA 매니페스트용.
- `app-icon-512-light.png` — 흰 배경 + 보라 마크. 문서·라이트 배경용.
- `og-image.png` — 1200×630. 소스: `PromHub OG.dc.html`. **실제 배포 결과물을 보여주는 구성**이다.
  - 배경: `linear-gradient(118deg,#241C46,#3A2A6E 42%,#5B3FA8 74%,#8A5EA8)` + `radial-gradient(70% 80% at 88% 42%, rgba(255,127,176,0.24), transparent 66%)` + `radial-gradient(60% 70% at 6% 8%, rgba(124,92,255,0.32), transparent 62%)` + `linear-gradient(180deg, rgba(12,9,26,0.28), rgba(12,9,26,0.5))`.
  - 레이아웃 `display:grid; grid-template-columns:1fr 566px`. 좌측 `padding:66px 0 66px 72px`: 로고 락업(42×47 마크 + 33px 워드마크) → H1 58px/1.16/800/`-0.045em` → 본문 19px/1.68 "관광 데이터를 넣으면 카드뉴스와 숏폼이 함께 나옵니다." → 글래스 pill 3개(15px/600, `padding:9px 16px`, `border:1px solid rgba(255,255,255,0.26)`, `background:rgba(255,255,255,0.12)`, `backdrop-filter:blur(8px)`): 한국관광공사 오픈 API / 문구 · 해시태그 자동 / 검수 후 배포.
  - 우측: **카드뉴스 1:1 목업** 300×300(`left:6px; top:96px; rotate(-4deg); border-radius:24px`, 하단 어둠막 + 제목 21px/700 2행 + 해시태그 13.5px)과 **숏폼 9:16 목업** 238×423(`right:58px; top:34px; rotate(3.5deg); border-radius:26px`, 중앙 56px 재생 버튼, 제목 19px/700 2행, 3px 진행바 46%, `00:07 / 00:15`)을 겹쳐 놓는다. 각 목업 좌상단에 흰 pill 형식 배지(모노 11px/700/`0.1em` `#3E2BC0`) `1:1` `9:16`. 그림자 `0 30px 62px` / `0 34px 70px rgba(8,5,26,0.5~0.55)`.
  - 우하단 흰 캡슐(`right:34px; bottom:64px; border-radius:18px; padding:12px 16px`): SNS 아이콘 4개 30px(`border-radius:9px`) + "4개 채널 동시 배포" 14px/700.
  - 목업 이미지와 SNS 아이콘은 플레이스홀더다. 실제 생성 결과물 사진과 공식 브랜드 애셋으로 교체하면 그대로 완성된다.
- 마스크 가능 아이콘(Android maskable), 파비콘 `.ico` 합본은 필요 시 위 PNG에서 생성한다.

### 교체가 필요한 플레이스홀더
1. 히어로 사진 N장 — 한국관광공사 오픈 API 사진(무작위), 랜딩은 `100vh`·홈은 `680px` 전폭을 `cover`로 채움. 캡션용 지역명·시간대 메타 필요.
2. 갤러리 썸네일 — 카드뉴스 1:1(1024×1024), 숏폼 9:16(1080×1920).
3. 워크플로 02·03 — 실제 제작/검수 화면 스크린샷, 16:10.
4. 배포 다이어그램의 SNS 아이콘 4종 — 공식 브랜드 애셋.
5. 기능 카드 아이콘 3종은 CSS 도형 — 코드베이스 아이콘 세트로 교체 권장.

폰트만 외부 의존: Pretendard v1.3.9 (jsDelivr CDN). 셀프호스팅 가능.

## Files
- `PromHub Home v2D.dc.html` — 확정 시안 소스. **이 파일이 유일한 구현 기준이다.**
- `PromHub Home v2D (standalone).html` — 단독 실행본(약 21MB). 브라우저로 열어 로그인 전환과 모든 인터랙션을 눈으로 확인하는 용도이며, **파일 내용은 읽지 않는다**(대부분이 인라인된 프로토타입 런타임이라 구현에 참고할 정보가 없다).
- `PromHub Auth.dc.html` — 인증 화면(로그인·회원가입) 시안 소스.
- `PromHub Auth (standalone).html` — 인증 화면 단독 실행본(약 21MB). 브라우저로 열어 7개 상태와 검증 동작을 확인하는 용도이며, **파일 내용은 읽지 않는다**.
- `PromHub OG.dc.html` — OG 이미지 소스(1200×630). 수치를 바꾸고 다시 캡처해 갱신한다.
- `PromHub Responsive.dc.html` — 모바일 390 / 태블릿 834 반응형 시안 소스.
- `PromHub Responsive (standalone).html` — 반응형 시안 단독 실행본(약 21MB). **파일 내용은 읽지 않는다**.
- `assets/favicon-16.png`, `favicon-32.png`, `apple-touch-icon-180.png`, `app-icon-512.png`, `app-icon-512-light.png`, `og-image.png` — 아이콘·OG 애셋.
- `support.js` — 프로토타입 런타임. `.dc.html`을 브라우저에서 직접 열 때만 필요하며 **이식 대상이 아니다**.
- `assets/promhub-mark.svg` — 기본 마크(보라 `#6E4BFF`, 24px 이상).
- `assets/promhub-mark-white.svg` — 다크 배경용 화이트 마크.
- `assets/promhub-mark-small.svg` — 20px 이하 소형 전용.
- `assets/promhub-mark-mono.svg` — `currentColor` 1색 버전.
- `screenshots/01-state.png` — 로그인 전 랜딩 화면.
- `screenshots/01~07-auth-state.png` — 인증 페이지 7개 상태(로그인 → 로그인 에러 → 비밀번호 찾기 → 메일 발송 → 가입 01 → 가입 02(검증 에러 포함) → 가입 완료).
- `screenshots/02~09-state.png` — 로그인 후 홈을 위에서 아래로 훑은 캡처. 브라우저 뷰포트 폭(약 911px) 기준이라 1240px 기준 최종 비율과는 다를 수 있다. 정확한 값은 위 명세와 standalone 파일을 기준으로 할 것.
