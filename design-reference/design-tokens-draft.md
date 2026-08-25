# 디자인 토큰 규칙표 — 초안

작성 2026-08-26 · 상태 **초안(적용 전)** · 코드 미수정

경쟁 4곳(Linear·Vercel·Stripe·Figma) 실측 결과를 근거로, 우리 CSS를 실제로 세어 만든 정리안이다.
**적용은 다음 단계에서 한다.** 이 문서는 "무엇을 어떤 값으로 바꿀지"를 확정하기 위한 것이다.

원자료: `scratchpad/design-audit/` (사이트별 JSON 22개 + 스크린샷)
현재 상태: `scratchpad/design-audit/before/` (5화면 × 3폭 = 15장)

---

## 0. 먼저 — 앞선 조사에서 잘못 알려진 수치 3건

경쟁사 조사는 **성과 대시보드 한 화면만 런타임 측정**한 것이었다.
이번에 CSS 원본 전체(3198줄)를 파싱하니 세 값이 달랐다. 계획을 세우기 전에 바로잡는다.

| 항목 | 앞선 보고 | 실제 (CSS 원본 전수) | 차이 |
|---|---|---|---|
| font-size 종류 | 17종 | **28종 + clamp 8개** | 훨씬 심각 |
| 경계선 굵기 | 2종 (1px·2px) | **6종** (1px·1.5px·2px·2.5px·3px·5px) | 3배 |
| 콘텐츠 상한 | **없음** | **`--shell-max: 1560px` 이미 있음** | 정반대 |

**상한 건이 특히 중요하다.** 우리는 상한이 없는 게 아니라 **1560px로 걸려 있고**, 6개 화면 전부에
`width: min(var(--shell-max), 100%)` 형태로 적용돼 있다. 1440px 노트북에서는 절대 발동하지 않아
"없는 것처럼" 보였을 뿐이다. 3절은 이 사실 위에서 다시 쓴다.

또 하나 — **스켈레톤이 이미 있다.** `.leaderboard-skeleton`(대시보드), `.gallery-photo--skeleton`(사진첩)이
`gallery-pulse` 애니메이션과 함께 존재한다. 앞선 로딩 측정에서 0으로 나온 건 홈 화면을 쟀기 때문이다.

---

## 1. 타이포

### 1-1. 지금 — font-size 28종 + clamp 8개, 선언 312개

| px | 선언 수 | 대표 선택자 |
|---|---|---|
| 12 | **43** | `.field > span`, `.studio-models__hint`, `.channel-card__note`, `.model-dropdown__title` |
| 13 | **37** | `.studio-steps__name`, `.post-card__content`, `.settings-card__cta`, `.complete-panel__note` |
| 12.5 | **28** | `.studio-head__topic`, `.media-actions button`, `.ghost-action`, `.channel-card__result` |
| 11 | **28** | `.studio-slot__box`, `.app-tabbar__label`, `.home-hero__eyebrow`, `.pagination` |
| 10 | **25** | `.studio-eyebrow`, `.studio-badge`, `.publish-group__label`, `.channel-card__mark` |
| 10.5 | 18 | `.studio-steps__mark`, `.post-card__meta`, `.photo-dialog__esc`, `.account-menu__province` |
| 11.5 | 17 | `.studio-slot__name`, `.edit-block__hint`, `.publish-legend`, `.crop__warning` |
| 14 | 15 | `.app-nav__link`, `.gallery__count`, `.channel-card__name`, `.confirm-dialog__message` |
| 15 | 15 | `.post-card__title`, `.home-hero__cta`, `.role-card__title`, `.auth__field input` |
| 13.5 | 13 | `.field input`, `.primary-action`, `.feed-link`, `.app-menu__link` |
| 16 | 10 | `.studio-models__title`, `.home-hero__lead`, `.studio-slot__change` |
| 9 | 10 | `.studio-models__card > span`, `.home-mock__time`, `.home-mock__badge` |
| 18 | 8 | (제목 계열) |
| 17 | 6 | `.studio-head__title`, `.feed-head__title`, `.settings-head__title`, `.notice__title`, `.app-nav__name` |
| 9.5 | 5 | `.brief-photo__eyebrow`, `.cut__label`, `.crop__label` |
| 20 | 5 | `.complete-panel__title`, `.post-dialog__title` |
| 28 | 4 | (큰 제목) |
| 14.5 | 3 | `.settings-card__title` |
| 21 · 24 | 각 2 | |
| 8 · 19 · 22 · 30 · 34 · 38 · 15.5 | 각 1 | |
| `0.76rem` (=12.16px) | 1 | |
| clamp() | 8 | 아래 1-3 |

**소수점 7종(9.5·10.5·11.5·12.5·13.5·14.5·15.5)이 85회.** 전체의 27%다.

### 1-2. 소수점 값의 정체 — clamp·em 연쇄가 아니다

가설과 달리 **전부 손으로 쓴 리터럴이다.**

```css
.studio-head__topic { font-size: 12.5px; }     /* 계산 결과 아님 */
.studio-models__card strong { font-size: 12.5px; }
.settings-card__title { font-size: 14.5px; }
```

`:root`에 **폰트 토큰이 하나도 없다**(71개 변수 중 색·간격·그림자만 있음).
그래서 새 요소를 만들 때마다 "이건 13보다 조금 작게" 하며 12.5를 적어 넣은 결과다.
**연쇄를 끊는 방법은 토큰을 만드는 것 하나뿐이다.**

### 1-3. clamp 8개 — 실제 계산값

| 선택자 | clamp | 1440px에서 |
|---|---|---|
| `.leaderboard-head h1` | `clamp(30px, 3.2vw, 48px)` | **46.08px** ← 앞선 조사의 46.08 정체 |
| `.home-hero__title` | `clamp(2.1rem, 3.9vw, 3.375rem)` | 54px (상한) |
| `.home-hero__title` @≤800 | `clamp(2rem, 5.4vw, 2.6rem)` | — |
| `.home-hero__title` @≤520 | `clamp(1.7rem, 8.4vw, 2.15rem)` | — |
| `.home-mock--feed .home-mock__headline` | `clamp(24px, 7.4cqw, 38px)` | 컨테이너 기준 |
| `.home-mock--short .home-mock__headline` | `clamp(17px, 9.5cqw, 24px)` | 컨테이너 기준 |
| `.home-mock__text` | `clamp(17px, 1.5vw, 21px)` | 21px (상한) |
| `.studio-*` | `clamp(20px, 2.5vw, 30px)` | 30px (상한) |

`vw` 기반 3개는 폭마다 값이 달라져 **같은 화면에서도 46.08 / 43.2 / 38.4처럼 소수점이 생긴다.**
`cqw` 기반 2개(home-mock)는 컨테이너 쿼리라 시안 재현에 직결되므로 **건드리지 않는 쪽을 권한다**.

### 1-4. 역할 세기 — 우리 화면에는 몇 개가 있나

토큰 이름을 네 곳에서 베끼지 않기 위해, 선택자 이름을 역할별로 묶어 셌다.

| 역할 | 우리 선택자 예 | 현재 크기들 |
|---|---|---|
| 아이브로 (mono·대문자·자간 넓음) | `.studio-eyebrow` `.gallery__eyebrow` `.leaderboard-eyebrow` `.home-workflow__label` `.notice__label` | 9 · 9.5 · 10 |
| 캡션·메타 (보조 정보) | `.post-card__meta` `.photo-dialog__esc` `.account-menu__province` `.studio-slot__name` | 10.5 · 11 · 11.5 |
| 작은 본문 (설명·힌트) | `.channel-card__note` `.studio-models__hint` `.studio-head__topic` | 12 · 12.5 |
| 본문 | `.post-card__content` `.post-dialog__content` `.auth__guide-detail` | 13 · 13.5 |
| 강조 본문·입력 | `.field input` `.auth__field input` `.home-hero__cta` | 13.5 · 15 |
| 카드 제목 | `.post-card__title` `.settings-card__title` `.role-card__title` `.studio-models__title` | 14.5 · 15 · 16 |
| 섹션 제목 | `.studio-head__title` `.feed-head__title` `.app-nav__name` `.home-features__title` | 17 · 19 · 20 |
| 화면 제목 | `.leaderboard-head h1` `.home-hero__title` `.auth__title` `.complete-panel__title` | 20 · 24 · 28 · clamp |
| 수치 (mono·큰 숫자) | `.leaderboard-summary__value` | clamp(28,3vw,42) |

**역할 9개.** 여기에 `-strong` 변형이 필요한 곳은 본문·카드 제목·캡션 3개다.

### 1-5. 바꿀 값 — 선택지 3안

Figma 방식(역할 하나당 토큰 하나, `-strong`은 weight만 교체)으로 짠다.

#### A안 — 최빈값 존중 (7종)

우리가 실제로 가장 많이 쓴 값을 축으로 삼는다. **이동량이 가장 작다.**

```css
:root {
  /* 크기 weight/행간 자간 */
  --text-eyebrow:      500 10px/1.5  0.12em;   /* mono, 대문자 */
  --text-caption:      400 11px/1.5  0;
  --text-body-sm:      400 12px/1.6  0;
  --text-body:         400 13px/1.6  0;
  --text-body-strong:  600 13px/1.6  0;
  --text-title-sm:     600 15px/1.45 -0.01em;  /* 카드 제목 */
  --text-title:        700 17px/1.35 -0.02em;  /* 섹션 제목 */
  --text-display:      700 32px/1.15 -0.03em;  /* 화면 제목 */
}
```

**A안 흡수 매핑 — 전체 28값**

| 현재 | → | 이동 | 선언 수 |
|---|---|---|---|
| **12** | 12 | 0 | 43 |
| **13** | 13 | 0 | 37 |
| 12.5 | 12 | −0.5 | 28 |
| **11** | 10 | **−1** | 28 |
| **10** | 10 | 0 | 25 |
| 10.5 | 10 | −0.5 | 18 |
| 11.5 | 12 | +0.5 | 17 |
| 14 | 13 | **−1** | 15 |
| **15** | 15 | 0 | 15 |
| 13.5 | 13 | −0.5 | 13 |
| 16 | 15 | **−1** | 10 |
| 9 | 10 | **+1** | 10 |
| 18 | 17 | **−1** | 8 |
| **17** | 17 | 0 | 6 |
| 9.5 | 10 | +0.5 | 5 |
| 20 | 21 | **+1** | 5 |
| **28** | 32 | **+4** ⚠ | 4 |
| 14.5 | 15 | +0.5 | 3 |
| **21** | 21 | 0 | 2 |
| **24** | 21 | **−3** ⚠ | 2 |
| 22 | 21 | −1 | 1 |
| 15.5 | 15 | −0.5 | 1 |
| 12.16 (`0.76rem`) | 12 | −0.16 | 1 |
| **19** | 17 | **−2** ⚠ | 1 |
| **30** | 32 | **+2** ⚠ | 1 |
| **34** | 32 | **−2** ⚠ | 1 |
| **38** | 32 | **−6** ⚠ | 1 |
| **8** | 10 | **+2** ⚠ | 1 |

### 세 안 비교 (실제 계산)

| | 값 | 변화 없음 | ≤0.5px | 1px | 2px | 3px+ | **≤1px 누적** | 총 이동 | 평균 |
|---|---|---|---|---|---|---|---|---|---|
| **A** | 10/12/13/15/17/21/32 | **128 (42%)** | 86 | 77 | 4 | 7 | **96%** | 156px | **0.52px** |
| **B** | 10/12/15/18/24/32 | 93 (31%) | 73 | 107 | **22** | 7 | 90% | 209px | 0.69px |
| **C** | 10/12/14/17/20/25/32 | 94 (31%) | 85 | 113 | **5** | **5** | **97%** | 183px | 0.60px |

총 302개 선언 기준.

- **A안**: 그대로 두는 선언이 가장 많다(128개). 다만 `11→10`(28개)이 −1px 움직인다.
- **B안**: 2px 이동이 22개로 가장 많다. 본문 단(13·14)이 사라져 밀도 높은 스튜디오 화면에서 답답해질 수 있다.
- **C안**: **1px 이하 누적이 97%로 가장 높고 3px+ 이탈도 5개로 가장 적다.** 대신 우리 최빈값 13(37회)이 12 또는 14로 갈린다.

> **결정 필요.** A와 C의 차이는 크지 않다(총 이동 156 vs 183px).
> **A는 "지금 쓰는 값을 최대한 유지", C는 "비율이 정연"** 이라는 성격 차이로 보고 화면을 보고 정하는 편이 낫다.
> ⚠ 표시한 7개(28·24·19·30·34·38·8)는 어느 안이든 눈으로 확인이 필요하다.

### 1-6. line-height — 84%가 미지정

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| font-size 선언 **312개** 중 line-height 선언 **50개**. 나머지 262개(84%)가 브라우저 기본값(≈1.2). 지정된 것도 19종(1 / 1.12 / 1.14 / 1.16 / 1.2 / 1.24 / 1.25 / 1.3 / 1.35 / 1.4 / 1.45 / 1.5 / 1.55 / 1.6 / 1.62 / 1.65 / 1.7 / 1.75 / 1.8) | 토큰에 묶어 **전부 명시**. 크기와 반비례:<br>10px→1.5 · 12px→1.6 · 13px→1.6 · 15px→1.45 · 17px→1.35 · 32px→1.15 | 미지정이던 262곳의 행간이 **1.2 → 1.45~1.6으로 늘어난다**. 세로 길이가 전반적으로 증가 | **가장 큰 위험.** 카드 높이·그리드 행 높이가 다 바뀐다. 특히 `.gallery-photo__title`(2줄 제한), `.leaderboard-summary__note`(≤520 2줄 깨짐), `.post-card__content` 클램프가 영향받는다 |

**단계적 적용을 권한다.** 토큰을 만들되 `line-height`는 화면별로 하나씩 켜면서 before/after를 비교하는 편이 안전하다.

### 1-7. font-weight — 6종 → 3종

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| 600 ×51 · 700 ×35 · 500 ×10 · **650 ×2** · 400 ×2 · 800 ×1 | **400 / 600 / 700** 3단. 650→700, 800→700, 500→600 | 13개 선언 변경 | 낮음. 650은 Pretendard에서 가변 축이 없으면 700으로 반올림돼 이미 700으로 렌더될 가능성 |

### 1-8. letter-spacing

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| 12종 이상 (0.12 ×9, 0.08 ×9, −0.01 ×9, 0.14 ×7, −0.02 ×7, 0.1 ×6, −0.03 ×6, 0.06 ×3, 0.05 ×3, −0.035 ×3, 0.04 ×2, −0.045 ×2 …) | 토큰에 포함. **mono 아이브로 +0.12em / 본문 0 / 제목 −0.02em / 화면 제목 −0.03em** 4단 | 약 30개 선언 | 낮음. 다만 mono 라벨의 자간은 시안 인상에 직결되므로 0.08~0.14 사이 값들을 하나로 묶을 때 눈으로 확인 필요 |

---

## 2. 여백·모양

### 2-1. 카드 padding

**"카드"의 범위를 먼저 정의한다** — 테두리 또는 배경 + radius ≥ 10px + 콘텐츠를 담는 면. 알약 버튼·칩은 제외.

| 선택자 | 현재 padding | radius |
|---|---|---|
| `.post-card` | **20px** | 12 |
| `.settings-card` | **20px** | 12 |
| `.studio-models` | 22px | 12 |
| `.leaderboard-summary__card` | 22px | 16 |
| `.leaderboard-chart` / `.leaderboard-posts` | 24px | 18 |
| `.home-workflow` | 18px 20px | 16 |
| `.role-card` | 16px | 12 |
| `.channel-card` | 15px 18px | 10 |
| `.publish-summary` | 16px 18px | 10 |
| `.render-progress` | 16px 18px | 8 |
| `.leaderboard-accounts` | 14px 16px | 14 |
| `.leaderboard-demo` | 11px 14px | 12 |
| `.leaderboard-post-dialog__copy` | 18px | 14 |
| `.feature-card` | 28px | 20 |
| `.home-mock__card` | 26px 30px 24px | 22 |

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| **13종** (11/14, 14/16, 15/18, 16, 16/18, 18, 18/20, 20, 22, 24, 26/30/24, 28) | **20px 한 값**<br>최빈값이 20(2회)·22(2회)로 갈리나, 16·18·20·22가 모두 20으로 모이면 **10개 카드가 20px**이 된다 | 카드 내부 여백이 최대 ±8px 변동. `.feature-card`(28→20)와 `.home-mock__card`(26/30/24→20)가 가장 크게 줄어든다 | **홈 히어로 목업(`.home-mock__card`)은 시안 재현물이다.** 여기는 예외로 두는 편이 안전 |

> **선택지**: ① 전부 20px ② 카드 20px + 히어로 목업 예외 ③ 큰 카드 24 / 작은 카드 16 두 단

### 2-2. radius — 20종 → 3종

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| **20종**: 999(44) · 8(17) · 50%(15) · 10(13) · 12(11) · 16(10) · 20(9) · 7(5) · 18(5) · 6(4) · 14(4) · 2(3) · 0(3) · 22(2) · 9·3·5·24·25·11(각 1) | **3종 + 특수 2**<br>`--radius-sm: 8px` (입력·작은 패널)<br>`--radius-md: 12px` (카드)<br>`--radius-lg: 20px` (다이얼로그·큰 면)<br>`999px` 알약 유지 · `50%` 원형 유지 | 6·7·9·10·11 → 8 / 14·16·18 → 12 또는 20 / 22·24·25 → 20 | **`verify-a11y.ts`가 `.gallery-photo`의 `border-radius: 12px`를 문자열로 검사한다.** 12를 유지하면 통과 |

### 2-3. 경계선 굵기 — 6종 → 1종

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| **1px ×119** · 2px ×4 · 3px ×3 · 1.5px ×3 · 2.5px ×1 · 5px ×1 | **1px 하나.** 굵기 대신 사방/한 변으로 역할 구분 | 12개 선언 | 굵은 선이 "강조" 역할을 하는 곳이 있어 대체 수단이 필요:<br>`.app-nav__link` 2px(활성 밑줄) · `.auth__tab` 2px(선택 탭) · `.studio-status`/`.app-notice` 3px(좌측 강조바) · `.role-card:has(:checked)` 1.5px+5px(선택 상태) |

> **선택지**: ① 전부 1px + 강조는 색으로 ② 1px 기본 + "강조바" 3px만 예외로 토큰화(`--border-accent: 3px`)

### 2-4. gap — 4격자 이탈

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| 총 24종. **4의 배수는 100회, 이탈이 131회로 더 많다**<br>이탈: 10(30) · 14(26) · 6(20) · 18(11) · 3(8) · 5(8) · 9(8) · 7(7) · 22(5) · 2(5) · 30·26·1(각 1) | 4격자로: **10→8 또는 12 · 14→12 또는 16 · 6→8 · 18→16 or 20 · 3→4 · 5→4 · 7→8 · 9→8 · 22→24 · 2→4 · 26→24 · 30→32** | 131개 선언. 그리드 간격이 최대 ±2px | **`gap: 1px`(1회)는 의도된 하이라인 구분선일 수 있으니 확인 필요**<br>**`.gallery-row`의 `gap: 20px`은 `verify-a11y.ts`가 문자열 검사 + 사진첩 행 높이 계산의 입력값이다. 절대 건드리면 안 된다** |

앞선 보고가 지목한 3·5·7·9·18·30은 대시보드 한 화면 값이었다. **실제 최다 이탈값은 10(30회)과 14(26회)** 로,
이 둘만 정리해도 이탈의 43%가 사라진다.

---

## 3. 콘텐츠 상한 — 이미 있다, 다만 1560px

### 3-1. 현황

```css
:root { --gutter: 56px; --shell-max: 1560px; --rail: 56px; }
@media (max-width: 800px) { :root { --gutter: 28px; --rail: 40px; } }
@media (max-width: 520px) { :root { --gutter: 20px; } }
```

| 화면 | 컨테이너 | 적용 |
|---|---|---|
| 홈 | `.home__band` | `width: min(--shell-max, 100%)` |
| 사진첩 | `.gallery` | 〃 + `padding: 34px var(--gutter) 72px` |
| 스튜디오 | `.content-studio` | 〃 |
| 피드 | `.post-feed` | 〃 |
| 설정 | `.settings-page` | 〃 |
| 성과 | `.leaderboard` | 〃 + `padding: 48px var(--gutter) 84px` |
| 헤더 | `.app-nav__inner` | 〃 |

**6개 화면 전부 이미 걸려 있다.** 1440px 노트북에서는 1440 − 112(gutter×2) = 1328px < 1560이라 발동하지 않는다.

### 3-2. 네 곳과의 비교

| | 상한 | 우리와 차 |
|---|---|---|
| Linear | 1024px | −536 |
| Vercel | 1024px | −536 |
| Stripe | 1175px (산문 컬럼 799px) | −385 |
| Figma | 있음 | — |
| **우리** | **1560px** | — |

### 3-3. 바꿀 값 — 선택지 2안

| | 지금 | 바꿀 값 | 영향 (1440px 기준) | 위험 |
|---|---|---|---|---|
| **A** | 1560 | **1280** | 1440에서도 발동 안 함(1328 < 1280? → **발동함**, 좌우 여백 각 80px 추가) | 사진첩 행 재계산 (아래 3-4) |
| **B** | 1560 | **1200** | 1440에서 좌우 120px씩 여백 | 사진첩 영향 더 큼 |
| **C** | 1560 | 유지, 대신 **본문형 화면만 별도 상한** (피드·설정·성과 = 1200) | 사진첩·홈은 그대로 | 가장 안전. 화면별로 다른 폭이 되는 게 단점 |

### 3-4. 사진첩 justified rows — 별도 검토 (중요)

`gallery.ts`의 `buildRows(photos, containerWidth, gap)`는 **컨테이너 폭을 직접 입력받아** 행 높이를 계산한다:

```
행 높이 = (컨테이너폭 − gap 합) / 그 행의 비율 합
```

`scripts/verify/verify-gallery.ts`가 폭별 컨테이너를 **하드코딩**해 검사한다:

| 뷰포트 | 기대 컨테이너 | 계산 |
|---|---|---|
| 1600px | **1488** | 1600 − 56×2 |
| 1200px | **1088** | 1200 − 56×2 |
| 800px | **744** | 800 − 28×2 |
| 520px | **480** | 520 − 20×2 |

**상한을 1280 이하로 내리면 1600px에서 컨테이너가 1488 → 1280이 되어 이 표가 깨진다.**
시안 재현 테스트(5행 347/273/282/347/273px, 컨테이너 1088 고정)는 통과하지만, "폭별 배치" 절이 실패한다.

> **권고**: 사진첩은 상한에서 **제외**하거나(C안), 상한을 바꾸면 `verify-gallery.ts`의 폭 표를 함께 갱신한다.
> 어느 쪽이든 **코드와 테스트를 같은 커밋에서** 고쳐야 한다.

---

## 4. 표면 구분 — 현황 기록만 (값 제안 없음)

지시대로 **바꾸지 않는다.** 시안을 뽑을 때 쓸 재료로 현재 상태만 적는다.

### 4-1. 카드·패널 역할을 하는 표면

| 선택자 | 배경 | 경계선 | radius | 화면 |
|---|---|---|---|---|
| `.post-card` | `--surface` | 1px `--line` | 12 | 피드 |
| `.settings-card` | `--surface` | 1px | 12 | 설정 |
| `.studio-models` | `--surface` | 1px | 12 | 스튜디오 |
| `.studio-body` | `--surface` | 1px | 12 | 스튜디오 |
| `.studio-models__card` | `--surface` | 1px | 8 | 스튜디오 |
| `.studio-slot__box` | — | 1px | 8 | 스튜디오 |
| `.model-picker` | `--surface` | 1px | 8 | 스튜디오 |
| `.draft-panel details` | `--surface` | 1px | 8 | 스튜디오 |
| `.render-progress` | `--surface` | 1px | 8 | 스튜디오 |
| `.publish-summary` | `--surface` | 1px | 10 | 스튜디오 |
| `.channel-card` | `--surface` | 1px | 10 | 스튜디오 |
| `.feature-card` | — | 1px | 20 | 홈 |
| `.home-workflow` | `--surface` | 1px | 16 | 홈 |
| `.home-mock__card` | `--surface` | 1px | 22 | 홈 |
| `.gallery-photo` | — | — | 12 | 사진첩 |
| `.gallery-audio-card` | `--surface` | 1px | 16 | 사진첩 |
| `.leaderboard-summary__card` | `--surface` | 1px | 16 | 성과 |
| `.leaderboard-chart` · `.leaderboard-posts` | `--surface` | 1px | 18 | 성과 |
| `.leaderboard-accounts` | `--surface` | 1px | 14 | 성과 |
| `.leaderboard-demo` | (틴트) | 1px | 12 | 성과 |
| `.role-card` | `--surface` | 1px | 12 | 로그인 |
| `.auth` | `--surface` | 1px | 20 | 로그인 |
| `.post-dialog` · `.confirm-dialog` | `--surface` | — | 16 | 다이얼로그 |
| `.leaderboard-post-dialog` | `--surface` | — | 20 | 다이얼로그 |
| `.photo-dialog__card` | (별도) | — | 20 | 다이얼로그 |
| `.account-menu__panel` | `--surface` | 1px | 12 | 헤더 |
| `.model-dropdown__panel` | `--surface` | 1px | 10 | 스튜디오 |

**총 27개 면.** 이 중 26개가 `--surface`(= 흰색)이고, 지면도 흰색이라 **밝기 차 0**이다.
유일한 예외는 `.leaderboard-demo`(연보라 틴트).

### 4-2. `--wash` 위계 — 어디에 걸려 있나

```css
--wash: linear-gradient(115deg, #efe6ff 0%, #e4effe 42%, #fde9f3 78%, #fbf2f8 100%);
--wash-mask: linear-gradient(to bottom, #000 0, #000 43.33%, transparent 100%);
```

**`#app::before` 하나에만 걸린다.** 화면 전체를 덮는 300px 높이의 그라디언트 띠이고,
카드나 패널에는 붙지 않는다.

| 화면 | opacity | height |
|---|---|---|
| 홈 | **1** | 300px |
| 피드 | **0.5** | 220px |
| 스튜디오 | **0.28** | 160px |
| 사진첩·성과·설정·로그인 | `display: none` | — |

즉 **위계는 "카드 표면"이 아니라 "화면 상단 배경 띠"의 농도**다.
사진첩·성과 화면에는 워시가 아예 없어, 순백 지면 위 순백 카드가 그대로 드러난다.

---

## 5. 움직임

### 5-1. transition 시간 — 6종 → 3종

| 값 | 선언 수 | 쓰이는 곳 |
|---|---|---|
| **160ms** | 26 | 대부분의 색·테두리 전환. `.app-nav__link` `.gallery-tab` `.field input` `.studio-slot__change` `.demo-account` … |
| **200ms** | 9 | `.primary-action`(filter+shadow) `.channel-card` `.home-hero__link` `.post-card`(transform) `.feature-card`(border) |
| 220ms | 1 | `.app-nav__links` (드로어 폭) |
| 250ms | 2 | `.feature-card__arrow`(transform) `.home-hero__cta`(shadow) |
| 260ms | 1 | `.photo-dialog__image` (opacity+filter+transform) |
| 280ms | 1 | `.feature-card` (transform+shadow) |

| 지금 | 바꿀 값 | 영향 | 위험 |
|---|---|---|---|
| 6종 (160·200·220·250·260·280ms). 220과 250, 250과 260은 눈으로 구분 불가 | **3종 토큰**<br>`--duration-sm: 150ms` (색·테두리)<br>`--duration-md: 200ms` (그림자·필터)<br>`--duration-lg: 280ms` (레이아웃·큰 이동)<br>160→150, 220·250·260→200 또는 280 | 40개 선언 | 낮음. `.app-nav__links`의 220ms(드로어 폭)만 체감이 달라질 수 있어 확인 필요 |

timing-function은 `ease`가 대부분이고 `cubic-bezier(0.22, 0.68, 0.24, 1)`가 2곳(`.feature-card`, `.feature-card__arrow`)이다.
**네 곳도 timing은 1~2종만 썼다**(Linear `ease`, Figma `ease` ×116). 지금 상태로 충분하다.

### 5-2. 호버 규칙 — 문서에 명시할 것

네 사이트 실측에서 나온 규칙이다. **다섯 곳 중 예외가 하나도 없었다.**

```
호버 규칙
1. transform 으로 들어올리지 않는다.        (5곳 중 0곳이 사용)
2. 그림자를 새로 만들지 않는다.              (5곳 중 0곳이 사용)
3. 색만 바꾼다 — 배경 · 테두리 · 글자.
4. 변화량은 휘도 차 0.01 ~ 0.05.
   (Linear 카드 +0.009 / Vercel 카드 −0.044)
5. 전환은 --duration-sm.
```

**우리 위반 사례 2건**
- `.post-card` — `transform 200ms` + `box-shadow` 호버 (규칙 1·2 위반)
- `.leaderboard-post__open:hover .leaderboard-post__thumb` — 호버 시 `box-shadow: 0 8px 18px -10px` 생성 (규칙 2 위반, blur 18px)
- `.feature-card` — `transform 280ms` + shadow (규칙 1·2 위반)

> 이 3건은 **의도된 홈 화면 연출**일 수 있다. 규칙을 적용할지 예외로 둘지 결정 필요.

### 5-3. 호버 반응이 없는 요소

CSS 원본의 `:hover` 기반 선택자 **63개**를 화면별 상호작용 요소에 매칭한 결과.

| 화면 | 상호작용 요소 | 호버 있음 | **없음** |
|---|---|---|---|
| 홈 | 9 | 8 | **1** |
| 사진첩 | 30 | 17 | **13** |
| 스튜디오 | 16 | 10 | **6** |
| 피드 | 22 | 21 | **1** |
| 성과 | 8+ | 6 | **2+** |

**호버가 없는 요소 목록**

| 선택자 | 개수 | 화면 | 비고 |
|---|---|---|---|
| `.gallery-photo__hit` | **12** | 사진첩 | 사진 카드 전체. 가장 큰 구멍 |
| `.app-nav__brand` | 5 (전 화면) | 전부 | 로고 버튼 |
| `select` (클래스 없음) | 3 | 스튜디오 | `.leaderboard-period select`만 호버 있음 |
| `.model-picker__summary` | 2 | 스튜디오 | `<summary>` 아코디언 |
| `.leaderboard-chart__tab` | 3 | 성과 | 지표 탭 — 63개 목록에 없음 |
| `.leaderboard-summary__card` | 3 | 성과 | 요약 카드 — 63개 목록에 없음 |

성과 화면 스캔은 데이터 로딩 전에 실행돼 8개만 잡혔다. 지표 탭·요약 카드는 **CSS 원본에 `:hover` 규칙이 없음**으로 확인했다.

### 5-4. Linear의 비대칭 전환 — 쓸지 판단

Linear 카드는 `transition-duration`이 정지 상태 0.15s / **호버 중 0s**다.
가리키면 즉시 켜지고, 떼면 150ms에 걸쳐 꺼진다.

| | 장점 | 단점 |
|---|---|---|
| **쓴다** | 반응이 즉각적으로 느껴진다. 목록을 빠르게 훑을 때 잔상이 안 생긴다 | 구현이 `:hover { transition-duration: 0s }` 한 줄이지만, 이해 못 한 사람이 지우기 쉽다. 주석 필수 |
| **안 쓴다** | 규칙이 단순하다. 네 곳 중 3곳은 대칭이다 | 목록 항목을 빠르게 지나갈 때 색이 늦게 따라온다 |

> **권고**: 목록형 요소(피드 카드·사진첩 사진·표 행)에만 적용하고 버튼에는 쓰지 않는 쪽.
> 다만 **결정은 화면을 보고** 하는 편이 낫다.

### 5-5. `@media (hover: hover)` 로 감쌀 선택자

앱이 WebView라 터치 기기에서 호버가 눌러붙는다. **현재 0곳이 감싸여 있다** (Linear 23, Vercel 49).

전체 63개 중 **터치에서 눌러붙으면 눈에 띄는 것**을 우선순위로 나눴다.

**1순위 — 배경·테두리가 바뀌어 눌러붙으면 확실히 보이는 것 (24개)**
```
.post-card                         .post-card:has([data-post-id])
.post-card__open                   .post-card__title[data-post-id]
.post-card__image[data-post-id]    .feature-card[data-status="ready"]
.feature-card--pink[data-status="ready"]
.feature-card[data-status="ready"] .feature-card__arrow
.gallery-tab                       .gallery-chip
.gallery__more                     .role-card
.demo-account                      .channel-card__action
.studio-slot__change               .model-picker__check
.media-actions button              .crop-chip
.crop__anchor                      .region-picker__option
.region-picker__fallback           .account-menu__item
.leaderboard-post__open .leaderboard-post__thumb
.leaderboard-post__open .leaderboard-post__title
```

**2순위 — 버튼류 (색만 바뀜, 21개)**
```
.primary-action    .save-action      .ghost-action     .edit-block__action
.cut__action       .publish-panel__back                .auth__submit
.auth-signed__logout                 .feed-empty__cta  .feed-link
.settings-card__cta                  .settings-card__cta--soon
.refresh-button    .pagination button                  .leaderboard-refresh
.leaderboard-accounts__manage        .leaderboard-period select
.confirm-dialog__cancel              .confirm-dialog__confirm
.home-hero__cta    .home-hero__link
```

**3순위 — 헤더·닫기 버튼 (18개)**
```
.app-nav__link           .app-nav__link--preparing   .app-nav__login
.app-nav__logout         .app-nav__withdraw          .app-nav__menu-toggle
.app-menu__link          .account-menu__trigger      .account-menu__item--danger
.post-dialog__close      .photo-dialog__close        .photo-dialog__cta
.leaderboard-post-dialog__close      .draft-tags__add  .draft-tags__remove
.studio-steps__name--link            .crop-chip[data-active="true"]
```

> `:active` 규칙은 앱 전체에 **2개뿐**이다. 다만 네 사이트 모두 `:active` 반응이 없었으므로 이번 범위에서는 다루지 않는다.

### 5-6. 이번 범위 밖

- **sticky 헤더 `backdrop-filter` 누락** — `.app-nav`가 `::before`에 흰색 70%를 깔면서 `backdrop-filter`가 없어 스크롤 내용이 비친다. 지시대로 **별도 건**으로 처리.

---

## 6. 깨질 위험이 있는 곳

### 6-1. 사진첩 justified rows (최우선)

| 항목 | 내용 |
|---|---|
| **무엇** | `gallery.ts`의 `buildRows()`가 컨테이너 폭으로 행 높이를 계산 |
| **의존값** | `--gutter`(56/28/20px), `--shell-max`, `.gallery-row`의 `gap: 20px`, `TARGET_ROW_HEIGHT` |
| **검사** | `verify-gallery.ts` — 시안 5행(347/273/282/347/273px @컨테이너 1088) + 폭별 표(1600→1488 / 1200→1088 / 800→744 / 520→480) |
| **깨지는 조건** | `--gutter` 변경 · `--shell-max`를 1280 이하로 · `.gallery-row` gap 변경 |
| **대응** | 사진첩을 상한에서 제외하거나, 코드·테스트를 같은 커밋에서 갱신 |

### 6-2. `scripts/verify/` 4종이 검사하는 값

| 스크립트 | 하드코딩된 검사 대상 |
|---|---|
| **verify-a11y.ts** | `.gallery-photo`의 `border-radius: 12px` · `.gallery-row`의 `gap: 20px` · `max-width: max(140px, 62%)` · 캡션 위치 `right:14px / bottom:12px / left:14px` · `text-shadow: 0 1px 4px rgba(0,0,0,0.55)` · `outline: 2px solid var(--accent); outline-offset: 3px` **문자열 전체 일치** |
| **verify-gallery.ts** | 컨테이너 폭 표(위 6-1) · 행 구성 · 1열 전환 임계 520px |
| **verify-modal.ts** | 크롭 손실률 · 크롭 영역 좌표 (CSS 무관) |
| **labels.ts** | 문구 리터럴 (CSS 무관) |

**radius 12 · gap 20 · outline 2px/offset 3px 이 세 값은 문자열로 박혀 있다.**
토큰화하면서 `var(--radius-md)`로 바꾸면 **검사가 실패한다.** 세 가지 대응이 가능하다:

1. 해당 값들을 토큰화 대상에서 제외 (가장 간단)
2. 토큰의 실제 값을 12/20/2/3으로 맞춰 두고 verify를 `getComputedStyle` 기반으로 고침
3. verify 스크립트를 토큰 이름까지 알도록 갱신

### 6-3. auth 스타일 분산

지시에 있던 "미디어 쿼리 블록 뒤에 잘못 붙어 있는 auth 스타일(2147행)"은 **확인 결과 다르게 나왔다.**

- 2147행은 최상위(미디어 쿼리 밖)이고, 근처(1791~2831)에 미디어 블록이 없다
- 2147행 자체는 `.account-menu` 주석 줄이다

**실제 문제는 분산이다.** `.auth*` 규칙이 **6덩어리**로 흩어져 있고 사이에 다른 컴포넌트가 끼어 있다:

| 덩어리 | 줄 범위 | 사이에 낀 것 |
|---|---|---|
| 1 | 2111~2144 | → `.account-menu`(2148~) |
| 2 | 2277~2382 | → `.confirm-dialog` |
| 3 | 2438~2441 | → `.role-card` |
| 4 | 2569~2600 | → `.leaderboard`(2609~) |
| 5 | 2925~2931 | `@media (max-width: 800px)` 안 |
| 6 | 3120~3157 | `@media (max-width: 520px)` 안 |

**위험**: font-size를 일괄 치환할 때 auth 규칙 6곳을 모두 찾아야 한다. 한 곳이라도 놓치면 로그인 화면만 옛 값이 남는다.

### 6-4. 그 밖에 확인이 필요한 곳

| 항목 | 이유 |
|---|---|
| `@media (prefers-reduced-motion)` 블록 (2831~2843) | `.post-card`·`.feature-card`의 transition/transform을 무력화한다. 5-2의 호버 규칙을 적용하면 이 블록도 함께 고쳐야 한다 |
| `html.native-shell` / `html.mobile-layout` 분기 | 네이티브 셸 전용 규칙이 별도로 존재. padding·max-width를 덮어쓰는 곳이 있다 |
| `.leaderboard-chart__svg` 축 글자 9px | SVG viewBox와 함께 축소돼 800px에서 6.7px로 렌더. 폰트 토큰 적용 대상에서 **제외**해야 한다 (SVG 내부는 별도 규칙 필요) |
| `.home-mock__headline`의 `cqw` clamp 2개 | 컨테이너 쿼리 기반. 시안 재현물이라 건드리지 않는 편이 안전 |

---

## 7. 적용 순서 제안

의존 관계상 이 순서가 안전하다.

| 단계 | 내용 | 근거 |
|---|---|---|
| 1 | `:root`에 토큰 **추가만** (기존 값 안 건드림) | 되돌리기 쉬움 |
| 2 | font-size를 토큰으로 교체 — **line-height 제외** | 96%가 1px 이하 이동. 세로 길이 안 변함 |
| 3 | radius · border-width · gap 정리 | verify 3값(12/20/2px)은 제외 |
| 4 | 카드 padding 통일 | 히어로 목업 예외 여부 결정 후 |
| 5 | transition 시간 3종화 + `@media (hover: hover)` 감싸기 | 시각 변화 거의 없음 |
| 6 | **line-height 명시** — 화면 하나씩 | 가장 위험. before/after 비교 필수 |
| 7 | 콘텐츠 상한 조정 | 사진첩 verify 갱신과 같은 커밋 |

표면 구분(4절)과 sticky 헤더 backdrop-filter는 이 순서에 들어가지 않는다.

---

## 부록 — 현재 상태 스크린샷

`scratchpad/design-audit/before/` (15장)

| | 1440px | 800px | 520px |
|---|---|---|---|
| 홈 | `home-1440.png` | `home-800.png` | `home-520.png` |
| 사진첩 | `gallery-1440.png` | `gallery-800.png` | `gallery-520.png` |
| 스튜디오 | `studio-1440.png` | `studio-800.png` | `studio-520.png` |
| 피드 | `feed-1440.png` | `feed-800.png` | `feed-520.png` |
| 성과 | `dashboard-1440.png` | `dashboard-800.png` | `dashboard-520.png` |

전부 전체 페이지 캡처. 성과 화면은 `hongbo1234` 로그인 상태.

**촬영 중 발견한 것**: 800px·520px에서 `.app-nav__links` 드로어(`width: 0`, `overflow: hidden`)가 닫혀 있을 때
내부 링크가 `getBoundingClientRect()`상 228×42px로 잡힌다. 화면에는 안 보이는데 크기는 있는 상태라,
자동화·접근성 도구가 "보이는 요소"로 오판할 수 있다. 별도 확인 대상.

---

## 결정이 필요한 항목

| # | 항목 | 선택지 |
|---|---|---|
| 1 | 타이포 스케일 | A안 7종(이동 최소) / B안 6종(공격적) / C안 7종(비율) |
| 2 | 카드 padding | 전부 20 / 20 + 히어로 목업 예외 / 큰24·작은16 두 단 |
| 3 | 경계선 굵기 | 전부 1px / 1px + 강조바 3px 토큰 |
| 4 | 콘텐츠 상한 | 1280 / 1200 / 화면별 분리(사진첩 제외) |
| 5 | 비대칭 전환 | 목록형만 적용 / 전면 적용 / 안 씀 |
| 6 | 호버 규칙 위반 3건 | 규칙 적용 / 홈 연출로 예외 |
| 7 | verify 3값 충돌 | 토큰 제외 / verify를 computed 기반으로 / verify에 토큰 반영 |
