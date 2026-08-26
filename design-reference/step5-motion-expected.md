# 5단계 움직임 — 항목별 예상표

`styles.css` **현재 파일 기준**(커밋 `6549fc9`)으로 새로 뽑았다. 4단계 표의 줄 번호는 재사용하지 않았다.

결정문 **6절(전환 시간과 호버)** · **7절(호버 규칙 위반)** 을 코드에 반영한다.
**세로 길이는 변하지 않아야 한다** (9절). 1px이라도 변하면 멈춘다.

---

## 0. 시작 전 확인 — 판별 기준은 아직 유효한가 (앞 (0)번 규칙)

| 6절이 쓰는 기준 | 문서 | 실측 | 판정 |
|---|---|---|---|
| 전환 지속시간 종류 | 6종 | **6종** (160·200·220·250·260·280ms) | ✅ |
| `:hover` 선택자 수 | 63개 | 61개(정적 · 여러 줄 선택자 2개가 정규식에서 빠짐) | ✅ |
| `@media (hover: hover)` | 0곳 | **0곳** | ✅ |
| 호버 반응 없는 요소 6종 | 6종 | **6종 전부 여전히 `:hover` 0개** | ✅ |
| **7절 "위반 3건"** | 3건 | **8건** | ❌ **틀렸다** |

### ❌ 위반은 3건이 아니라 8건 — 7절이 카드·행만 세고 버튼을 빼먹었다

`:hover`에서 `box-shadow`를 새로 만드는 규칙 전수:

| 줄 | 선택자 | 만드는 것 | 소속 |
|---|---|---|---|
| 893 | `.post-card:has([data-post-id]:hover)` | `transform` + `box-shadow` | 도구 (7절 기재) |
| 2812 | `.leaderboard-post__open:hover .thumb` | `box-shadow` | 도구 (7절 기재) |
| **282** | `.primary-action, .save-action` | `filter` + `box-shadow` | **도구 (신규)** |
| **944** | `.feed-empty__cta` | `filter` + `box-shadow` | **도구 (신규)** |
| **967** | `.settings-card__cta` | `filter` + `box-shadow` | **도구 (신규)** |
| **2039** | `.photo-dialog__cta` | `background` + `box-shadow` | **도구 (신규)** |
| **2643** | `.auth__submit` | `filter` + `box-shadow` | **도구 (신규)** |
| 1300·1500·1501·1562 | `.home-hero__cta` · `.feature-card` 계열 | transform / shadow | **홈 — 예외 유지** |

**조사 자료가 버튼을 이미 덮고 있고 결과가 일관되다** (`scratchpad/design-audit/motion-0*.json`):

| 사이트 | 버튼 | 호버 시 |
|---|---|---|
| Linear | `Sign up` | `unchanged: [color, border, boxShadow, transform, …]` — 배경 휘도만 0.784 → 1.0 |
| Stripe | "Ask about this page" | `changedPropertyCount: 0` |
| Figma | `signupButton` | `changedCount: 0`, `transition: all 0s` |
| Vercel | — | 기록에 `boxShadow` 없음 |

→ **버튼 5종도 `box-shadow`만 제거한다.** `filter: brightness` · `background` 변화는
규칙 3("바뀌는 것은 색뿐")에 맞으므로 그대로 둔다. **승인받아 범위를 3 → 8건으로 늘렸다.**

---

## ⚠️ 측정 기준선도 무력화된다 — 4단계 누적표와 비교하지 말 것

5단계 시작 시점에 **서버 데이터가 바뀌어 있었다.**

| | 4단계 측정 때 | 5단계 시작 때 |
|---|---|---|
| `.post-card` | 12개 | **20개** |
| 성과 게시물 표 행 | 4행 | **1행** |
| 피드 1440 `docH` | 2963 | **2572** |
| 성과 1440 `docH` | 1523 | **1447** |

전환 시간은 레이아웃을 바꿀 수 없는데도 −391px이 나왔다. **코드가 아니라 콘텐츠 탓이었다.**

**그래서 5단계부터는 `git stash`로 같은 순간에 before/after를 잰다.**
(2단계에서 쓰던 방법으로 돌아간다. 커밋 간 절대 비교는 데이터가 바뀌면 무의미하다.)

> **(0)번 규칙의 확장**: 무력화되는 것은 *판별 기준*만이 아니다. **측정 기준선도 무력화된다.**
> 11절 누적표의 2~4단계 수치는 그때의 데이터 위에서 잰 것이다.
> **6단계 기준선으로 쓰려면 6단계 시작 직전에 다시 재야 한다.**

---

## 묶음 1 — 전환 시간 3종 토큰 ✅ 완료

```css
--duration-sm: 150ms;   /* 색 · 테두리 */
--duration-md: 200ms;   /* 그림자 · 필터 */
--duration-lg: 280ms;   /* 레이아웃 · 큰 이동 */
```

**42개 규칙 / 77개 시간 토큰 치환** (전체 46규칙 중 홈 4개 제외)

| 지금 | 토큰 수 | → | 이동 |
|---|---:|---|---|
| 160ms | 59 | `--duration-sm` | **−10ms** |
| 200ms | 14 | `--duration-md` | 0 |
| 220ms (`.app-nav__links` 드로어 폭) | 1 | `--duration-md` | −20ms |
| 260ms (`.photo-dialog__image`) | 3 | `--duration-lg` | +20ms |

**홈 4규칙 8토큰은 값을 건드리지 않았다** — `.home-hero__cta` · `.home-hero__link` ·
`.feature-card` · `.feature-card__arrow` (6-1절이 "홈 — 별도"로 정했다).
단 묶음 4의 `@media (hover: hover)` 감싸기에는 포함한다.

`timing-function`은 손대지 않았다 — `ease` ×83 · `cubic-bezier(0.22,0.68,0.24,1)` ×2(둘 다 홈).

### 검증 결과

- **세로 0** — `git stash`로 같은 순간 비교. 16개 조합의 `docH`·`sumH`·보이는 요소 수가 **전부 동일**
- 화면 전환값: `0.16s` → `0.15s`, `0.22s` 사라짐. 남은 `0.25s`·`0.28s`는 **홈에만**
- 다이얼로그 안: `.photo-dialog__image` `0.26s → 0.28s` ✓ · 드로어 `.app-nav__links` `0.22s → 0.2s` ✓
- 파일에 남은 리터럴 시간 8개 = 홈 4규칙의 것뿐
- `pnpm verify` 4종 통과

---

## 묶음 2 — 호버 규칙 위반 제거 (도구 8건)

| 줄 | 선택자 | 지울 것 | 남길 것 |
|---|---|---|---|
| 893 | `.post-card:has([data-post-id]:hover)` | `transform` · `box-shadow` | `border-color: var(--accent)` |
| 876 | `.post-card` `transition` | `transform` · `box-shadow` 항목 | `border-color` 항목만 |
| 2812 | `.leaderboard-post__open:hover .thumb` | `box-shadow` | 규칙이 비면 삭제 |
| 282 | `.primary-action, .save-action` | `box-shadow` | `filter: brightness(1.06)` |
| 944 | `.feed-empty__cta` | `box-shadow` | `filter` |
| 967 | `.settings-card__cta` | `box-shadow` | `filter` |
| 2039 | `.photo-dialog__cta` | `box-shadow` | `background: var(--accent-strong)` |
| 2643 | `.auth__submit` | `box-shadow` | `filter` |

**홈 4건은 그대로 둔다** (1300 · 1500 · 1501 · 1562).

⚠️ **`@media (prefers-reduced-motion: reduce)` 블록도 함께 정리한다.**
`.post-card`의 transform이 사라지면 해제 규칙이 죽은 코드가 된다. `.feature-card` 줄은 남긴다.

⚠️ `.settings-card__cta--soon:hover { filter: none; box-shadow: none; }`(970)은 **해제용**이라
위반이 아니다. 부모의 `box-shadow`가 사라지면 이 줄에서도 함께 뺀다.

---

### 검증 결과

**세로 0** — `git stash` 같은 순간 비교에서 16개 조합이 묶음1 측정과 완전히 동일.

**호버 반응** (전환을 끄고 실측):

| 대상 | before | after |
|---|---|---|
| `.post-card` 테두리 | `rgb(237,233,246)` | **`rgb(122,63,242)`** ✅ 색은 그대로 바뀐다 |
| `.post-card` 이동 | `matrix(1,0,0,1,0,-3)` | **`none`** ✅ 제거됨 |
| `.post-card` 그림자 | accent 1px 링 + `0 14px 28px -18px` | **`0 1px 3px` (정지 상태 그대로)** ✅ |
| 성과 표 행 제목 | `rgb(37,32,74)` | `rgb(122,63,242)` — **색 호버는 유지** ✅ |
| 성과 썸네일 그림자 | `0 8px 18px -10px` | **`none`** ✅ |
| `.refresh-button` | — | 색만 바뀌고 그림자 `none` ✅ |

`pnpm verify` 4종 통과.

### ⚠️ 측정 방법 — 호버 검증에는 전환을 꺼야 한다

headless Chrome에서 **CSS transition이 진행되지 않아 계산값이 시작값에 머문다.**
호버 직후 `transform`이 `matrix(1,0,0,1,0,0)`(이동 0), `box-shadow`가 alpha 0으로 읽혀
**"호버가 안 걸린다"고 오판했다.** 실제로는 `:hover`도 `:has()`도 정상 매칭 중이었다.

```js
await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
```

**이 한 줄을 넣고 재면 최종 상태가 바로 나온다.** 앞으로 호버·상태 변화를 잴 때는 항상 이렇게 한다.

---

## 묶음 3 — 호버 신설 6종 + 비대칭 전환

### 3-1. 호버 신설 (6-4절)

| 선택자 | 개수 | 규칙 | 방식 |
|---|---:|---|---|
| `.gallery-photo__hit` | 12 | 면 — 미묘하게 | 사진 위 오버레이 밝기 |
| `.leaderboard-summary__card` | 3 | 면 — 미묘하게 | 배경 휘도 차 0.01~0.05 |
| `.leaderboard-chart__tab` | 3 | 글자 — 뚜렷하게 | `--accent` |
| `.app-nav__brand` | 1 (전 화면) | 글자 — 뚜렷하게 | `--accent` |
| `.model-picker__summary` | 2 | 글자 — 뚜렷하게 | `--accent` |
| `select` (클래스 없음, 스튜디오) | 3 | 테두리 | `.leaderboard-period select:hover`와 동일하게 |

⚠️ **`.gallery-photo__hit`의 기본 규칙을 건드리면 안 된다.** `verify-a11y.ts`가
`background === "transparent"` · `border`/`padding`/`font`/`min-height`/`inset` 초기화를 검사한다.
**`:hover`에만 배경을 준다.**

### 3-2. 비대칭 전환 (6-3절) — 진입 0s / 이탈 150ms

```css
.대상:hover { transition-duration: 0s; }
```

적용: `.post-card` · `.post-card__open` · `.leaderboard-post__open` · `.gallery-photo__hit` ·
`.region-picker__option` · `.account-menu__item` · `.leaderboard-summary__card`

**버튼·탭·칩에는 적용하지 않는다.** ⚠️ 의도를 모르면 지우기 쉬운 한 줄이라 **반드시 주석을 단다.**

---

## 묶음 4 — `@media (hover: hover)` 63개 전부 감싸기

**마지막에 한다** — 묶음 3에서 신설한 호버까지 함께 감싸야 한다.
우선순위 3단(24 · 21 · 18)을 **한 커밋에** 처리한다. 쪼개면 중간 상태가 남는다.

**홈 소속 3개도 감싼다** — 터치 눌러붙음은 장르와 무관한 결함이다 (6-5절).

각 규칙이 **있는 자리에서** 감싼다. 파일 끝으로 옮기면 cascade가 바뀌어 색이 뒤집힐 수 있다.

---

### 검증 결과

| 항목 | 결과 |
|---|---|
| **`@media (hover: hover)` 안의 `:hover` 선택자** | **77개** |
| **밖에 남은 `:hover` 선택자** | **0개** ✅ |
| `@media (hover: hover)` 블록 수 | 57 (연속된 규칙은 한 블록으로 묶었다) |

**쪼개야 했던 규칙 2건** — 선택자 목록에 `:hover`가 아닌 것이 섞여 있어 통째로 감싸면
터치에서 그 부분까지 죽는다.

| 규칙 | 왜 쪼갰나 |
|---|---|
| `.region-picker__option:hover, .region-picker__option[data-active="true"]` | `[data-active]`는 **선택 상태**라 터치에서도 보여야 한다 |
| `.feature-card…:hover, …:active, …:hover .arrow` (reduced-motion 안) | `:active`는 터치에서도 발생한다 |

**터치 눌러붙음 — before/after 쌍**

| 대상 | before (감싸기 전) | after (감싼 뒤) |
|---|---|---|
| `.demo-account` 탭 | `rgb(255,255,255)` → **`rgb(241,233,255)` 로 남음** | **`rgb(255,255,255)` 그대로** ✅ |
| `.gallery-photo__hit` 탭 | — | `rgba(0,0,0,0)` 그대로 ✅ |

**마우스에서는 호버가 그대로 산다** — `.gallery-photo__hit` `rgba(0,0,0,0)` → `rgba(255,255,255,0.1)` ✅

**세로 0** — 16개 조합이 묶음1·2·3 측정과 완전히 동일. `pnpm verify` 4종 · `tsc` 통과.

---

## 묶음 5 — 호버는 있는데 전환이 없는 11곳 ✅ 완료 (`3325a88`)

⚠️ **감싸는 대상과 붙이는 자리가 다르다.**
`transition`은 `:hover`가 아니라 **기본 규칙**에 붙는다. 따라서 `@media (hover: hover)` 안에
들어가지 않는다 — 감쌀 대상이 아니라 **위치만 맞추면 되는** 일이다.
(묶음 3-2에서 `.region-picker__option` 등 셋에 한 것과 같은 처리다.)

**오탐을 걸러낸 방법**: 정적 파서는 16개를 뱉었지만 **부모 규칙이 전환을 보유한 5개**가
섞여 있었다. **같은 조상 클래스로 요소를 만들어 `getComputedStyle().transitionDuration`을
직접 읽는 방법**으로 11곳을 확정했다 — 파서가 아니라 브라우저가 판정하게 했다.

### 예상표와 실측 — **11/11 일치**

| # | 선택자 | 호버가 바꾸는 것 | 붙인 선언 | 실측 |
|---|---|---|---|---|
| 1 | `.model-picker__check` | `border-color` · `color` | `border-color, color` | `0.15s, 0.15s` ✅ |
| 2 | `.studio-steps__name--link` | `color` | `color` | `0.15s` ✅ |
| 3 | `.app-menu__link` | `background` · `color` | `background-color, color` | `0.15s, 0.15s` ✅ |
| 4 | `.app-nav__menu-toggle` | `background` | `background-color` | `0.15s` ✅ |
| 5 | `.app-nav__withdraw` | `color` | `color` | `0.15s` ✅ |
| 6 | `.confirm-dialog__cancel` | `background` | `background-color` | `0.15s` ✅ |
| 7 | `.confirm-dialog__confirm` | `filter` | `filter` | `0.15s` ✅ |
| 8 | `.leaderboard-refresh` | `border-color` · `background` | `border-color, background-color` | `0.15s, 0.15s` ✅ |
| 9 | `.leaderboard-accounts__manage` | 〃 | 〃 | `0.15s, 0.15s` ✅ |
| 10 | `.leaderboard-period select` | 〃 | 〃 | `0.15s, 0.15s` ✅ |
| 11 | `.leaderboard-post-dialog__close` | `border-color` · `background` · `color` | `border-color, background-color, color` | `0.15s ×3` ✅ |

**`all`은 쓰지 않았다** — 레이아웃 속성까지 전환 대상이 되어 예상 못 한 움직임이 생긴다.
**비대칭 전환은 붙이지 않았다** — 11곳이 전부 버튼·링크·select다 (6-3절).

### 검증 결과

| 항목 | 결과 |
|---|---|
| 세로 18조합 | **전부 0** (`git stash` 같은 순간 비교) |
| stash 반영 확인 | `.app-nav__withdraw` `transition-duration` = `0s` — **before가 진짜 before** |
| `@media (hover: hover)` 밖 `:hover` | **0개** (안 77 / 블록 57 — 묶음 4에서 그대로) |
| `pnpm verify` 4종 · `tsc --noEmit` | 통과 |

### ⚠️ 확인 대화상자 `filter` 전환 — 열어서 깜빡임을 쟀다

`.confirm-dialog__confirm`은 매번 `createElement`로 새로 만들어진다.
**새로 삽입된 요소의 첫 스타일 계산에서는 전환이 발동하지 않는다.**

`native-shell` + `promhub:toggle-app-menu`로 계정 메뉴를 열고 **탈퇴를 실제로 눌러**
대화상자를 띄운 뒤, `MutationObserver`로 **삽입 시점부터** 610ms 동안 14표본:

| | 값 | 변화 |
|---|---|---|
| `filter` | `none` | 0 |
| 확인 배경 | `rgb(179, 38, 30)` | 0 |
| 취소 배경 | `rgb(255, 255, 255)` | 0 |

**서로 다른 상태 1개 → 깜빡임 없음. 전환을 그대로 둔다.**
(확인 버튼은 누르지 않았다 — 매번 취소로 닫아 계정은 그대로다.)

---

## 검증 (모든 묶음 공통)

| 항목 | 방법 |
|---|---|
| **세로 0** | `git stash`로 **같은 순간** before/after. 18개 조합. 1px이라도 변하면 멈춘다 |
| 전환 값 | 화면 분포가 150/200/280ms(+홈 250/280)만 남는가 |
| **터치 눌러붙음** | `hasTouch: true` 컨텍스트를 따로 띄워 호버 후 탭 이동 시 색이 남지 않는지 |
| 호버 신설 | 6종에 **실제로 마우스를 올려** 계산값 전후 비교 (CSS만 읽지 말 것) |
| 스크립트 | `pnpm verify` 4종 · `pnpm exec tsc --noEmit` |

**커밋만 하고 푸시하지 않는다.**
