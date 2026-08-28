# post-login-home 시안 기준값 — 1440px

`design-reference/post-login-home.html` 을 실제로 렌더해 잰 값이다.
**구현 6단계 내내 이 표와 대조한다.** 값이 어긋나면 여기부터 확인할 것.

---

## 측정 조건

| 항목 | 값 |
|---|---|
| 대상 | `design-reference/post-login-home.html` (95KB · 857줄) |
| 측정일 | 2026-08-28 |
| 뷰포트 | **1440 × 900** |
| 프레임 | 시안 안의 목업 프레임 — `width:1440px; height:1080px` 고정 |
| 전환 | **끔** (`*{transition:none!important;animation:none!important}`) — 11절 함정 1 |
| 런타임 | `design-reference/support.js` (재현본, 아래 「런타임에 관하여」) |
| 서버 | `python -m http.server 8899` — `file://` 은 Playwright가 막는다 |

> ### ⚠️ 우리 화면과 대조할 때는 **1440×1080** 에서 잴 것 (구현 1단계에서 알게 됨)
>
> 시안 프레임은 **1080 고정**이라 스크롤이 없다. 우리 화면은 내용이 993이라
> **1440×900 노트북에서는 세로 스크롤바 15px** 이 생겨 **가로값이 전부 −14.9** 로 나온다.
> (본문 1167 → 1152.1 · 본문 콘텐츠 1087 → 1072.1)
>
> **어긋남이 아니다.** 900에서 재야 한다면 예상값에 **−15** 를 반영할 것.

### 잰 상태 — 세 가지

시안은 상태를 토글로 바꾼다. 표의 각 칸이 **어느 상태의 값인지 반드시 확인할 것.**

| 이름 | `mode` | `drawer` | `acct` | `offline` | `long` |
|---|---|---|---|---|---|
| **A. 데이터 있음 · 서랍 닫힘** ← 기본 대조 상태 | `filled` | `false` | `false` | `false` | `false` |
| **B. 데이터 있음 · 서랍 열림** | `filled` | **`true`** | `false` | `false` | `false` |
| **C. 빈 상태 · 서랍 닫힘** | `empty` | `false` | `false` | `false` | `false` |

> 계정 메뉴 열림 · 오프라인 · 긴 데이터 · 로딩 · 오류는 **아직 재지 않았다.**
> 그 상태를 구현할 때 같은 방법으로 재서 이 문서에 덧붙일 것.

---

## ⚠️ 값을 옮기기 전에 — 보정 두 가지

### 보정 1. 시안은 `content-box`, 우리 코드는 `border-box`

시안 HTML에는 리셋이 없다 (`box-sizing` 선언 **0개**). `src/styles.css:150` 은 `* { box-sizing: border-box; }` 다.

**시안의 모든 `width` 는 콘텐츠 폭이고, 우리 코드에 그대로 넣으면 바깥 폭이 된다.**

| 자리 | 시안 선언 | 시안에서 차지하는 폭 | 우리 코드에 그대로 넣으면 |
|---|---|---:|---:|
| 레일 | `width:240px` + `padding:0 16px` + `border-right:1px` | **273px** | 240px (−33) |
| 서랍 패널 | `width:320px` + `padding:20px` + `border-left:1px` | **361px** | 320px (−41) |

> **아래 표의 "선언" 열은 시안 원문이고, "차지하는 폭" 열이 실제 값이다.**
> 우리 코드에는 **"차지하는 폭"을 `width` 로 적어야 한다.**

시안 안에도 이 때문에 어긋난 자리가 하나 있다 — **서랍 패널(361px)이 자리표시자(320px)보다 41px 넓어
본문 오른쪽을 덮는다.** 덮이는 41px이 마침 본문의 오른쪽 `padding:40px` 이라 글자는 가려지지 않는다.
**border-box 인 우리 코드에서는 320px으로 딱 맞아 저절로 사라진다** — 따라 만들 필요 없는 어긋남이다.

### ⚠️ 보정 1-2. 판별 기준 — 7개를 한 기준으로 가른다 (구현 1단계에서 정함)

시안 원문 `width`/`height` 에 padding·border 가 붙은 요소가 **7개**다. 전부 보정하는 것이 아니다.

> **콘텐츠가 그 폭을 채우도록 설계된 것은 보정하고,
> 상자가 그 크기로 보이도록 설계된 것은 원문 숫자를 쓴다.**

| 요소 | 시안 원문 | 우리 코드 | 어느 쪽인가 |
|---|---|---:|---|
| 목업 프레임 1440×1080 | +경계 1 | — | **대상 아님.** 우리에겐 뷰포트다 |
| **레일** | `240` + 좌우 16 + 경계 1 | **273** | 안쪽 네 블록이 240으로 그려진다 → **보정** |
| **서랍 패널** | `320` + padding 40 | **320** | 자리표시자·주석 둘 다 320 → **원문** |
| 닫기 ✕ | `32×32` + 경계 1 | **32** | 상자가 32로 보이는 것 → **원문** |
| 썸네일 ×3 | `160` / `112` + 경계 1 | **160 / 112** | 〃 → **원문** |

**맞출 것은 CSS 숫자가 아니라 화면에 보이는 결과다.** 결정문 24절 (2).

### 보정 2. `1px` 테두리가 `0.571429px` 로 계산된다

이 PC는 **Windows 175% 배율**이라 Chrome이 `1px` 테두리를 기기 픽셀 격자에 스냅한다
(`1 ÷ 0.571429 = 1.75`). 새로 만든 `border:1px` 요소로도 같은 값이 나오는 것을 확인했다 —
시안 탓이 아니라 **이 PC에서 재면 항상 그렇다.**

- 실측이 선언보다 **테두리 개수 × 0.43px 만큼 작게** 나온다
- **우리 앱을 같은 PC에서 재도 똑같이 나온다** — 시안과 구현 사이의 차이가 아니다
- 아래 표의 **"기준" 열은 테두리를 1px로 되돌린 값**이고, "실측" 열이 브라우저가 뱉은 값이다
- **0.5px 미만 차이를 쫓지 말 것.** 이 보정이 원인이다

---

## 1. 3분할 골격

프레임: `width:1440px; height:1080px; border:1px solid #e2dbf0; border-radius:16px; overflow:hidden; display:flex`
**프레임에 `gap` 은 없다** — 레일의 `border-right` 가 구분선 역할을 한다.

| 영역 | 선언 | 기준 폭 | 실측 A | 실측 B |
|---|---|---:|---:|---:|
| **레일** | `width:240px; flex:none; border-right:1px solid #ede9f6; padding:20px 16px` | **273px** | 272.6 | 272.6 |
| **본문** | `flex:1; min-width:0; padding:32px 40px` | **1167px** (닫힘) / **847px** (열림) | 1167.4 | 847.4 |
| **본문 콘텐츠** | (본문 − 좌우 40) | **1087px** / **767px** | 1087.4 | 767.4 |
| **서랍 — 닫힘** | `<sc-if>` 로 **DOM에서 사라진다** | **0px** | 없음 | — |
| **서랍 — 자리표시자** | `width:320px; flex:none` | **320px** | — | 320.0 |
| **서랍 — 패널** | `position:absolute; top:0; bottom:0; right:0; width:320px; padding:20px; border-left:1px solid #e2dbf0; background:#ffffff; gap:16px` | **320px** (border-box 기준) | — | 360.6 ⚠️보정1 |

**가로 합계 검산** — 닫힘 `273 + 1167 = 1440` ✅ · 열림 `273 + 847 + 320 = 1440` ✅

> 서랍은 **자리표시자 + 절대배치 패널** 두 요소다. 자리표시자가 본문을 밀고, 패널이 그 위에 얹힌다.
> 닫히면 둘 다 사라지고 본문이 1167px로 되돌아간다.

---

## 2. 레일 (273px)

콘텐츠 폭 **240px**, `flex-direction:column`, **`gap:32px`**.

| # | 블록 | 크기 | 상자 | 비고 |
|---|---|---:|---|---|
| 0 | 로고 `PromHub` | 240 × **36** | `padding:0 8px; gap:8px` | 높이 고정 |
| 1 | 메뉴 | 240 × ~~216~~ → **256** | `gap:4px` | ~~5항목~~ → **6항목**(「작업 홈」 추가, 결정문 27절) × 40 + 5간격 × 4 = 256 |
| 2 | SNS 연결 카드 | 240 × **133**(A) / **137**(C) | `padding:16px; radius:12px; border:1px #ede9f6; background:rgba(246,243,252,.6); gap:8px` | 빈 상태가 **4px 높다** |
| 3 | 계정 | 240 × **67** | `margin-top:auto; gap:8px` | 바닥에 붙는다 |

- **블록 1↔2 사이 실측 32px** ✅ / **2↔3 사이는 `margin-top:auto` 라 남는 높이 전부** (A 523.7 · C 519.7)
- 메뉴 항목: **240 × 40**, `padding:8px 12px; radius:8px; gap:8px`, 글자 **14px / 600 / 24px**
  - 활성: `background:#f1e9ff` (`--accent-tint`) · `color:#7a3ff2` (`--accent`)
  - `transition: background-color 150ms, color 150ms` → **`--duration-sm`** ✅
- 계정 카드 안쪽: `padding:12px; radius:12px; gap:8px`

---

## 3. 본문 — 블록 5개

`flex-direction:column`, **`gap:24px`** (네 간격 모두 실측 **정확히 24.0**).
아래 `y` 는 **프레임 위쪽 모서리 기준**이다.

### A. 데이터 있음 · 서랍 닫힘

| # | 블록 | 폭 | 높이 | y 시작 | y 끝 | 상자 |
|---|---|---:|---:|---:|---:|---|
| 0 | 머리 (`TODAY…` + 기간·사진첩) | 1087 | **56** | 32.0 | 88.0 | `align-items:flex-end; justify-content:space-between; gap:24px` |
| 1 | 요약 카드 행 | 1087 | **145.1** | 112.0 | 257.1 | `gap:16px` |
| 2 | 차트 | 1087 | **285.1** | 281.1 | 566.2 | `padding:20px; radius:16px; border:1px #e2dbf0; gap:16px` |
| 3 | AI 도구 행 | 1087 | **75.1** | 590.2 | 665.3 | `gap:16px` |
| 4 | TOP 3 블록 | 1087 | **272** | 689.4 | **961.4** | `flex:none; padding:20px; radius:16px; border:1px #e2dbf0; gap:16px` |

### C. 빈 상태 · 서랍 닫힘 — 차이만

| # | 블록 | 높이 | y 끝 | A 대비 |
|---|---|---:|---:|---|
| 2 | 차트 | **262.3** | 543.4 | **−22.8** (차트 대신 안내 문구) |
| 3 | AI 도구 행 | 75.1 | 642.5 | 같음 |
| 4 | TOP 3 블록 | 272 | **938.5** | 같음 (위치만 −22.9) |

### ⚠️ 접힘선 900px

시안이 `FOLD 900PX` 점선(`border-top:1px dashed #c6b0fb`)을 프레임 안 `top:900px` 에 직접 그려 두었다.

**TOP 3 블록이 접힘선 아래로 내려간다** — A에서 **61.4px**, C에서 **38.5px**.
설계자가 알고 그은 선이다. 구현 후 같은 위치인지 확인할 것.

---

## 4. 카드 치수

세 종류 모두 `flex:1; min-width:0` 이라 **폭이 남는 자리를 3등분**한다. 서랍이 열리면 함께 좁아진다.

| 카드 | 폭 계산 | 서랍 닫힘 | 서랍 열림 | 높이 | 상자 |
|---|---|---:|---:|---:|---|
| **요약 카드** ×3 | (1087 − 16×2) ÷ 3 | **351.7** (실측 351.8) | **245.0** (실측 245.1) | **145.1** | `padding:20px; radius:16px; border:1px #e2dbf0; gap:12px; flex-direction:column` |
| **AI 도구 카드** ×3 | 〃 | **351.7** | **245.1** | **75.1** | `padding:16px; radius:16px; border:1px #e2dbf0; gap:12px; align-items:center` (가로) |
| **TOP 3 카드** ×3 | (1047 − 16×2) ÷ 3 | **338.3** (실측 338.1) | **231.7** (실측 231.4) | **189.7** | `padding:16px; radius:12px; border:1px #ede9f6; gap:8px; flex-direction:column` |

- TOP 3 카드만 **`radius:12px`(`--radius-md`) · 테두리 `#ede9f6`(`--line`)** — 나머지 둘보다 **한 단계 연하다**.
  블록 안에 든 카드라 바깥 카드와 무게를 구분한 것이다.
- TOP 3 행은 블록 안쪽(`1087 − padding 40 = 1047`)에서 3등분한다 — **바깥 카드와 폭이 다르다.**
- AI 도구 카드 · TOP 3 카드: `cursor:pointer` + `transition: background-color 150ms, border-color 150ms` → **`--duration-sm`** ✅

---

## 5. 간격 한눈에

| 자리 | 값 | 실측 |
|---|---:|---|
| 프레임 → 레일·본문·서랍 | **없음** | 레일 `border-right` 가 구분 |
| 레일 블록 사이 | **32px** | 32.0 ✅ (계정 앞은 `margin-top:auto`) |
| 레일 메뉴 항목 사이 | **4px** | — |
| 본문 블록 사이 | **24px** | 24.0 × 4 ✅ |
| 요약 / AI / TOP 행 안 | **16px** | ✅ |
| 요약 카드 안 | **12px** | — |
| AI 도구 카드 안 | **12px** | — |
| TOP 3 카드 안 | **8px** | — |
| 차트 · TOP 블록 안 | **16px** | — |
| 본문 padding | **32px 40px** | — |
| 레일 padding | **20px 16px** | — |
| 카드 padding | 요약·차트·TOP블록 **20px** / AI·TOP카드·레일SNS **16px** | — |

> `padding` 이 **20 / 16 두 값**뿐이다. 4단계에서 정한 `--card-pad: 20px` · `--card-pad-sm: 16px` 와 **정확히 같다.** ✅

---

## 6. 토큰 대조

### 색 — **전부 맞는다** ✅

프레임 안에서 쓰인 색을 모두 세어 토큰과 짝지었다 (횟수는 **상태 A**). **토큰 밖의 색은 하나도 없다.**

| 시안이 쓴 값 | 토큰 | 쓰임 |
|---|---|---|
| `#25204a` | `--ink` | 본문 글자 (83회) |
| `#767191` | `--faint` | 라벨 (18회) |
| `#6e6a8f` | `--muted` | 설명 (5회) |
| `#585279` | `--dim` | 보조 (5회) |
| `#b9b5cb` | `--faint-mark` | 흐린 표식 (7회) |
| `#7a3ff2` | `--accent` | 강조 (8회) |
| `#e2dbf0` | `--line-strong` | 카드 테두리 |
| `#ede9f6` | `--line` | 연한 테두리 · X 칩 배경 |
| `#f1e9ff` | `--accent-tint` | 활성 메뉴 · 표식 배경 |
| `rgba(246,243,252,.6)` | `--surface-soft` | 레일 SNS 카드 |
| `rgba(255,255,255,.85)` | `--chip-veil` | 칩 |
| `#ffffff` | `--paper` / `--surface` | 프레임 · 서랍 |
| `#c6b0fb` | `--accent-soft` | 접힘선 점선 |
| `#c21f74` / `#fde7f1` | `--sns-instagram` / `--sns-instagram-tint` | IG |
| `#b3261e` / `#fdecea` | `--sns-youtube` / `--sns-youtube-tint` | YT |
| `#2667c9` / `#e4effe` | `--sns-facebook` / `--sns-facebook-tint` | FB |
| `#2f6c60` / `#dff3ee` | `--tone-mint-mark` / `--tone-mint-bg` | 숏폼 표식 |

### 모서리 — 맞는다 ✅

| 값 | 토큰 | A에서 | 판정 |
|---|---|---:|---|
| `8px` | `--radius-sm` | 10 | ✅ |
| `12px` | `--radius-md` | 6 | ✅ |
| `16px` | `--radius-lg` | 8 | ✅ |
| `999px` | — | 20 | ✅ **의도된 예외.** `styles.css:131` 에 "알약(999px)·원(50%)·초기화(0)는 크기가 아니라 형태라 토큰을 두지 않는다"로 이미 규정돼 있다 |
| `50%` | — | 2 | ✅ 〃 (아바타·표식 원) |
| `20px` (`--radius-xl`) | — | **0** | 이 화면은 쓰지 않는다 |

### 글자 크기·행간 — 9종 중 8종이 정확히 맞는다

| 시안 (크기/행간/굵기) | 토큰 | A에서 | 판정 |
|---|---|---:|---|
| `10px / 16px` | eyebrow (1.6) | 39 | ✅ |
| `12px / 20px` | caption · caption-strong (1.667) | 12 | ✅ |
| `14px / 24px` | body · body-strong (1.714) | 15 | ✅ |
| `17px / 24px` | title-sm (1.412) | 3 | ✅ |
| `20px / 28px` | title (1.4) | 6 | ✅ |
| `32px / 36px` | display (1.125) | 4 | ✅ |
| `25px` (display-sm) | — | **0** | 이 화면은 쓰지 않는다 |

**행간이 모두 4의 배수 px에 떨어진다** — 결정문 2절 값 체계와 같다. ✅

---

## 7. 구현 때 손봐야 할 자리 — 3건

시안은 그대로 옮기면 되지만, 아래 셋은 **옮기면서 고쳐야** 6단계·7단계 성과가 유지된다.

### (1) `line-height` 가 비어 있는 곳 **4곳** — `line-height: 1` 을 명시할 것

6단계에서 `normal` 을 전 화면 0개로 만들었는데, 시안에 4곳 남아 있다.

| 자리 | 시안 | 성격 |
|---|---|---|
| 계정 아바타 `김` (32×32 원) | `font-size:14px; font-weight:600` — 행간 없음 | **글리프 예외** |
| AI 도구 표식 `Aa` (violet) | `font-size:12px; font-weight:600` mono — 행간 없음 | 〃 |
| AI 도구 표식 `1:1` (pink) | 〃 | 〃 |
| AI 도구 표식 `9:16` (mint) | 〃 | 〃 |

넷 다 **`display:flex; align-items:center; justify-content:center` 인 고정 상자 안의 표식**이라
결정문 2절 예외 (1)의 **"그 자리가 표식 자리인가"** 에 정확히 해당한다.
`.auth-signed__avatar` · `.leaderboard-platform__mark` 와 같은 처리 — **`normal` 로 두지 말고 `line-height: 1` 로 적는다.**

### (2) 아이브로 굵기 — 시안 `400`, 토큰 `500`

프레임 안 10px 글자 **39개 중 37개가 굵기 400**, 500은 2개뿐이다 (상태 A).

- `--text-eyebrow-weight: 500` 은 **`styles.css` 에 정의만 있고 참조가 0회**다 (직접 확인).
- 따라서 **어긋남이 아니다.** 다만 이 화면에서 굵기를 어느 쪽으로 통일할지는 정해야 한다.
- 권장: **시안대로 400** — mono 10px은 400이 더 읽힌다. 정하고 나면 토큰 참조 여부를 함께 정리할 것.
- 같은 성격으로 `17px` 이 **600 2개 · 700 1개**로 갈린다 (토큰은 600). 크기·행간은 맞으니 **굵기만 정하면 된다.**

### (3) `box-sizing` — 보정 1 그대로

레일 `240 → 273`, 서랍 패널 `320` 유지. 위 「보정 두 가지」를 다시 볼 것.

---

## 8. 클래스 이름 — 충돌 없음, 이름은 새로 정해야 한다

**시안에 `class` 속성이 0개다.** 전부 인라인 스타일이라 **기존 스타일이 새어들 여지가 없다.**
(`id` 는 `3a`·`3b`·`3c`·`4a`·`4b` 다섯 개 — 시안 안 주석 프레임 표식일 뿐 화면 요소가 아니다.)

대신 **이름을 전부 새로 정해야 한다.** 후보 접두어를 `src/` 전체에 대조한 결과
`deck` · `hub` · `console` · `workspace` · `board` 는 **모두 0회 — 어느 것을 써도 충돌하지 않는다.**

### 제안 — `deck-` 접두어

**`home-` 을 재사용하지 않는다.** `styles.css` 에 `.home*` 규칙이 **90개** 있고, 구현하는 동안
기존 홈과 새 화면이 함께 살아 있어야 하므로 겹치면 반드시 샌다.
교체가 끝난 뒤 옛 `home-*` 90규칙을 지우는 것이 순서다.

기존 관례(`leaderboard-summary__label` 꼴)를 그대로 따른다.

| 층 | 이름 |
|---|---|
| 셸 | `.deck` · `.deck__rail` · `.deck__body` · `.deck__drawer` · `.deck__drawer-slot` |
| 레일 | `.deck-rail__brand` · `.deck-rail__nav` · `.deck-rail__link` · `.deck-rail__link--active` · `.deck-rail__sns` · `.deck-rail__account` |
| 본문 머리 | `.deck-head` · `.deck-head__eyebrow` · `.deck-head__title` · `.deck-head__actions` |
| 요약 | `.deck-summary` · `.deck-summary__card` · `.deck-summary__label` · `.deck-summary__value` · `.deck-summary__change` |
| 차트 | `.deck-chart` · `.deck-chart__tabs` · `.deck-chart__empty` |
| AI 도구 | `.deck-tools` · `.deck-tool` · `.deck-tool__mark` |
| TOP 3 | `.deck-top` · `.deck-top__card` · `.deck-top__rank` |
| 서랍 | `.deck-drawer__head` · `.deck-drawer__search` · `.deck-drawer__grid` |
| 상태 | `.deck-skeleton` · `.deck-error` · `[data-empty]` |

> **`deck` 을 고른 이유**: 이 화면은 홈도 성과도 아닌 **작업 현황판**이다.
> `leaderboard-`(성과)·`home-`(기존 홈)과 성격이 갈리고, 어느 기존 이름과도 겹치지 않는다.
> 다른 이름이 좋으면 `board-` · `console-` 도 똑같이 비어 있다 — **접두어만 바꾸면 표 전체가 그대로 산다.**

---

## 런타임에 관하여 — `support.js` 는 재현본이다

시안 HTML은 `<script src="./support.js">` 를 부르는데 **그 파일이 저장소에 없었다.**
(`design-reference/*.html` 11개가 전부 같은 파일을 부른다.)

없는 채로 열면:

- `<sc-if>` 27개가 **전부 그려진다** — 빈 상태·데이터 있음·로딩·오류가 한 화면에 겹친다
- `{{ }}` 가 **글자 그대로** 보인다 (텍스트 20곳)
- 토글이 `ReferenceError` 로 죽는다 (`onClick="{{ setEmpty }}"` 은 유효한 JS가 아니다)

그래서 **원본 런타임을 재현한 `design-reference/support.js` 를 새로 썼다.** 시안 HTML은 한 글자도 고치지 않았다.

재현 대상은 전수 조사로 다 드러났다 — 요소 `x-dc`·`helmet`·`sc-if`, 속성 `onClick`·`style-hover`·`style-focus`·`hint-placeholder-val`,
보간 `{{ 식별자 }}` (표현식 43개가 **전부 단순 식별자**), 그리고 `<script type="text/x-dc">` 안의 `class Component extends DCLogic`.

**`<sc-if>` 를 껍데기째 벗기는 것이 원본과 같다고 볼 수 있는 근거**:
27개가 **모두 flex 컨테이너의 자식**이고 **자식 요소를 정확히 1개씩** 가진다.
껍데기를 남기면 `gap`·`flex-direction` 이 한 겹 어긋나므로 원본도 벗기는 것 외에 다른 동작일 수 없다.

> ⚠️ 그래도 **재현본이지 원본이 아니다.** 위 표의 값이 구현과 크게 어긋나면
> 이 문서의 값을 먼저 의심하지 말고, **`support.js` 가 그 자리를 어떻게 그렸는지부터** 확인할 것.
> `window.__dc.set({...})` 로 상태를 직접 몰 수 있다.

### 다시 재는 법

```bash
python -m http.server 8899          # 저장소 루트에서
# http://127.0.0.1:8899/design-reference/post-login-home.html
```

측정 전 **전환을 끄고**, `window.__dc.set({ mode:'filled', drawer:false, acct:false, offline:false, long:false })`
로 상태를 명시적으로 맞춘 뒤 잰다.
