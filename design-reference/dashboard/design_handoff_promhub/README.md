# Handoff: PromHub 워크스페이스 / 성과 대시보드 가시성 개선

## 사용 방법 (VS Code + Claude Code)

1. **zip 풀기** — 작업할 폴더에 압축을 풉니다.
   ```
   unzip design_handoff_promhub.zip
   ```
2. **디자인 먼저 눈으로 확인** — `PromHub 워크스페이스.dc.html`을 브라우저로 열어 정렬·캐러셀·차트 호버·모달·검색을 직접 눌러 봅니다. 문서보다 실제 동작이 정확합니다.
3. **VS Code로 폴더 열기**
   ```
   code design_handoff_promhub
   ```
   기존 프로젝트에 구현할 경우: 이 폴더를 프로젝트 안(예: `docs/design_handoff_promhub/`)으로 복사한 뒤 프로젝트 루트를 엽니다.
4. **터미널에서 Claude Code 실행**
   ```
   claude
   ```
5. **첫 프롬프트** — 아래를 그대로 붙여 넣습니다.
   ```
   docs/design_handoff_promhub/README.md 를 먼저 읽어라.
   같은 폴더의 PromHub 워크스페이스.dc.html 은 디자인 레퍼런스다(그대로 복사하지 말 것).
   이 프로젝트의 기존 프레임워크·컴포넌트·스타일 규약으로 재구현한다.
   순서: (1) 사이드바 + 헤더 셸, (2) 대시보드 화면, (3) 성과 화면, (4) 사진첩 모달, (5) 상세 모달.
   각 단계마다 멈추고 확인받아라. 데이터는 더미로 시작하고 API 연동은 마지막에 한다.
   ```
6. **단계별로 진행** — 한 번에 전부 만들게 하지 말고 위 5단계로 끊어 진행합니다. 각 단계 후 README의 해당 섹션과 대조해 색상·간격·폰트 크기를 확인합니다.
7. **교체해야 할 자리표시자**
   - `photos/p0~p5.png` → 실제 홍보물 이미지
   - `image-slot.js` → `<img>` 또는 프레임워크 이미지 컴포넌트
   - 채널 링크 `jeonju_official` → 실제 계정 핸들 / 게시물 퍼머링크
   - 더미 수치(조회수·좋아요·구독자) → 실제 API
8. **`support.js`는 이식하지 마십시오.** 프로토타입 전용 런타임입니다. 프롬프트에 "support.js는 무시하라"고 명시하면 안전합니다.

## Overview
PromHub는 하나의 관광 콘텐츠로 AI가 문구·카드뉴스·숏폼 홍보물을 만들고, SNS 채널에 배포한 뒤 성과를 한곳에서 보는 웹 서비스입니다. 이 핸드오프는 기존 화면의 **가시성 문제**(정보 위계가 평평함, 다음 행동이 안 보임)를 해결한 재설계안입니다.

두 개의 화면이 한 파일 안에 있고 사이드바로 전환됩니다.
- **대시보드(홈)**: 만든 홍보물 캐러셀 + 성과 요약
- **성과**: 지표 카드 + 날짜별 채널 추이 차트 + 배포한 글 성과 표

## About the Design Files
이 번들의 HTML은 **디자인 레퍼런스**입니다. 의도한 외형과 동작을 보여주는 프로토타입이며, 그대로 프로덕션에 넣을 코드가 아닙니다. 작업은 이 디자인을 **대상 코드베이스의 기존 환경**(React / Vue / Next.js 등)에서 그 프로젝트의 컴포넌트·스타일 규약으로 **재구현**하는 것입니다. 아직 환경이 없다면 프로젝트에 맞는 프레임워크를 골라 구현하십시오.

HTML 파일은 자체 런타임(`support.js`)에 의존하는 템플릿+로직 구조입니다. 이 런타임을 이식하지 마십시오. 마크업과 값 계산 로직을 읽고 대상 프레임워크의 관용적 방식으로 옮기면 됩니다.

## Fidelity
**High-fidelity.** 색상·타이포·간격·인터랙션이 모두 확정값입니다. 아래 명세대로 픽셀 단위 재현을 목표로 하되, 아이콘/차트는 대상 코드베이스의 기존 라이브러리(예: Recharts, Chart.js, lucide)로 대체해도 됩니다. 데이터는 전부 더미입니다.

---

## 화면 1: 대시보드 (홈)

### 레이아웃
- 최상위: `display:flex`, 좌측 사이드바 + 우측 본문
- 사이드바: `width 244px`, `flex 0 0 244px`, `position:sticky; top:0; height:100vh`, 배경 `#FFFFFF`, 우측 테두리 `1px solid #ECE8F6`, `padding 20px 14px`
- 본문: `flex:1`, 내부 컨테이너 `max-width:1600px`, `padding 22px 34px 72px`
- 본문 상단에 연보라 헤더 밴드(아래 "공통 헤더")
- 본문 그리드: `display:grid; grid-template-columns:repeat(auto-fit, minmax(540px, 1fr)); gap:20px; align-items:stretch`
  - 좌: 만든 홍보물 카드
  - 우: 성과 요약 카드
  - 미리보기 폭이 좁으면 1열로 접힘

### 사이드바
- 로고: 26×26 라운드(`radius 8px`) 사각형 `#5B2BD9` 배경에 흰 "P", 옆에 "Prom" + `#5B2BD9` "Hub", `font-size 18px / weight 800 / letter-spacing -0.02em`
- 섹션 라벨(`WORKSPACE`, `CONTENT`): JetBrains Mono `10px`, `letter-spacing 0.14em`, 색 `#9A93AD`
- 메뉴 항목: `padding 9px 10px`, `radius 9px`, `font-size 13.5px`, 아이콘 폭 18px
  - 활성: 배경 `#F4F1FE`, 색 `#5B2BD9`, `font-weight 700`, `box-shadow: inset 2px 0 0 #5B2BD9`
  - 비활성: 색 `#4A4458`, `font-weight 500`, hover 배경 `#F4F1FE`
  - 항목: 홈 / 대시보드(드롭다운) / 성과 / 홍보물 만들기 / 피드 / 관광 데이터
- 하단 SNS 연결 카드: 테두리 `1px solid #E4DDF8`, 배경 `#F8F6FE`, `radius 12px`, `padding 14px`
  - "SNS 연결" 라벨(Mono 10px `#7B6BA8`) + "0 / 4"(`13px/800`, `#5B2BD9`)
  - 진행 바 4칸: 각 `height 5px`, `radius 3px`, 미연결 `#E0D7F9`
  - 설명 `12px`, `#6B6480`
  - CTA "계정 연결하기": 배경 `#5B2BD9`, 흰색 `12.5px/700`, `radius 8px`, hover `#4A1FC0`
- 최하단 계정: 32×32 `radius 10px` `#EDE7FB` 배경 `#5B2BD9` 글자 "전" / "전북특별자치도" `10.5px #9A93AD` / "전주시" `13.5px/700`

### 공통 헤더 밴드
- 배경 `#F1ECFD`, 하단 테두리 `1px solid #E4DDF8`, `padding 18px 30px 20px`
- 배지: 배경 `#5B2BD9`, 흰 글씨 Mono `11.5px/700`, `padding 3px 9px`, `radius 6px` — "최근 14일"
- 그 옆 회색 메타(Mono `11.5px`, `#6F6690`): "2026년 9월 13일 오후 12:10 기준 · 방금 동기화"
- 제목 `h1`: `32px / 800 / letter-spacing -0.03em` — 화면에 따라 "전주시 채널, 지금 이 상태입니다" / "전주시 채널 성과, 지금 이 상태입니다"
- 우측 액션 3개: 새로고침 아이콘 버튼(38×38, 테두리 `1px solid #DFD6F5`, `radius 10px`) / "최근 14일 ⌄" / "사진첩"(배경 `#5B2BD9`, 흰 글씨)

### 만든 홍보물 (좌측 카드)
- 카드: 배경 `#fff`, 테두리 `1px solid #E7E1F4`, `radius 18px`, `padding 30px 30px 16px`, `min-height 700px`
- 헤더: 제목 "만든 홍보물" `19px/800`, 옆에 건수 라벨 `12.5px #6B6480`
- 우측 정렬 탭: 컨테이너 배경 `#F4F2FA`, `padding 3px`, `radius 9px`; 각 탭 `padding 6px 12px`, `radius 7px`, `12.5px`
  - 활성 탭: 배경 `#1A1425`, 흰 글씨, `700`
  - 항목: 최신순 / 조회순 / 좋아요순 — **정렬이 실제 동작**하며 정렬 1위 항목이 캐러셀 중앙으로 이동
- 캐러셀 트랙: `display:flex; gap:20px; align-items:center; justify-content:center`
  - 중앙(활성) 카드: `flex: 0 1 62%`, 테두리 `1.5px solid #5B2BD9`, `radius 14px`, `box-shadow 0 14px 30px rgba(91,43,217,0.16)`
  - 양옆 카드: `flex: 0 1 18%`, `min-width 124px`, 배경 `#FAF8FE`, 테두리 `1px solid #EDE9F6`, `filter: saturate(0.55)`
  - 첫/마지막 항목일 때는 같은 폭의 빈 스페이서를 넣어 중앙 정렬 유지
  - 이미지: `aspect-ratio 3/4`, `object-fit: contain` (포스터 전면 노출)
  - 중앙 카드 본문(`padding 18px 22px 22px`): 형식 배지 + 날짜(Mono `10.5px`) / 제목 `17px/800` / 구분선 위 조회·좋아요
  - 양옆 카드는 본문 숨김(`display:none`), 우상단에 위치 배지("2/5")만
  - 전환 애니메이션: `transform .3s cubic-bezier(.22,.61,.36,1), opacity .3s ease`
- 인터랙션
  - 양옆 포스터 클릭 → 해당 홍보물이 중앙으로 이동
  - 중앙 포스터 클릭 → **상세 모달** 열림
  - 드래그로 좌우 스와이프 가능
  - 좌우 화살표 버튼은 **없음**(의도적으로 제거)
- 하단 인디케이터: 알약형 컨테이너(배경 `#FAF9FC`, 테두리 `1px solid #EDE9F6`, `radius 999px`, `padding 8px 14px`) 안에 도트
  - 비활성 도트 `8×8`, `#D9D3E8`; 활성 도트 `width 26px`, `#7C3AED`; `transition width .25s, background .25s`
  - 도트 클릭 → 해당 항목으로 이동

### 성과 요약 (우측 카드)
- 카드 스펙은 좌측과 동일(`padding 30px 28px 16px`)
- 제목 "성과 요약" `19px/800`
- 현재 구독자 수: 라벨 `13px #6B6480` / 값 Mono `38px/700` `#5B2BD9` / 증감 칩 `+62` (`#1F7A5A` on `#E6F4EE`, `radius 6px`, `padding 3px 8px`) / 보조 설명 Mono `11.5px`
- 구분선: `height 1px`, `#F0ECF9`
- 요약 리스트(지난 14일): 각 행 `padding 7px 0`, 라벨 `13.5px #4A4458`, 값 Mono `14.5px/700`, 증감 칩 Mono `11px`
  - 조회수 42,318 (+18.4%) / 좋아요 3,902 (+12.1%) / 저장·공유 861 (-3.5%, `#8A5A00` on `#FBF0DC`)
- 채널별 조회수: 각 행 = 로고 배지(26×22, `radius 6px`) + 채널명(`flex 0 0 74px`, `12.5px`) + 막대(`height 7px`, 트랙 `#F1EEF8`, 채움은 브랜드색, 최대값 기준 비율) + 값 Mono `12.5px/700` + 증감 Mono `10.5px`
  - IG 18,420 +21% / YT 13,260 +14% / FB 7,380 +4% / X 3,258 -6%
- 인기 콘텐츠: 순위(Mono `12px/700` `#5B2BD9`) + 제목(`13px/600`) + 조회수(Mono `12.5px/700`), 행 사이 `1px solid #F7F5FC`
- 하단 우측 링크 "성과 → 자세히 보기" `13px/700` `#5B2BD9` → 성과 화면으로 전환

---

## 화면 2: 성과

### 지표 카드 행
- `display:grid; grid-template-columns:repeat(auto-fit, minmax(230px,1fr)); gap:12px`
- 총 조회수 카드: `grid-column: span 2`, 테두리 `1px solid #DCD2F5`, `radius 16px`, `padding 22px 24px`
  - 라벨 `13.5px/700 #4A4458` + `NO DATA` 칩(Mono `10px`, 배경 `#F4F1FE`, 테두리 `1px solid #E4DDF8`)
  - 값 Mono `62px/700`, 색 `#5A5370`
  - 하단 진행 트랙 `height 6px` `#F1EEF8` + "이전 기간 대비 –"
- 총 좋아요 / 총 구독자 카드: `radius 16px`, `padding 18px 20px`, 값 Mono `30px/700` `#5A5370`

### 날짜별 채널 추이
- 카드: 배경 `#fff`, 테두리 `1px solid #ECE8F6`, `radius 16px`, `padding 20px 22px`
- 헤더: 제목 `17px/800 #241C3B`
- 우측 컨트롤 2묶음 — 알약형 그룹(테두리 `1px solid #EDE9F6`, `padding 4px`, `radius 999px`)
  - 지표: 조회수 / 좋아요 / 구독자
  - 단위: 일별 / 누적
  - 각 알약: `padding 7px 15px`, `radius 999px`, `12.5px`; 활성은 배경 `#241C3B` 흰 글씨 `700`, 비활성 `#6B6480`
  - 추가로 "채널 겹쳐보기" 토글
- 채널 선택 카드 4개: 각 카드 `flex:1`, `padding 12px 13px`, `radius 12px`
  - 로고 배지 22×22 + 채널명 + 값 + 증감
  - 선택됨: 테두리 `1.5px solid #5B2BD9`, `box-shadow 0 6px 16px rgba(91,43,217,0.12)`; 아니면 `1px solid #EFEAF8`
  - "전체 합계" 카드도 동일 규격
- 플롯 영역: 높이 288px, 하단 테두리 `1px solid #EDE9F6`
  - **7일 이하 구간 + 일별 → 막대 차트**, **8일 이상 → 라인 차트** 자동 전환
  - 라인: `stroke-width 2`, 채널 브랜드색, 끝점에 흰 채움 도트(테두리 2.8px)
  - 그리드선 `#F4F1FA` / 기준선 `#EDE9F6`
  - 마우스 호버: 세로 가이드선 + 어두운 툴팁(배경 `#241C3B`, `radius 9px`)에 날짜와 채널별 값
  - 스크롤로 확대·축소(커서 지점 기준), 드래그로 이동
- 하단 미니 막대 패널(라인 모드에서만): 높이 62px, 좌측 라벨 "일별 합계"(Mono `9.5px #8A83A0`), 막대 색 `#C9B8F0`, `radius 2px 2px 0 0`, x축은 상단 차트와 공유
- 더미 데이터에 **급등 구간**이 포함돼 있습니다(약 6일 전 정점, 4일 전까지 완만히 감쇠)

### 배포한 글 성과 (표)
- 카드: `radius 16px`, `padding 20px 22px`
- 헤더: 제목 `16.5px/800` + "6건" + 우측 "전체 보기 →"(`12.5px/700 #5B2BD9`, 클릭 → 사진첩 모달)
- 표 그리드: `minmax(0,2.4fr) repeat(4, minmax(60px,0.8fr))`, `gap 12px`
  - 헤더 행: Mono `10.5px`, `letter-spacing 0.1em`, `#6B6480`, 하단 테두리 `1px solid #F0ECF9`
  - 데이터 행: `padding 13px 4px`, 하단 테두리 `1px solid #F7F5FC`
  - 1열: 썸네일(56×40, `radius 8px`) + 제목(`13px/600`, 한 줄 말줄임) + 형식 배지
    - **클릭 → 상세 모달**(hover `opacity 0.72`)
  - 2열: 채널 로고 배지 24×24 `radius 7px`
    - **클릭 → 해당 SNS 채널 새 탭**(hover `scale(1.12)` + 그림자)
  - 3·4열: 조회수 Mono `13px/700`, 좋아요 Mono `13px #3A3350`
  - 5열: 배포일 Mono `11.5px #6B6480`

---

## 모달 1: 배포한 글 전체 (사진첩)
- 스크림: `position:fixed; inset:0; z-index:65; background rgba(26,20,37,0.52)`, `padding 16px`
- 패널: `max-width 1440px`, `max-height 94vh`, `overflow:auto`, 배경 `#fff`, `radius 18px`, `box-shadow 0 24px 60px rgba(26,20,37,0.3)`
- 스티키 헤더(`padding 18px 22px`, 하단 테두리 `1px solid #F0ECF9`)
  - 제목 "배포한 글 전체" `20px/800` + 요약 라벨("N건 · 채널 · 정렬 · "검색어" 검색")
  - **필터 드롭다운**: 버튼 `padding 7px 13px`, `radius 999px`; 기본 테두리 `#E4DFF0`, 적용 시 테두리 `#5B2BD9` + 배경 `#F4F1FE` + 색 `#5B2BD9`
    - 메뉴: `radius 12px`, `box-shadow 0 14px 34px rgba(26,20,37,0.16)`; 항목마다 채널명 + 건수
    - 값: 전체 / 인스타그램 / 유튜브 / 페이스북 / X
  - **정렬 드롭다운**: "정렬: 최신순 ⌄" 형태, 값 최신순 / 조회순 / 좋아요순
  - **검색 입력**: 알약형(테두리 `1px solid #E4DFF0`, `radius 999px`), 돋보기 아이콘 + `placeholder "제목 · 내용 검색"` + 값 있을 때만 보이는 ✕
    - 검색 대상: 제목, 본문, 형식, 채널 (대소문자 무시, 부분 일치)
  - 닫기 ✕ 버튼(32×32 원형)
- 타일 그리드: `repeat(auto-fill, minmax(260px,1fr))`, `gap 5px`, 컨테이너 배경 `#EDE9F6`, `radius 12px`, `padding 4px`
  - 타일: `aspect-ratio 3/4`, 배경 `#fff`, 이미지 `object-fit: contain`, hover `opacity 0.93`
  - 우상단: 채널 로고 배지(22×22) + 형식 배지(흰 반투명 배경 `rgba(255,255,255,0.9)`, 글자 `#241C3B`)
  - 하단 오버레이: `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.74) 60%)`, 제목(`12px/700` 흰색, 한 줄 말줄임) + 조회/♥/배포일(Mono `10.5px`)
  - **타일 클릭 → 상세 모달**
- 결과 없음: "검색 결과가 없습니다" `15px/800` + 안내 `13px #6B6480`
- 푸터 안내: "ESC를 누르거나 바깥 영역을 눌러 닫을 수 있습니다." Mono `11.5px`

## 모달 2: 홍보물 상세
- 스크림 `z-index:80`(사진첩 위에 쌓임), `padding 28px`
- 패널 `max-width 940px`, `max-height 88vh`, `radius 18px`
- 헤더: 제목 `24px/800/-0.025em` / 메타 Mono `12px #6B6480`("강동하 · 2026. 9. 5. 오후 6:12 · 숏폼") / 우측 ✕(34×34 원형)
- 채널 칩: `display:inline-flex`, `gap 8px`, `padding 5px 13px 5px 6px`, `radius 999px`, 배경 `#fff`, 테두리 `1px solid #E7E1F4`, 글자 `12.5px/700 #3A3350`
  - 로고 배지(22×22) + 채널명, **클릭 → 해당 채널 새 탭**, hover 테두리 `#5B2BD9`
- 지표 박스 2개: `repeat(auto-fit, minmax(200px,1fr))`, 테두리 `1px solid #ECE8F6`, `radius 12px`, `padding 14px 16px`; 라벨 `12.5px #6B6480`, 값 Mono `22px/700`
- 본문 영역: `repeat(auto-fit, minmax(260px,1fr))`, `gap 16px`
  - 좌: 대표 이미지 `height 520px`, `radius 12px`, `object-fit: contain`
  - 우: 본문 박스 — "본문" 라벨 Mono `11.5px` / 본문 `13px`, `line-height 1.85` / 해시태그 `13px #5B2BD9`
- 하단 "배포 후 조회수 초이" 미니 차트
  - 박스: 테두리 `1px solid #ECE8F6`, `radius 12px`, `padding 16px 18px`
  - 제목 `13.5px/700` + 우측 "배포 후 14일 · 일별"(Mono `11px`)
  - 플롯 높이 96px; SVG `viewBox 0 0 300 96`, `preserveAspectRatio="none"`
    - 영역 채움 `#F1ECFD`, 라인 `stroke #5B2BD9`, `stroke-width 2`, `vector-effect: non-scaling-stroke`
    - 그리드선 y=8/48 `#F4F1FA`, 기준선 y=88 `#EDE9F6`
    - 최고치 지점에 흰 채움 도트(테두리 `2.6px #5B2BD9`)
  - **호버**: 세로 가이드선(`1px #C9B8F0`) + 도트(`#5B2BD9`, 흰 테두리) + 툴팁(배경 `#241C3B`, `radius 9px`, `padding 8px 11px`, `min-width 118px`)에 "D+n"과 조회수. 커서가 오른쪽 62%를 넘으면 툴팁이 왼쪽으로 뒤집힘
  - 축 라벨: D+0 / 최고 값(D+n) / D+13
- 푸터 안내 문구 동일
- 닫기: ✕ / 바깥 클릭 / ESC (ESC는 상세 → 사진첩 순서로 한 단계씩 닫힘)

---

## Interactions & Behavior 요약
| 동작 | 결과 |
| --- | --- |
| 사이드바 홈 / 성과 | 화면 전환 |
| 정렬 탭(최신순·조회순·좋아요순) | 캐러셀 재정렬, 1위가 중앙 |
| 양옆 포스터 클릭 | 해당 항목 중앙으로 이동 |
| 중앙 포스터 클릭 | 상세 모달 |
| 인디케이터 도트 | 해당 항목으로 이동 |
| 캐러셀 드래그 | 좌우 스와이프 |
| 차트 지표/단위 알약 | 지표·단위 전환 (7일 이하 막대, 8일 이상 라인) |
| 차트 호버 | 가이드선 + 툴팁 |
| 차트 스크롤/드래그 | 확대·축소 / 구간 이동 |
| 표 썸네일·제목 클릭 | 상세 모달 |
| 표 채널 아이콘 클릭 | 외부 SNS 새 탭 |
| "전체 보기 →" | 사진첩 모달 |
| 사진첩 필터/정렬/검색 | 타일 즉시 필터링·정렬 |
| 사진첩 타일 클릭 | 상세 모달(사진첩 위에 겹침) |
| ESC | 상세 → 사진첩 순서로 닫기 |

## State Management
필요한 상태 변수(현재 프로토타입 기준):

| 이름 | 용도 |
| --- | --- |
| `screen` | `"대시보드" \| "성과"` |
| `sort` | 캐러셀 정렬 기준 |
| `sel` | 캐러셀 현재 항목 인덱스 |
| `detail` | 상세 모달 대상 인덱스 (`null`이면 닫힘) |
| `postGallery` | 사진첩 모달 열림 여부 |
| `postFilter` | 사진첩 채널 필터 |
| `postSort` | 사진첩 정렬 |
| `postQuery` | 사진첩 검색어 |
| `filterMenu` / `sortMenu` | 드롭다운 열림 여부 |
| `metric` / `mode` | 차트 지표 / 일별·누적 |
| `ch` / `overlay` | 선택 채널 / 채널 겹쳐보기 |
| `range` / `zoom` / `pan` | 차트 기간·확대·이동 |
| `hover` | 차트 호버 인덱스 |
| `sparkHover` | 상세 모달 미니 차트 호버 인덱스 |
| `wsMenu` | 사이드바 대시보드 드롭다운 |

데이터 페칭은 프로토타입에 없습니다. 실제 구현에서는 홍보물 목록, 배포 글 목록, 채널별 일별 지표(조회/좋아요/구독자) 3종의 엔드포인트가 필요합니다.

## Design Tokens

### Colors
| 용도 | 값 |
| --- | --- |
| 브랜드 퍼플 | `#5B2BD9` |
| 브랜드 퍼플 hover | `#4A1FC0` |
| 퍼플 강조(인디케이터) | `#7C3AED` |
| 잉크(제목/활성 탭) | `#1A1425`, `#241C3B` |
| 본문 | `#3A3350`, `#4A4458` |
| 보조 텍스트 | `#6B6480`, `#655E7A` |
| 희미한 텍스트 | `#8A83A0`, `#9A93AD` |
| 페이지 배경 | `#FAF9FC` |
| 카드 배경 | `#FFFFFF` |
| 연보라 헤더 밴드 | `#F1ECFD` |
| 연보라 면 | `#F4F1FE`, `#F8F6FE`, `#FCFBFE`, `#F6F3FD` |
| 회색 면(탭 트랙) | `#F4F2FA` |
| 테두리 | `#ECE8F6`, `#E7E1F4`, `#E4DDF8`, `#EDE9F6`, `#EFEAF8` |
| 얇은 구분선 | `#F0ECF9`, `#F7F5FC`, `#F4F1FA` |
| 상승 | 글자 `#1F7A5A` / 배경 `#E6F4EE` |
| 주의 | 글자 `#8A5A00` / 배경 `#FBF0DC` |
| 하락 | `#B4462F`, `#C0442A` |
| 미니 막대 | `#C9B8F0` |
| 차트 가이드선 | `#C9B8F0` |

### 채널 브랜드
| 채널 | 배지 배경 |
| --- | --- |
| Instagram | `radial-gradient(circle at 22% 88%, #FDC468 0%, #E1306C 46%, #A93EBB 72%, #4C5FD7 100%)` |
| YouTube | `#FF0000` |
| Facebook | `linear-gradient(180deg, #2AA4F4 0%, #0A6CDB 100%)` |
| X | `#0F1419` |

차트 선 색은 별도 채널 색상값을 사용합니다(브랜드색 기반).

### Typography
- 본문: **Pretendard** (CDN: `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css`)
- 숫자·라벨: **JetBrains Mono** (Google Fonts, 400/500/700)
- 스케일: `62px/700`(대형 지표) · `38px/700` · `32px/800`(h1) · `30px/800` · `24px/800`(모달 제목) · `20px/800` · `19px/800` · `17px/800` · `16.5px/800` · `15px/800` · `14.5px/700` · `13.5px` · `13px` · `12.5px` · `11.5px` · `10.5px` · `9.5px`
- 제목 `letter-spacing`: `-0.02em` ~ `-0.03em`
- Mono 라벨 `letter-spacing`: `0.08em` ~ `0.14em`

### Spacing / Radius / Shadow
- 간격: 2 / 3 / 4 / 5 / 7 / 8 / 9 / 10 / 12 / 14 / 16 / 18 / 20 / 22 / 26 / 30 / 34 px
- 반경: `5` (작은 배지) · `6`~`9` (배지/버튼) · `10`~`12` (입력/이미지) · `14` (캐러셀 카드) · `16`~`18` (카드·모달) · `999px` (알약/도트)
- 그림자
  - 활성 캐러셀 카드: `0 14px 30px rgba(91,43,217,0.16)`
  - 선택 카드: `0 6px 16px rgba(91,43,217,0.12)`
  - 홍보물 카드 hover: `0 8px 22px rgba(91,43,217,0.12)`
  - 모달: `0 24px 60px rgba(26,20,37,0.3)`
  - 드롭다운: `0 14px 34px rgba(26,20,37,0.16)`
  - 툴팁: `0 8px 20px rgba(26,20,37,0.28)`
- 전환: 캐러셀 `.3s cubic-bezier(.22,.61,.36,1)` / 인디케이터 `.25s ease` / 아이콘 hover `.16s ease`

### Z-index
| 레이어 | 값 |
| --- | --- |
| 드롭다운 메뉴 | 5 |
| 홍보물 갤러리(구) | 60 |
| 배포한 글 전체 사진첩 | 65 |
| 홍보물 상세 | 80 |

## Assets
- **포스터 자리표시자**: `photos/p0.png` ~ `p5.png` (900×1200, 줄무늬 + 안내 문구). 실제 홍보물 이미지로 교체해야 합니다.
- **SNS 로고**: 인라인 SVG로 직접 그렸습니다(24×24 viewBox). 실제 구현에서는 각 플랫폼의 공식 브랜드 애셋 또는 사내 아이콘 세트를 사용하십시오.
- **이미지 슬롯**: `image-slot.js`는 프로토타입 전용(드래그&드롭 자리표시자)입니다. 실제 구현에서는 `<img>` 또는 프레임워크의 이미지 컴포넌트로 대체하십시오.
- **외부 링크**: 채널 아이콘/칩의 URL은 `jeonju_official` 계정 기준 **자리표시자**입니다. 실제 계정 핸들 또는 게시물별 퍼머링크로 교체해야 합니다.
- **폰트**: 위 CDN 두 곳. 셀프 호스팅 권장.

## Files
| 파일 | 설명 |
| --- | --- |
| `PromHub 워크스페이스.dc.html` | 디자인 전체(템플릿 + 로직 + 더미 데이터). 브라우저에서 바로 열림 |
| `support.js` | 프로토타입 런타임. **이식하지 마십시오** |
| `image-slot.js` | 이미지 자리표시자 컴포넌트(프로토타입 전용) |
| `photos/p0.png` ~ `p5.png` | 포스터 자리표시자 |

`PromHub 워크스페이스.dc.html`을 브라우저로 열면 실제 동작(정렬, 캐러셀, 차트 호버·줌, 모달, 검색·필터)을 모두 확인할 수 있습니다. 파일 내 로직 클래스에 더미 데이터(`ITEMS`, `POSTS`, `CHANNELS`)와 지표 계산식이 들어 있으니, 값 계산 규칙을 참고하십시오.
