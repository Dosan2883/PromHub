# 디자인 결정 사항

작성 2026-08-26 · 상태 **확정** · 코드 미수정

`design-tokens-draft.md`의 "결정 대기 7건"에 대한 답이다.
**이후 모든 적용 작업은 이 문서를 참조한다.**

각 항목은 **결정 / 근거 / 적용 범위 / 주의** 네 칸으로 적었다.
근거의 숫자는 전부 실제로 센 값이다. 추측인 곳은 그렇다고 표시했다.

---

## ⚠️ 먼저 읽을 것 두 가지

### (1) 홈은 이 문서의 움직임 규칙에 구속되지 않는다

> **홈(랜딩)에서는 스크롤 등장 애니메이션·그라디언트 연출·큰 디스플레이 타이포를 허용한다.**
> 이 문서의 호버·전환 규칙은 **도구 화면(스튜디오·피드·사진첩·성과·설정)에만** 적용한다.
>
> **다만 토큰 체계는 공유한다.** 홈에서 새 font-size 리터럴을 쓰지 않는다는 뜻이다.
> 화려함은 배치·움직임·연출로 만들고, **값을 흩뜨려서 만들지 않는다.**
>
> 홈 전용 규칙은 나중에 따로 정한다. 그때 stripe.com·linear.app 메인을 별도 조사한다.

나중에 홈 작업을 할 때 이 문서를 읽고 "홈도 조용해야 한다"고 오해하지 않도록 앞에 둔다.

### (2) 조사 대상의 한계 — 우리가 가진 건 "조용한 쪽" 자료뿐

측정한 네 페이지는 전부 **문서·도구 화면**이다.

| 우리가 잰 것 | 재지 않은 것 |
|---|---|
| linear.app/docs | linear.app 메인 |
| vercel.com/docs | vercel.com 메인 |
| docs.stripe.com | stripe.com 메인 |
| figma.com/community | figma.com 메인 |

같은 회사의 랜딩은 훨씬 화려하다 — 그라디언트, 스크롤 등장, 3D를 쓴다.
**"transform으로 들어올리지 않는다", "그림자를 쓰지 않는다" 같은 규칙은 도구 화면에서 관찰된 것이다.**
랜딩에도 해당한다는 근거는 우리에게 없다.

규칙 한 줄로 남긴다: **"랜딩은 연출, 도구는 미묘하게."**

---

## 1. 타이포 스케일 — C안

### 결정

```
10 / 12 / 14 / 17 / 20 / 25 / 32
```

`:root`에 역할 기반 토큰을 만든다. 크기·weight·line-height·letter-spacing을 하나로 묶고,
`-strong` 변형은 **weight만** 바꾼다 (Figma 방식).

### 근거

현재 font-size **28종 + clamp 8개, 선언 312개**. `:root`에 폰트 토큰이 **0개**인 것이 근본 원인이다.

| | 값 | 변화 없음 | ≤1px 누적 | 3px+ | 총 이동 |
|---|---|---|---|---|---|
| A | 10/12/13/15/17/21/32 | 128 (42%) | 96% | **7** | 156px |
| **C (채택)** | 10/12/14/17/20/25/32 | 94 (31%) | **97%** | **5** | 183px |

A안의 강점은 "지금 값 유지"인데, **그 지금 값이 28종으로 흩어진 바로 그 값들이다.** 보존할 가치가 없다.
이동량 차이는 1.17배로 사실상 대등하고, 3px 이상 튀는 곳은 오히려 C가 적다.

### 토큰 — 역할 9개

우리 화면의 역할을 세어 정했다. 네 곳의 이름을 베끼지 않았다.

```css
:root {
  /*                     weight  size/line-height  letter-spacing  용도 */
  --text-eyebrow:        500     10px/1.5           0.12em;     /* mono·대문자 라벨 */
  --text-caption:        400     12px/1.55          0;          /* 메타·보조 */
  --text-caption-strong: 600     12px/1.55          0;
  --text-body:           400     14px/1.6           0;          /* 본문·입력 */
  --text-body-strong:    600     14px/1.6           0;
  --text-title-sm:       600     17px/1.45         -0.01em;     /* 카드 제목 */
  --text-title:          700     20px/1.35         -0.02em;     /* 섹션 제목 */
  --text-display-sm:     700     25px/1.25         -0.025em;    /* 중간 제목 */
  --text-display:        700     32px/1.15         -0.03em;     /* 화면 제목 */
}
```

**토큰 9개.** 입력 필드는 별도 토큰 없이 `--text-body`를 쓴다 — 현재 `.field input`(13.5px)과
`.auth__field input`(15px)이 둘 다 14px 단으로 모인다.

`--text-display-sm`(25px)은 현재 28px ×4 · 24px ×2, 총 6개 선언을 받는다
(`.auth__title` `.leaderboard--loading h1` 등).

> **2단계 미결 항목**: `.leaderboard-summary__value`(현재 `clamp(28px, 3vw, 42px)`, mono)를 어디에 붙일지.
> 42px은 스케일 밖이다. `--text-display`(32px)로 흡수하거나 clamp를 예외로 유지하는 두 안이 있다.
> **대시보드 요약 숫자는 크게 보이는 것이 목적**이므로 작아지는 쪽은 피한다. 2단계에서 화면을 보고 정한다.

### clamp 8개 — 도구 화면만 흡수, 홈은 유지 (내 판단)

| clamp | 소속 | 처리 | 이유 |
|---|---|---|---|
| `.leaderboard-head h1` `clamp(30,3.2vw,48)` | 성과 | **→ `--text-display` (32px)** | 도구 화면. 1440에서 46.08px이라는 소수점의 출처 |
| `.leaderboard-summary__value` `clamp(28,3vw,42)` | 성과 | **→ `--text-metric` (25px)** | 도구 화면 |
| `.leaderboard-post-dialog__head h2` `clamp(20,2.5vw,30)` | 성과 | **→ `--text-title` (20px)** | 도구 화면 |
| `.home-hero__title` `clamp(2.1rem,3.9vw,3.375rem)` ×3 (기본/800/520) | 홈 | **유지** | 홈 조항 |
| `.home-mock--feed .home-mock__headline` `clamp(24,7.4cqw,38)` | 홈 | **유지** | 홈 + `cqw` 컨테이너 쿼리. 시안 재현물 |
| `.home-mock--short .home-mock__headline` `clamp(17,9.5cqw,24)` | 홈 | **유지** | 〃 |
| `.home-mock__text` `clamp(17,1.5vw,21)` | 홈 | **유지** | 홈 |

**도구 화면 3개만 흡수한다.** `vw` 기반이라 폭마다 46.08 / 43.2 / 38.4처럼 소수점이 생기던 곳이 사라진다.
`cqw` 2개는 컨테이너 쿼리라 시안 재현에 직결되므로 손대지 않는다.

### 적용 범위

전 화면. font-size 선언 **312개 중 303개를 치환**하고 **9개를 예외로 남긴다.**

### 의도된 예외 9개 — 지우지 말 것

> 이 목록은 **"정리하다 빠뜨린 것"이 아니라 "일부러 남긴 것"** 이다.
> 스케일(10/12/14/17/20/25/32)에 맞지 않는 값이 보이더라도, 아래에 있으면 그대로 둔다.
> 사유 없이 스케일에 맞추면 각각 아래 적힌 것이 깨진다.

| # | 줄 | 선택자 | 현재 값 | 예외 사유 |
|---|---|---|---|---|
| 1 | 1263 | `.home-hero__title` | `clamp(2.1rem, 3.9vw, 3.375rem)` | **홈 조항.** 랜딩의 디스플레이 타이포는 이 문서의 규칙 밖 |
| 2 | 2945 | `.home-hero__title` @≤800 | `clamp(2rem, 5.4vw, 2.6rem)` | 〃 (같은 요소의 폭별 재정의. 셋이 한 벌이라 함께 남긴다) |
| 3 | 3109 | `.home-hero__title` @≤520 | `clamp(1.7rem, 8.4vw, 2.15rem)` | 〃 |
| 4 | 1422 | `.home-mock--feed .home-mock__headline` | `clamp(24px, 7.4cqw, 38px)` | **컨테이너 쿼리(`cqw`) 시안 재현물.** 목업 프레임 폭에 비례해야 하므로 고정 px로 바꾸면 시안이 깨진다 |
| 5 | 1423 | `.home-mock--short .home-mock__headline` | `clamp(17px, 9.5cqw, 24px)` | 〃 |
| 6 | 1441 | `.home-mock__text` | `clamp(17px, 1.5vw, 21px)` | 홈 목업 본문. 위 둘과 한 벌 |
| 7 | 2768 | `.leaderboard-chart__grid text`<br>`.leaderboard-chart__date` | `9px` | **SVG 내부 글자.** viewBox와 함께 축소돼 800px에서 6.7px로 렌더된다. 크기를 올려도 축소 문제가 남아 **별도 규칙이 필요한 건**이다. 1차 조사 "깨지는 곳 a" |
| 8 | 200 | `.studio-steps__item[data-state="done"] .studio-steps__mark::before` | `0` | **글자를 감추는 용도.** 완료된 단계에서 숫자를 지우고 체크 표시를 넣는다. 크기가 아니라 스위치다 |
| 9 | 2738 | `.leaderboard-summary__value` | `clamp(28px, 3vw, 42px)` | **대시보드 요약 숫자는 크게 보이는 것이 목적**이다. `--text-display`(32px)로 흡수하면 1440px에서 42→32로 10px 작아진다. `--text-metric` 25px 안을 되돌릴 때 이 항목을 지목해 내린 판단이므로, 일반 규칙("도구 화면 clamp는 흡수")보다 **구체적 판단이 우선한다**. ≤520 재정의(28px)도 함께 남겨 폭에 따라 규칙이 갈리지 않게 한다 |

**9번의 ≤520 재정의(3205행, 28px)도 예외에 포함된다** — 본문과 재정의가 갈리면 폭에 따라 다른 규칙이 적용된다.

### clamp 8개의 최종 처리

| 처리 | 개수 | 대상 |
|---|---|---|
| **흡수** | 2 | `.leaderboard-head h1` → `--text-display`(32) · `.leaderboard-post-dialog__head h2` → `--text-title`(20) |
| **유지(예외)** | 6 | 위 표 1~6번 + 9번 |

> 앞선 초안에서 "도구 화면 3개 흡수"라고 적었으나, 그중 `.leaderboard-summary__value`는 위 9번 사유로 유지한다.
> **실제 흡수는 2개다.**

### 주의

- ⚠ 3px 이상 움직이는 5곳은 눈으로 확인: `28→25`(2px, 4곳) `24→25`(+1) `19→20`(+1) `38→32`(−6) `8→10`(+2)
- `0.76rem`(=12.16px) 1곳은 rem 리터럴이다. px 토큰으로 바꾸면서 rem 사용처가 남지 않았는지 확인
- **font-weight도 함께 정리**: 현재 600×51 · 700×35 · 500×10 · **650×2** · 400×2 · 800×1 → **400/500/600/700 4단**. 650·800은 Pretendard 가변축이 없으면 이미 700으로 반올림 렌더되고 있을 가능성이 높다(미확인)

---

## 2. line-height — 명시하되 별도 커밋

### 결정

84% 미지정을 **전부 명시**한다. 크기와 반비례 (큰 글자일수록 좁게).
**font-size 치환과 같은 커밋에 넣지 않는다.**

### 근거

font-size 선언 **312개** 중 line-height 선언 **50개** → **262개(84%)가 브라우저 기본값(≈1.2)** 이다.
지정된 50개도 19종(1 / 1.12 / 1.14 / 1.16 / 1.2 / 1.24 / 1.25 / 1.3 / 1.35 / 1.4 / 1.45 / 1.5 / 1.55 / 1.6 / 1.62 / 1.65 / 1.7 / 1.75 / 1.8)으로 흩어져 있다.

명시하면 **262곳의 행간이 1.2 → 1.35~1.6으로 늘어난다. 세로 길이가 전반적으로 증가한다.**
font-size 치환과 섞으면 화면이 깨졌을 때 원인이 크기인지 행간인지 구분할 수 없다.

### 적용 순서 — 화면 단위

화면별 선언 수를 세고 위험 요소를 함께 봤다.

| 순서 | 화면 | font-size 선언 | 미지정 | 왜 이 순서인가 |
|---|---|---|---|---|
| 1 | **설정** | 4 | 3 (75%) | 가장 작다. 카드 2~3개라 즉시 확인 가능. 연습 대상 |
| 2 | **피드** | 32 | 25 (78%) | 카드 반복 구조라 **한 장만 보면 전체를 판단**할 수 있다 |
| 3 | **성과** | 42 | 36 (86%) | SVG 9px 제외 필요. ≤520에서 `.leaderboard-summary__note`가 이미 외톨이 줄바꿈 상태라 함께 확인 |
| 4 | **로그인** | 44 | 36 (82%) | 패널 폭이 476px로 고정이라 **영향이 국소적** |
| 5 | **스튜디오** | 71 | 62 (87%) | 가장 많지만 대부분 작은 패널이라 개별 영향은 작다 |
| 6 | **사진첩** | 50 | 45 (90%) | **캡션이 사진 위 오버레이**(`.gallery-photo__title` 2줄 제한). 넘치면 사진을 가린다 |
| 7 | **홈** | 42 | 33 (79%) | clamp·목업이 얽혀 있고 별도 규칙 대상이라 마지막 |
| 8 | **공용** | 21 | 17 (81%) | `.app-nav`·다이얼로그. **전 화면에 동시 영향**이라 개별 화면이 안정된 뒤에 |

### 주의

- 사진첩 justified rows의 **행 높이는 이미지 비율로 계산**되므로 line-height의 영향을 받지 않는다. 영향을 받는 건 **캡션 오버레이**뿐이다
- `.post-card__content`·`.gallery-photo__title` 등 **줄 수 제한(`-webkit-line-clamp`)이 걸린 곳**은 행간이 늘면 박스 높이가 커진다. 각 단계에서 확인
- 각 화면마다 `before/` 스크린샷과 대조한다

---

## 3. 카드 padding — 20px / 16px 2단

### 결정

```css
--card-pad:    20px;   /* 큰 카드 */
--card-pad-sm: 16px;   /* 작은 카드 (예외) */
```

**확정 지시는 24px 기준이었으나, 실측 결과 20px이 유리해 20px로 정한다.**

### 근거 — 실제 분포와 이동량

카드 18개(테두리/배경 + radius ≥ 8 + 콘텐츠를 담는 면)의 세로 padding:

```
11 · 12 · 14 · 14 · 15 · 16 · 16 · 16 · 18 · 18 · 20 · 20 · 22 · 22 · 24 · 24 · 26 · 28
```

**최다수는 16px(3개)이고, 20·22·24·18·14가 각 2개씩이다. 뚜렷한 최빈값이 없다.**

| 단일값 기준 | 총 이동 | 변화 없음 | 최대 이동 |
|---|---|---|---|
| 16px | 76px | 3 | 12px |
| **20px** | **76px** | 2 | **9px** |
| 22px | 88px | 2 | 11px |
| 24px (지시안) | **108px** | 2 | 13px |

**24px은 20px보다 이동량이 42% 크다.** 지시에 "이동량이 적은 쪽이 유리하다"고 하셨으므로 20px을 택한다.

더 중요한 건 **2단으로 나누면 훨씬 낫다는 것**이다:

| 안 | 총 이동 |
|---|---|
| 단일 20px (18개) | 76px |
| **2단 20/16 (16개, 홈 2개 제외)** | **30px** |

**2.5배 개선.** 값 하나로 밀어붙이는 것보다 두 단이 실제 구조에 맞는다.

### 적용 범위

**큰 카드 → `--card-pad` 20px** (7개, 총 이동 14px)

| 선택자 | 현재 | 이동 |
|---|---|---|
| `.post-card` | 20 | 0 |
| `.settings-card` | 20 | 0 |
| `.studio-models` | 22 | −2 |
| `.leaderboard-summary__card` | 22 | −2 |
| `.leaderboard-chart` | 24 24 12 | −4 |
| `.leaderboard-posts` | 24 | −4 |
| `.home-workflow` | 18 20 | +2 |

**작은 카드 → `--card-pad-sm` 16px** (9개, 총 이동 16px)

기준: 높이가 낮거나 글자 한두 줄짜리 패널.

| 선택자 | 현재 | 이동 |
|---|---|---|
| `.leaderboard-demo` | 11 14 | +5 |
| `.studio-models__card` | 12 | +4 |
| `.leaderboard-accounts` | 14 16 | +2 |
| `.model-dropdown__panel` | 14 | +2 |
| `.channel-card` | 15 18 | +1 |
| `.role-card` | 16 | 0 |
| `.publish-summary` | 16 18 | 0 |
| `.render-progress` | 16 18 | 0 |
| `.leaderboard-post-dialog__copy` | 18 | −2 |

**그 밖에는 예외를 두지 않는다.**

### 주의

- **홈 카드 2개는 이번 범위 밖**이다: `.feature-card`(28px), `.home-mock__card`(26/30/24px).
  홈 조항(8절)에 따라 홈 전용 규칙을 정할 때 함께 결정한다.
  다만 **토큰 체계 자체는 공유**해야 하므로, 그때 `--card-pad-lg` 같은 3단을 추가할지 아니면 20px로 흡수할지 정한다.
  → **지금 상태로 두면 홈 카드만 토큰 밖에 남는다. 잊지 말 것.**
- 좌우 padding이 세로와 다른 카드(`14 16`, `15 18`, `16 18`, `18 20`)는 **좌우도 같은 값으로 통일**한다

---

## 4. 경계선 굵기 — 1px 한 종

### 결정

> **규칙 문장: "컨테이너 경계선은 1px 한 종."**

굵기 대신 **사방 / 한 변**으로 역할을 구분한다.
"컨테이너 경계선"으로 좁힌 것은 그래픽 요소(차트 범례·라디오 점 등)를 제외하기 위함이다 (아래 주의 참고).

### 근거

현재 **6종**: 1px ×119 · 2px ×4 · 3px ×3 · 1.5px ×3 · 2.5px ×1 · 5px ×1
네 사이트 전부 **예외 없이 1px 한 종**이었다 (Linear 27개·Vercel 2개·Stripe 6개·Figma 62/63개).

### 적용 범위 — 굵은 선 대체안

| 선택자 | 현재 | 역할 | 대체 |
|---|---|---|---|
| `.app-nav__link` | `border-bottom: 2px` | 활성 탭 밑줄 | **1px + `--accent` 색.** 활성 여부는 색으로 구분 |
| `.auth__tab` | `border-bottom: 2px` | 선택 탭 | 〃 |
| `.studio-status` 외 3개 | `border-left: 3px` | 좌측 상태 강조바 | **1px + 배경 틴트.** 굵은 바 대신 패널 배경을 옅게 깔아 구분 |
| `.app-notice` | `border-left: 3px` | 알림 강조바 | 〃 |
| `.auth__guide-item` | `border-left: 3px` | 안내 항목 구분 | **1px + `--accent-soft`** (이미 first-child/nth-child로 색을 나누고 있어 색만으로 충분) |
| `.role-card:has(:checked)` | `border: 1.5px` | 선택 상태 | **1px + `--accent`.** 굵기 대신 색으로 |
| `.auth__field[data-error]` | `border: 1.5px` | 오류 상태 | **1px + `--danger`** |

### 주의 — 그래픽 요소 4개는 이 규칙에서 제외 (내 판단)

아래는 **"면의 경계선"이 아니라 그림 그 자체**다. 1px로 바꾸면 기능이 깨진다.

| 선택자 | 현재 | 왜 제외인가 |
|---|---|---|
| `.leaderboard-legend__line` | `border-top: 2px` | **차트 범례의 색 견본**이다. 실제 그래프 선은 `stroke-width: 2.5`이므로, 범례를 1px로 줄이면 **범례와 그래프가 서로 다른 선을 가리키게 된다** |
| `.role-card__dot` / `:has(:checked) .role-card__dot` | `1.5px` / `5px` | **라디오 버튼의 점**이다. 5px는 테두리가 아니라 "채워진 원"을 만드는 수단 |
| `.photo-dialog__crop` | `2px solid rgba(255,255,255,.94)` | **사진 위 크롭 핸들.** 사진 위에서 보여야 하므로 흰 2px이 최소치 |
| `.feature-card__glyph` | `2.5px` | 홈 아이콘 장식 링 (홈 조항 대상) |

포커스 링(`outline: 2px`)도 경계선이 아니므로 제외한다.
**포커스 표시는 네 사이트보다 우리가 나은 항목이다**(Tab 8단계 전부 일관 표시 / Figma 0-7, Vercel 1-7).
건드리지 않는다.

---

## 5. 콘텐츠 상한 — 1560px 유지

### 결정

`--shell-max: 1560px`을 **그대로 둔다.** 대신 **"읽는 영역"만 안쪽에서 좁힌다.**

### 근거

앞선 진단("상한이 없다")은 틀렸다. 6개 화면 전부 `width: min(var(--shell-max), 100%)`가 걸려 있고,
1440px 노트북에서 1440 − 112(gutter×2) = 1328 < 1560이라 발동하지 않았을 뿐이다.

네 사이트의 1024px은 **전부 문서 사이트 기준**이다. 우리는 대시보드·스튜디오·사진첩이고,
특히 사진첩은 justified rows라 좁히면 사진이 작아져 손해다.
`verify-gallery.ts`의 폭 표(1600→1488 / 1200→1088 / 800→744 / 520→480)도 깨진다.

### 적용 범위 — 읽는 영역 제한 대상

1440px에서 실제 줄 길이를 쟀다. 결과는 **지금은 문제가 아니다**:

| 화면 | 최장 줄 | 내용 |
|---|---|---|
| 홈 | 55자 | `.home-hero__eyebrow` — 실제 텍스트는 23자짜리 라벨이라 줄을 안 채움 |
| 성과 | 40자 | `.leaderboard-demo` 안내 문구 |
| 피드 | 36자 | `.post-card__meta` |
| 스튜디오 | 32자 | `.brief-form__hint` |

**한글 적정 줄 길이는 30~45자인데 대부분 20~40자**다. 현재 콘텐츠 기준으로는 손댈 필요가 없다.

**다만 컨테이너가 전폭이라 콘텐츠가 길어지면 바로 늘어난다.** 예방적으로 상한을 건다.

| 선택자 | 부모 폭(1440) | 현재 | 제안 |
|---|---|---|---|
| `.leaderboard-demo` 안 안내문 | 1313px | 없음 | `max-width: 60ch` |
| `.settings-card__desc` | 1328px | 없음 | `max-width: 60ch` |
| `.leaderboard-head__lead` | 1328px | 없음 | `max-width: 60ch` |
| `.feed-head__note` | 1328px | 없음 | `max-width: 60ch` |
| `.studio-empty__hint` | 1328px | 없음 | `max-width: 60ch` |
| `.leaderboard-posts__caption` | 1265px | 없음 | `max-width: 60ch` |

**이미 걸려 있는 3곳은 전부 "빈 상태 안내문"이다** — `.home-hero__lead`(460px), `.feed-empty__hint`(44ch), `.gallery-empty__hint`(520px).
**정상 상태의 산문에는 하나도 안 걸려 있다.** 이 비대칭이 진짜 문제다.

`ch` 단위를 쓰면 폰트 크기가 바뀌어도 글자 수 기준이 유지된다. `60ch`는 한글에서 약 40자다(추정 — 한글은 `ch`가 영문 `0` 폭 기준이라 실제로는 더 짧게 나온다. **적용 시 눈으로 확인 필요**).

### 주의

- 사진첩·홈은 이 목록에서 제외한다 (사진첩은 justified rows, 홈은 별도 규칙)
- `verify-gallery.ts`의 폭 표는 **그대로 둔다**. 상한을 안 바꾸므로 깨지지 않는다

---

## 6. 전환 시간과 호버

### 6-1. 전환 시간 — 3종 토큰

#### 결정

```css
--duration-sm: 150ms;   /* 색·테두리 */
--duration-md: 200ms;   /* 그림자·필터 */
--duration-lg: 280ms;   /* 레이아웃·큰 이동 */
```

#### 근거

현재 **6종** — 160ms ×26 · 200ms ×9 · 220ms ×1 · 250ms ×2 · 260ms ×1 · 280ms ×1.
**220과 250, 250과 260은 눈으로 구분되지 않는다.**

| 현재 | → |
|---|---|
| 160ms (26곳) | `--duration-sm` (150) |
| 200ms (9곳) | `--duration-md` (200) |
| 220ms (`.app-nav__links` 드로어 폭) | `--duration-md` (200) |
| 250ms (`.feature-card__arrow`, `.home-hero__cta`) | 홈 — 별도 |
| 260ms (`.photo-dialog__image`) | `--duration-lg` (280) |
| 280ms (`.feature-card`) | 홈 — 별도 |

timing-function은 `ease`가 대부분이고 `cubic-bezier(0.22,0.68,0.24,1)`가 2곳(둘 다 홈)이다.
**네 곳도 timing은 1~2종만 썼다**(Linear `ease`, Figma `ease` ×116). 지금 상태로 충분하다.

### 6-2. 호버 규칙

#### 결정

```
호버 규칙 (도구 화면)
1. transform 으로 들어올리지 않는다
2. 그림자를 새로 만들지 않는다
3. 바뀌는 것은 색뿐이다. 단 대상에 따라 정도가 다르다
     면  (카드·표 행·패널 배경) — 미묘하게. 휘도 차 0.01 ~ 0.05
     글자·아이콘              — 뚜렷하게. --accent 로 바꿔도 좋다
4. 전환은 --duration-sm. 단 진입은 0s (아래 6-3)
5. @media (hover: hover) 로 감싼다
```

#### 근거 — 3번 항목의 정정

앞선 문서에서 "휘도 차 0.01~0.05"만 적은 것은 **부정확했다.**
그 수치는 **면**을 잰 것이다. 실측을 다시 보면:

| 사이트 | 대상 | 변화 |
|---|---|---|
| Linear | 카드 **면** | 휘도 0.0076 → 0.0170 (미묘) |
| Vercel | 카드 **면** | 휘도 1.0 → 0.956 (미묘) |
| Linear | 사이드바 **글자** | 휘도 0.273 → **0.669** (2.45배) |
| Stripe | 본문 링크 **글자** | 휘도 0.18 → **0.017** (10배) |
| Stripe | 검색창 **테두리** | 휘도 0.71 → 0.37 (2배) |

**면은 거의 안 움직이고 글자는 크게 움직인다.** 규칙을 하나로 적으면 글자 호버가 너무 약해진다.

### 6-3. 비대칭 전환 — 도입

#### 결정

**진입 0s / 이탈 150ms.** 목록형·면 요소에만 적용하고 버튼에는 쓰지 않는다.

```css
.대상 { transition: background-color var(--duration-sm) ease, border-color var(--duration-sm) ease; }
/* 가리키는 순간은 즉시. 떼면 부드럽게 꺼진다 (Linear 방식) */
.대상:hover { transition-duration: 0s; }
```

#### 근거

Linear 카드 실측: `transition-duration`이 정지 상태 0.15s / **호버 중 0s**.
목록을 빠르게 훑을 때 색이 늦게 따라오는 잔상이 없다.

#### 적용 범위

| 적용 | 이유 |
|---|---|
| `.post-card` · `.post-card__open` | 피드 목록 |
| `.leaderboard-post__open` | 표 행 |
| `.gallery-photo__hit` | 사진첩 목록 (호버 신설 대상) |
| `.region-picker__option` | 목록 |
| `.account-menu__item` | 목록 |
| `.leaderboard-summary__card` | 면 (호버 신설 대상) |

**적용하지 않음**: 버튼(`.primary-action` 등), 탭(`.gallery-tab`), 칩(`.gallery-chip`).
버튼은 개별 조준 대상이라 잔상 문제가 없고, 즉시 켜지면 오히려 딱딱하다.

#### 주의

`:hover { transition-duration: 0s }` 한 줄은 **의도를 모르면 지우기 쉽다.** 반드시 주석을 단다.

### 6-4. 호버 반응이 없는 요소 — 색 호버 신설

#### 결정

아래에 색 호버를 붙인다. 전부 `@media (hover: hover)`로 감싼다.

#### 근거

CSS 원본의 `:hover` 기반 선택자 **63개**를 화면별 상호작용 요소에 매칭한 결과:

| 선택자 | 개수 | 화면 | 규칙 |
|---|---|---|---|
| `.gallery-photo__hit` | **12** | 사진첩 | 면 — 미묘하게 (사진 위 오버레이 밝기) |
| `.leaderboard-chart__tab` | 3 | 성과 | 글자 — 뚜렷하게 |
| `.leaderboard-summary__card` | 3 | 성과 | 면 — 미묘하게 |
| `.app-nav__brand` | 1 (전 화면) | 전부 | 글자 — 뚜렷하게 |
| `select` (클래스 없음) | 3 | 스튜디오 | 테두리 — `.leaderboard-period select`와 동일하게 |
| `.model-picker__summary` | 2 | 스튜디오 | 글자 — 뚜렷하게 |

`.gallery-photo__hit` 12개가 가장 큰 구멍이다. **사진첩 사진 전체에 호버 반응이 없다.**

### 6-5. `@media (hover: hover)` — 63개 전부

#### 결정

**현재 0곳이 감싸여 있다.** 63개 전부를 감싼다 (Linear 23, Vercel 49).

앱이 WebView라 터치 기기에서 호버가 눌러붙는다.

#### 적용 범위 — 우선순위

**1순위 · 배경·테두리가 바뀌어 눌러붙으면 확실히 보이는 것 (24개)**
```
.post-card                    .post-card:has([data-post-id])
.post-card__open              .post-card__title[data-post-id]
.post-card__image[data-post-id]
.gallery-tab                  .gallery-chip               .gallery__more
.role-card                    .demo-account               .channel-card__action
.studio-slot__change          .model-picker__check        .media-actions button
.crop-chip                    .crop__anchor               .region-picker__option
.region-picker__fallback      .account-menu__item
.leaderboard-post__open .leaderboard-post__thumb
.leaderboard-post__open .leaderboard-post__title
+ 신설분: .gallery-photo__hit  .leaderboard-chart__tab  .leaderboard-summary__card
```

**2순위 · 버튼류 (21개)**
```
.primary-action  .save-action  .ghost-action  .edit-block__action  .cut__action
.publish-panel__back  .auth__submit  .auth-signed__logout  .feed-empty__cta
.feed-link  .settings-card__cta  .settings-card__cta--soon  .refresh-button
.pagination button  .leaderboard-refresh  .leaderboard-accounts__manage
.leaderboard-period select  .confirm-dialog__cancel  .confirm-dialog__confirm
```

**3순위 · 헤더·닫기 (18개)**
```
.app-nav__link  .app-nav__link--preparing  .app-nav__login  .app-nav__logout
.app-nav__withdraw  .app-nav__menu-toggle  .app-menu__link  .account-menu__trigger
.account-menu__item--danger  .post-dialog__close  .photo-dialog__close
.photo-dialog__cta  .leaderboard-post-dialog__close  .draft-tags__add
.draft-tags__remove  .studio-steps__name--link  .crop-chip[data-active="true"]
+ 신설분: .app-nav__brand  .model-picker__summary  select
```

**홈 소속 3개**(`.feature-card[data-status="ready"]` 계열, `.home-hero__cta`, `.home-hero__link`)는
홈 조항 대상이지만 **터치 눌러붙음은 장르와 무관한 결함**이므로 함께 감싼다.

### 6-6. `:active` — 도입하지 않음

다섯 곳 모두 `:active` 반응이 사실상 없었다(Figma·우리 실측 0건).
우리 CSS의 `:active` 규칙 2개도 그대로 둔다.

---

## 7. 호버 규칙 위반 3건

### 결정

| 요소 | 소속 | 처리 |
|---|---|---|
| `.feature-card` | **홈** | **예외로 남긴다** |
| `.post-card` | **피드 (도구)** | **규칙대로 고친다** |
| `.leaderboard-post__open:hover .leaderboard-post__thumb` | **성과 (도구)** | **규칙대로 고친다** |

### 근거

**세 번째 위반 요소는 `.leaderboard-post__open`의 썸네일**이다.
호버 시 `box-shadow: 0 8px 18px -10px`(blur 18px)를 생성한다 — 규칙 2 위반.
**성과 대시보드는 도구 화면**이므로 제거한다.

`.post-card`는 `transform 200ms` + `box-shadow` 호버 — 규칙 1·2 위반. **피드는 도구 화면**이므로 제거하고 색 호버로 대체한다.

`.feature-card`는 `transform 280ms cubic-bezier(...)` + shadow.
**홈은 랜딩이고, 조사 대상 네 곳은 전부 도구·문서 화면이라 장르가 다르다.**
랜딩에서의 연출은 아마추어함이 아니다.

### 주의

`@media (prefers-reduced-motion: reduce)` 블록(2831~2843)이 `.post-card`·`.feature-card`의
transition/transform을 무력화하고 있다. **`.post-card`의 transform을 제거하면 이 블록의 해당 줄도 함께 정리**해야 한다.
`.feature-card` 줄은 남긴다.

---

## 8. verify 스크립트 충돌

### 결정

`verify-a11y.ts`의 **문자열 전체 일치 검사를 계산값 비교로 바꾼다.**
이 수정은 **항상 치환보다 먼저, 별도 커밋으로** 나간다.

### 근거

현재 하드코딩된 검사:

| 값 | 검사 방식 |
|---|---|
| `.gallery-photo` `border-radius: 12px` | 문자열 포함 |
| `.gallery-row` `gap: 20px` | 문자열 포함 |
| `outline: 2px solid var(--accent); outline-offset: 3px` | **문자열 전체 일치** |
| `max-width: max(140px, 62%)` | 문자열 포함 |
| 캡션 `right: 14px` `bottom: 12px` `left: 14px` | 문자열 포함 |
| `text-shadow: 0 1px 4px rgba(0,0,0,0.55)` | 문자열 포함 |

`var(--radius-md)`로 바꾸면 **최종 렌더 px는 같은데 검사가 실패한다.**
스크립트가 깨진 상태로 치환하면 검증이 무력해진다 — 그래서 순서가 중요하다.

`verify-gallery.ts`의 폭 표(1600→1488 등)는 **5절에서 상한을 유지하므로 그대로 둔다.**

### 주의

- radius 12 · gap 20은 **토큰 값을 그 숫자로 맞추면** 계산값 비교로 바꾼 뒤 그대로 통과한다
- outline 2px / offset 3px는 4절에서 **건드리지 않기로** 했으므로 값 변화가 없다

---

## 9. 적용 순서

| 단계 | 내용 | **세로 길이 변화** | 커밋 |
|---|---|---|---|
| **0** | `verify-a11y.ts`를 계산값 비교로 전환 | 없음 | 별도 (먼저) |
| **1** | `:root`에 토큰 **추가만** (기존 값 안 건드림) | **없음** | 1개 |
| **2** | font-size를 토큰으로 교체 — **line-height 제외** | **없음** (크기만 바뀌고 행간은 그대로) | 1개 |
| **3** | radius · border-width · gap 정리 **+ 요약 칩 간격·대비 (3-2절)** | **없음** | 1~2개 |
| **4** | 카드 padding 20/16 2단 | **있음** (카드 높이 ±4px) | 1개 |
| **5** | 전환 시간 3종 + `@media (hover:hover)` + 호버 신설 + 위반 2건 제거 | **없음** | 2~3개 |
| **6** | **line-height 명시** — 화면 하나씩 (2절 순서) | **있음 (가장 큼)** | 화면당 1개 |
| **7** | 읽는 영역 `max-width` | **있음** (줄 수가 늘어 높이 증가) | 1개 |

**세로 길이가 변하는 단계는 4·6·7 셋뿐이다.** 나머지는 크기·색·시간만 바뀐다.
6단계가 가장 위험하므로 마지막에서 두 번째에 둔다.

---

## 10. `.auth*` 6덩어리 — 각 단계 확인 방법

### 문제

`.auth*` 규칙이 **6덩어리**로 흩어져 있고 사이에 다른 컴포넌트가 끼어 있다.

| 덩어리 | 줄 범위 | 사이에 낀 것 |
|---|---|---|
| 1 | 2111~2144 | → `.account-menu`(2148~) |
| 2 | 2277~2382 | → `.confirm-dialog` |
| 3 | 2438~2441 | → `.role-card` |
| 4 | 2569~2600 | → `.leaderboard`(2609~) |
| 5 | 2925~2931 | `@media (max-width: 800px)` 안 |
| 6 | 3120~3157 | `@media (max-width: 520px)` 안 |

일괄 치환 시 한 곳이라도 놓치면 **로그인 화면만 옛 값이 남는다.**

### 확인 방법 — 각 단계 후 실행

```bash
# 1) auth 규칙에 남은 옛 값이 있는지 (font-size 예)
grep -n "\.auth" src/styles.css | wc -l          # 총 70줄이어야 함

# 2) 토큰을 안 쓰는 font-size가 auth 안에 남았는지
awk '/\.auth/,/}/' src/styles.css | grep -n "font-size:.*px"

# 3) 미디어쿼리 안쪽 2덩어리 별도 확인
sed -n '2845,3198p' src/styles.css | grep -n "\.auth"
```

**더 확실한 방법**: 로그인 화면을 1440·800·520 세 폭에서 `before/`와 대조한다.
`before/`에는 로그인 화면이 없으므로 **1단계 시작 전에 먼저 찍어둔다.**

> 별도 정리 제안: auth 규칙을 한 덩어리로 모으는 리팩터를 **토큰 작업 전에** 하면 이후가 훨씬 쉬워진다.
> 다만 순수 이동이라도 diff가 커서 리뷰가 어렵다. 판단 필요.

---

## 11. 실행 기록

### 0단계 — `verify-a11y.ts` 계산값 비교 전환 (커밋 `2d191ae`)

- `:root` 변수표를 읽어 `var()`를 펼치고, 길이를 px 숫자로 환산해 비교하도록 바꿨다
- `12px` · `var(--radius-md)` · `0.75rem` · `var(--nope, 12px)` 이 모두 **12로 해석됨을 확인**
- 작업 중 발견: 선언 파서가 **주석 안의 `9:16`을 선언으로 읽어** `max-width`를 삼켰다.
  규칙을 꺼낼 때 주석을 먼저 걷어내도록 고쳤다
- 검사 항목·문구는 그대로. **4종 전부 통과**

### 1단계 — 폰트 토큰 신설 (커밋 `8cb959f`)

`:root` 끝에 35줄 추가. 어느 선택자에도 연결하지 않았다.

**행간 분리 방법 — `-leading` 이름 분리 (택한 안)**

```css
--text-body-size: 14px;     --text-body-weight: 400;   --text-body-tracking: 0;
--text-body-leading: 1.6;   /* 6단계 전까지 사용 금지 */
```

단축 표기(`--text-body: 400 14px/1.6`)로 묶으면 `font: var(--text-body)` 한 줄에 **행간이 딸려 들어간다.**
그 순간 262곳의 세로 길이가 함께 변해 2단계와 6단계가 섞인다.
이름을 갈라 두면 2단계에서는 `-size`·`-weight`·`-tracking`만 쓰고, 6단계에서 `-leading`을 추가하면 된다.

Figma도 같은 구조다 — `--text-body-large-font-size` 같은 낱개 토큰과 단축 토큰을 **둘 다** 둔다.
단축 토큰은 행간이 살아나는 6단계에서 함께 만든다.

### 검증 방법 — 스크린샷 비교는 쓸 수 없다 (기록해 둘 것)

1단계 검증에서 알게 된 것이다. **앞으로 단계마다 같은 문제가 나온다.**

같은 코드로 스크린샷을 두 번 찍어 비교했더니:

| 파일 | 같은 코드, 두 번 촬영 |
|---|---|
| `home-1440.png` | **33,329px 차이 (1.562%)** |
| `login-after-1440.png` | 33,329px (1.578%) |
| `login-1440.png` | 40,031px (3.089%) |
| `home-*.png` | 캡처 **폭 자체가 다름** (1425 vs 1440 — 스크롤바 유무) |

원인은 이미지 로딩 시점·스크롤 위치·스크롤바 유무다. **1px 단위 증명에 못 쓴다.**

**대신 계산 스타일 해시를 쓴다.**

```
5화면 + 로그인 전후 × 1440/800/520 = 18개 조합
각 조합에서 body 아래 모든 요소의
  · 전체 계산 속성 (커스텀 프로퍼티 제외)
  · 경계 상자 (x, y, width, height)
를 이어 붙여 FNV-1a 해시
```

토큰을 넣은 상태와 `git stash`로 뺀 상태를 각각 측정해 **18개 해시가 전부 일치**함을 확인했다.
(뺀 상태에서 `--text-body-size`가 실제로 `(없음)`인 것도 함께 확인해, 비교가 무의미해지지 않도록 했다.)

이 방법은 2~7단계에서도 그대로 쓴다. **세로 길이가 변하는 단계(4·6·7)에서는 해시가 당연히 달라지므로,
그때는 "달라진 요소 목록"을 뽑아 의도한 것만 바뀌었는지 확인한다.**

---

## 부록 A — 별도 결함: 닫힌 드로어 링크가 크기를 가진다

**이번 토큰 작업에 포함하지 않는다.**

800px·520px에서 `.app-nav__links` 드로어가 닫혀 있을 때(`width: 0; overflow: hidden`)
내부 링크가 `getBoundingClientRect()`상 **228×42px**로 잡힌다.

- 화면에는 안 보이는데 크기는 있는 상태
- before 스크린샷 촬영 시 Playwright가 "보이는 요소"로 오판해 클릭이 무시됐다
- 접근성 도구·스크린리더도 같은 오판을 할 수 있다

`visibility: hidden` 또는 `inert` 속성 추가로 해결 가능해 보이나, **드로어 열림 전환(`transition: width 220ms`)과
충돌하지 않는지 확인이 필요하다.** 별도 이슈로 처리한다.

---

## 부록 B — 현재 상태 스크린샷

`scratchpad/design-audit/before/` (15장)

| | 1440px | 800px | 520px |
|---|---|---|---|
| 홈 | `home-1440.png` | `home-800.png` | `home-520.png` |
| 사진첩 | `gallery-1440.png` | `gallery-800.png` | `gallery-520.png` |
| 스튜디오 | `studio-1440.png` | `studio-800.png` | `studio-520.png` |
| 피드 | `feed-1440.png` | `feed-800.png` | `feed-520.png` |
| 성과 | `dashboard-1440.png` | `dashboard-800.png` | `dashboard-520.png` |

**로그인 화면이 빠져 있다.** 10절 확인 방법에 필요하므로 1단계 전에 추가 촬영한다.

---

## 반박 4건의 처리 결과

초안 검토에서 네 가지를 다르게 제안했고, **3건이 받아들여지고 1건이 되돌려졌다.**

### 1. 카드 padding 20/16 2단 — **채택**

24px 기준 지시에 대해 20px을 제안했다. 근거는 두 가지였다.

- 실측 이동량: 24px 108px vs 20px 76px (**42% 차이**)
- **Vercel의 24px은 카드 폭이 우리보다 좁은 상태**에서 나온 값이다.
  Vercel 문서는 콘텐츠를 1024px에서 끊고 그 안에 3열이라 카드가 약 320px,
  우리는 1560px 안에 3열이라 약 430px이다. 같은 24px이라도 **카드 폭 대비 비율이 다르다.**

→ **채택됨. Vercel 24px 근거는 철회되었다.** 3절은 20/16 2단으로 확정.

### 2. 경계선 예외 4개 — **채택**

`.leaderboard-legend__line`(2px)은 **차트 범례의 색 견본**으로 실제 그래프 선(`stroke-width: 2.5`)을 대표한다.
1px로 줄이면 **범례와 그래프가 서로 다른 선을 가리키게 된다 — 정보 정확성 문제다.**

→ **채택됨.** 규칙 문장을 **"컨테이너 경계선은 1px 한 종"** 으로 확정.

### 3. 읽는 영역을 예방책으로 — **채택**

1440px 실측 최장 줄이 55자(그마저 23자짜리 라벨)로 **지금 읽기 나쁘지 않다.**
문제는 컨테이너가 전폭이라 콘텐츠가 길어지면 즉시 100자를 넘긴다는 것이다.

→ **채택됨.** 성격은 안전장치, 우선순위는 7단계 유지.

### 4. `--text-metric` 25px — **되돌림 (만들지 않는다)**

내가 근거로 든 것은 "1차 조사에서 예시 칩이 42px 숫자에 붙어 읽혔으니, 숫자를 25px로 낮추면 대비가 완만해진다"였다.

**이 근거가 틀렸다.** 1차 실측이 진단한 원인은 두 가지였다:

| 원인 | 실측값 |
|---|---|
| 숫자와 칩 사이 간격 | **16px = 공백 0.63칸** (같은 폰트 42px의 공백 한 칸은 25.2px) |
| 칩 배경이 카드와 구분되지 않음 | **대비 1.06 : 1** |

**숫자를 25px로 낮춰도 이 둘은 그대로다.** 간격 16px은 고정값이고 칩 배경 대비도 변하지 않는다.
오히려 **대시보드 요약 숫자는 크게 보이는 것이 목적**인데 42→25px은 화면의 주인공을 작게 만든다.

→ **되돌림.** 칩 문제는 **3단계(여백·모양)에서 간격과 대비로 해결**한다 (3-2절 참고).

---

## 3-2. 요약 카드 "예시" 칩 — 3단계에서 처리

1차 조사에서 확인된 결함이다. 토큰 작업 3단계(여백·모양)에 포함한다.

### 결정

| 항목 | 지금 | 바꿀 값 |
|---|---|---|
| 숫자 ↔ 칩 간격 | `gap: 8px` + 칩 `padding-left: 8px` = **16px** | **24px 이상** (공백 한 칸 25.2px에 준하게) |
| 칩 배경 대비 | `--surface-soft` → 카드 대비 **1.06 : 1** | **1.2 : 1 이상** — 증감 칩(`__change`)이 1.14:1에 색조가 있어 알약으로 읽히는 수준을 참고 |

### 근거

`styles.css:2705-2707` 주석은 "증감 칩(`__change`)을 그대로 따라 두 표시가 한 세트로 읽히게 한다"고 적혀 있으나,
증감 칩은 **붉은/초록 색조** 덕에 알약으로 읽히고 예시 칩은 무채색이라 알약 경계가 사라진다.
눈에 남는 것은 `큰 숫자 + 좁은 공백 + 작은 회색 글자`뿐이고, 이는 `28,116명` 같은 **단위**로 읽히는 형태다.

### 주의

- 숫자 크기(`.leaderboard-summary__value`)는 **건드리지 않는다.** 크게 보이는 것이 목적이다
- 간격을 넓히면 1600px에서 카드 폭에 여유가 있는지 확인 (현재 카드 폭 약 430px)
- 색을 바꾸는 것이 아니라 **대비를 올리는 것**이다. 색 팔레트 결정은 범위 밖
