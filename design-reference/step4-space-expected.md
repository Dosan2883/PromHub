# 4단계 padding·gap — 예상표

`styles.css` **현재 파일 기준**(커밋 `0ca3451`)으로 새로 뽑았다. 3단계 표의 줄 번호는 재사용하지 않았다.

**적용 전 확인을 받는다.** ⬜ 표시가 판단이 필요한 자리다.

---

## 1. 카드 padding — **20/16을 유지한다** (재확인 결과) ⬜

### 재확인 1 — 분포가 바뀌었나: **바뀌지 않았다**

2·3단계는 `font-size` · `radius` · `border-width` · `gap`만 건드렸고 **`padding`은 한 값도 손대지 않았다.**
결정문 3절이 기록한 18개 값이 지금도 그대로다.

```
11 · 12 · 14 · 14 · 15 · 16 · 16 · 16 · 18 · 18 · 20 · 20 · 22 · 22 · 24 · 24   (홈 2개 제외 16개)
```

**최다수는 여전히 16px(3개)** 이고 20·22·24·14가 각 2개다. 뚜렷한 최빈값이 없다는 진단도 그대로다.

> ⚠️ 다만 **"radius ≥ 8px"이라는 카드 판별 기준은 이제 쓸 수 없다.**
> 3단계에서 2~7px을 전부 8px로 흡수했기 때문에 입력·썸네일·배지까지 기준을 통과한다.
> 아래 16개는 결정문 3절이 **이름으로 지목한 집합**을 그대로 쓴다.

### 재확인 2 — 단일값 기준 이동량 (16개, 홈 제외)

| 단일값 | 총 이동 | 변화 없음 | 최대 이동 |
|---:|---:|---:|---:|
| 12px | 92px | 1 | 12px |
| **16px** | **54px** | **3** | **8px** |
| 20px | 62px | 2 | 9px |
| 24px | 102px | 2 | 13px |
| 28px | 166px | 0 | 17px |

**단일값이라면 16px이 최소다.** 결정문이 "20px과 16px이 동률(76px)"이라 적은 것은
홈 2개를 포함해 센 값이었다. 홈을 빼면 16px이 8px 유리하다.
하지만 결정은 **2단**이므로 아래가 실제 비교다.

### 재확인 3 — 2단 비교: 20/16 vs 24/16

| | **A. 20/16 (현재 결정)** | B. 24/16 (원래 지시) |
|---|---:|---:|
| 큰 카드 7개 이동 | **14px** | 18px |
| 작은 카드 9개 이동 | 16px | 16px |
| **총 이동** | **30px** | 34px |
| 변화 없음 | 5 | 5 |
| 최대 이동 | 5px | 6px |
| **4격자 간격** | 20−16 = **4px (한 칸)** | 24−16 = **8px (두 칸)** |

**이동량은 사실상 동률이다(4px 차).** 격자만 보면 B가 낫다 — 한 칸 차이로는
"큰 카드/작은 카드"가 구분되지 않는다. 그런데 **세로 영향이 결정적으로 갈린다.**

### ⚠️ B를 택하면 첫 커밋에서 멈춤 조건에 걸린다

`.post-card`가 **20 → 24px**이 되면 카드마다 상하 +4씩 **+8px**이다.
피드 화면에는 카드가 **12개**이고 520px에서는 1열로 쌓인다.

| 안 | `.post-card` | 피드 520px 예상 |
|---|---|---|
| **A. 20/16** | 20 → 20 (**변화 0**) | **0** |
| B. 24/16 | 20 → **24** (+4) | **약 +96px** |

**+96px은 "한 화면·한 폭에서 ±50px 이상이면 멈춘다"는 조건을 두 배로 넘는다.**
피드 520px은 2·3단계 누적이 이미 −143px이라 한 화면에 변화가 몰려 있는 자리이기도 하다.

### 결론 — **A(20/16) 유지를 권한다**

- 이동량 A 30 < B 34
- **B는 피드 520px에 +96px을 만들어 멈춤 조건에 걸린다**
- 격자 Δ4가 약한 것은 사실이나, 큰/작은 카드는 **padding 하나로 구분하지 않는다.**
  radius도 갈린다 — 큰 카드 `--radius-md`(12) / 작은 카드 `--radius-sm`(8).
  두 축이 함께 구분하므로 padding Δ4로 충분하다.

### 적용 — 결정문 3절 목록 그대로 (새로 늘리지 않는다)

**큰 카드 → `--card-pad: 20px`** (7개, 이동 14px)

| 선택자 | 지금 | → | 이동 |
|---|---|---|---:|
| `.post-card` | `20px` | `20px` | 0 |
| `.settings-card` | `20px` | `20px` | 0 |
| `.studio-models` | `22px` | `20px` | −2 |
| `.leaderboard-summary__card` | `22px` | `20px` | −2 |
| `.leaderboard-chart` | `24px 24px 12px` | `20px 20px 12px` | −4 |
| `.leaderboard-posts` | `24px` | `20px` | −4 |
| `.home-workflow` | `18px 20px` | `20px` | +2 |

**작은 카드 → `--card-pad-sm: 16px`** (9개, 이동 16px)

| 선택자 | 지금 | → | 이동 |
|---|---|---|---:|
| `.leaderboard-demo` | `11px 14px` | `16px` | +5 |
| `.studio-models__card` | `12px` | `16px` | +4 |
| `.leaderboard-accounts` | `14px 16px` | `16px` | +2 |
| `.model-dropdown__panel` | `14px` | `16px` | +2 |
| `.channel-card` | `15px 18px` | `16px` | +1 |
| `.role-card` | `16px` | `16px` | 0 |
| `.publish-summary` | `16px 18px` | `16px` | 0 |
| `.render-progress` | `16px 18px` | `16px` | 0 |
| `.leaderboard-post-dialog__copy` | `18px` | `16px` | −2 |

좌우가 세로와 달랐던 6개(`11 14` · `14 16` · `15 18` · `16 18` ×2 · `18 20`)는 **한 값으로 통일**한다.

### ⬜ 예외 판단이 애매한 것 — 2건

| # | 대상 | 무엇이 애매한가 | 제안 |
|---|---|---|---|
| 1 | `.leaderboard-chart`의 **아래쪽 12px** | 좌우·위는 24인데 아래만 12다. 안쪽 SVG가 `viewBox` 아래쪽에 날짜 라벨 자리를 이미 갖고 있어(y=290/300) 일부러 좁힌 것으로 보인다 | **아래쪽 12px은 그대로 둔다.** `padding: var(--card-pad) var(--card-pad) 12px` + 주석. 20으로 올리면 그래프 아래가 두 겹으로 벌어진다 |
| 2 | `.publish-summary`의 **안쪽 `gap: 24px`** | padding 16px보다 안쪽 간격이 더 크다. 카드 테두리보다 내용끼리가 더 떨어져 안팎 위계가 뒤집힌다 | 이번 단계에서 **고치지 않는다.** gap 24는 이미 4배수라 (나) 대상도 아니다. 발견 사항으로 기록만 하고 재설계 때 본다 |

### 홈 카드 2개는 이번에도 범위 밖

`.feature-card`(28px) · `.home-mock__card`(26/30/24px). 홈 조항(8절)에 따라 홈 규칙을 정할 때
`--card-pad-lg`를 추가할지 20px로 흡수할지 정한다. **지금 상태로 두면 홈 카드만 토큰 밖에 남는다.**

---

## 2. gap (나) — 4격자 이탈 정리

### 대상 86개 (전체 89개 중 3개는 아래에서 제외)

| 지금 | 개수 | → | 이동 |
|---:|---:|---:|---:|
| 2px | 3 | **4px** | +2 |
| 6px | 21 | **8px** | +2 |
| 10px | 30 | **8px** | -2 |
| 14px | 26 | **16px** | +2 |
| 22px | 5 | **24px** | +2 |
| 26px | 1 | **24px** | -2 |
| **합계** | **86** | | **172px** |

### ±2px 이상 이동 — 86개

| 줄 | 선택자 | 속성 | 지금 | → | 이동 |
|---|---|---|---:|---:|---:|
| 154 | `.studio-head` | `gap` | 14px | 16px | **+2** |
| 184 | `.studio-steps__item` | `gap` | 10px | 8px | **-2** |
| 354 | `html.native-shell .cut-grid` | `gap` | 14px | 16px | **+2** |
| 359 | `.studio-empty` | `gap` | 22px | 24px | **+2** |
| 386 | `.studio-models__grid` | `gap` | 14px | 16px | **+2** |
| 387 | `.studio-models__item` | `gap` | 10px | 8px | **-2** |
| 416 | `.model-dropdown__panel` | `gap` | 10px | 8px | **-2** |
| 429 | `.studio-empty__note-text` | `gap` | 6px | 8px | **+2** |
| 445 | `.model-picker__summary` | `gap` | 6px | 8px | **+2** |
| 448 | `.model-picker__body` | `gap` | 10px | 8px | **-2** |
| 450 | `.model-picker__row` | `gap` | 10px | 8px | **-2** |
| 483 | `.prompt-details` | `gap` | 14px | 16px | **+2** |
| 485 | `.edit-block__head` | `gap` | 10px | 8px | **-2** |
| 533 | `.cut-grid` | `gap` | 14px | 16px | **+2** |
| 536 | `.cut__meta` | `gap` | 6px | 8px | **+2** |
| 553 | `.complete-panel__thumbs` | `gap` | 10px | 8px | **-2** |
| 554 | `.complete-panel__actions` | `gap` | 10px | 8px | **-2** |
| 571 | `.publish-summary__text` | `gap` | 10px | 8px | **-2** |
| 584 | `.publish-summary__tags` | `gap` | 6px | 8px | **+2** |
| 593 | `.publish-legend__item` | `gap` | 6px | 8px | **+2** |
| 597 | `.publish-channels` | `gap` | 22px | 24px | **+2** |
| 599 | `.publish-group` | `gap` | 10px | 8px | **-2** |
| 604 | `.publish-group__grid` | `gap` | 10px | 8px | **-2** |
| 653 | `.crop__anchors` | `gap` | 6px | 8px | **+2** |
| 670 | `.publish-actions` | `gap` | 10px | 8px | **-2** |
| 677 | `.draft-tags` | `gap` | 6px | 8px | **+2** |
| 683 | `.draft-tags__chip` | `gap` | 6px | 8px | **+2** |
| 738 | `.render-progress` | `gap` | 14px | 16px | **+2** |
| 805 | `.studio-save` | `gap` | 14px | 16px | **+2** |
| 807 | `.studio-save__actions` | `gap` | 10px | 8px | **-2** |
| 833 | `.feed-head` | `gap` | 14px | 16px | **+2** |
| 855 | `.post-list[data-mode]` | `gap` | 10px | 8px | **-2** |
| 856 | `.post-card--compact` | `gap` | 6px | 8px | **+2** |
| 862 | `.post-card` | `gap` | 10px | 8px | **-2** |
| 896 | `.post-provenance` | `gap` | 6px | 8px | **+2** |
| 905 | `.feed-empty` | `gap` | 10px | 8px | **-2** |
| 944 | `.settings-card` | `gap` | 10px | 8px | **-2** |
| 965 | `.notice` | `gap` | 10px | 8px | **-2** |
| 998 | `.post-dialog__tags` | `gap` | 6px | 8px | **+2** |
| 1092 | `html.native-shell .app-menu` | `gap` | 2px | 4px | **+2** |
| 1139 | `.app-menu__auth` | `gap` | 6px | 8px | **+2** |
| 1278 | `.home-hero__actions` | `gap` | 14px | 16px | **+2** |
| 1378 | `.home-gallery__grid` | `gap` | 22px | 24px | **+2** |
| 1408 | `.home-mock__top` | `gap` | 10px | 8px | **-2** |
| 1457 | `.home-mock__meta` | `gap` | 14px | 16px | **+2** |
| 1480 | `.feature-card` | `gap` | 14px | 16px | **+2** |
| 1500 | `.feature-card__head` | `gap` | 10px | 8px | **-2** |
| 1501 | `.feature-card__id` | `gap` | 6px | 8px | **+2** |
| 1569 | `.feature-card__tags` | `gap` | 6px | 8px | **+2** |
| 1681 | `.gallery-chips` | `gap` | 10px | 8px | **-2** |
| 1835 | `.gallery-empty, .gallery-error` | `gap` | 10px | 8px | **-2** |
| 1900 | `.photo-dialog__id` | `gap` | 14px | 16px | **+2** |
| 1988 | `.photo-dialog__foot` | `gap` | 22px | 24px | **+2** |
| 2076 | `.mobile-toolbar` | `gap` | 10px | 8px | **-2** |
| 2153 | `.auth-signed` | `gap` | 6px | 8px | **+2** |
| 2235 | `.account-menu__panel` | `gap` | 2px | 4px | **+2** |
| 2356 | `.auth__guide` | `gap` | 22px | 24px | **+2** |
| 2398 | `.auth__form` | `gap` | 14px | 16px | **+2** |
| 2402 | `.auth__field` | `gap` | 6px | 8px | **+2** |
| 2483 | `.auth__region` | `gap` | 14px | 16px | **+2** |
| 2490 | `.demo-accounts` | `gap` | 6px | 8px | **+2** |
| 2523 | `.region-browse` | `gap` | 14px | 16px | **+2** |
| 2668 | `.leaderboard-head__actions` | `gap` | 10px | 8px | **-2** |
| 2833 | `.leaderboard-post-dialog__platforms` | `gap` | 6px | 8px | **+2** |
| 2839 | `.leaderboard-post-dialog__metrics` | `gap` | 10px | 8px | **-2** |
| 2925 | `.app-nav__links-inner` | `gap` | 2px | 4px | **+2** |
| 2941 | `.gallery__source` | `gap` | 14px | 16px | **+2** |
| 2943 | `.gallery__filters` | `gap` | 14px | 16px | **+2** |
| 2948 | `.photo-dialog__foot` | `gap` | 14px | 16px | **+2** |
| 3013 | `.channel-card__head` `@media(max-width: ` | `row-gap` | 6px | 8px | **+2** |
| 3020 | `.post-list` `@media(max-width: ` | `gap` | 14px | 16px | **+2** |
| 3085 | `.gallery-grid, .gallery-skeleton` | `gap` | 14px | 16px | **+2** |
| 3088 | `.gallery__foot` | `gap` | 14px | 16px | **+2** |
| 3101 | `.photo-dialog__foot` | `gap` | 14px | 16px | **+2** |
| 3102 | `.crop-chips` | `gap` | 6px | 8px | **+2** |
| 3109 | `.gallery-audio-list` | `gap` | 14px | 16px | **+2** |
| 3114 | `.home-hero` | `gap` | 26px | 24px | **-2** |
| 3117 | `.home-hero__actions` | `gap` | 10px | 8px | **-2** |
| 3120 | `.home-workflow__step` | `gap` | 10px | 8px | **-2** |
| 3142 | `.home-mock__card` | `gap` | 10px | 8px | **-2** |
| 3144 | `.home-mock__tags` | `gap` | 6px | 8px | **+2** |
| 3150 | `.home-mock__meta` | `gap` | 10px | 8px | **-2** |
| 3162 | `.auth__intro` | `gap` | 14px | 16px | **+2** |
| 3198 | `.auth-signed__actions` | `gap` | 10px | 8px | **-2** |
| 3207 | `.leaderboard-accounts__list` | `gap` | 14px | 16px | **+2** |
| 3223 | `.leaderboard-post-dialog__head` | `gap` | 14px | 16px | **+2** |

---

## 3. ⬜ 특수 케이스 — 4배수에서 빼자는 것 3건

### 판별 기준 제안 — "두 줄을 한 덩어리로 붙이는 간격"

> `display: grid`로 **두 줄짜리 글자를 겹쳐 쌓고**, 그 사이를 **4px 미만**으로 붙여
> **한 덩어리로 읽게 하는 간격**은 격자 대상이 아니다. 3단계 radius의 "비율로 판단한다"와 같은 성격이다.

| 줄 | 선택자 | 지금 | 무엇인가 | 판단 |
|---|---|---|---|---|
| 2223 | `.account-menu__id` | `gap: 1px` | 주석: *"시·도를 작게 위, 시/군/구를 아래에 두 줄로 접는다"*. 두 줄이 한 이름으로 읽혀야 한다 | **제외** (4px면 두 줄이 갈라진다) |
| 623 | `.channel-card__id` | `gap: 2px` | 채널 이름 + 규격 두 줄 스택 | **제외** |
| 2719 | `.leaderboard-account__copy` | `gap: 2px` | 계정명 + 상태 두 줄 스택 | **제외** |

**같은 2px이라도 아래 셋은 옮긴다** — 텍스트 스택이 아니라 목록·메뉴의 항목 간격이다.

| 줄 | 선택자 | 지금 | → |
|---|---|---|---|
| 1092 | `html.native-shell .app-menu` | `gap: 2px` | `4px` |
| 2235 | `.account-menu__panel` | `gap: 2px` | `4px` |
| 2925 | `.app-nav__links-inner` `@≤800` | `gap: 2px` | `4px` (드로어 항목 5개 → 높이 +8px) |

### 복합값 1건

| 줄 | 선택자 | 지금 | → |
|---|---|---|---|
| 2844 | `.leaderboard-post-dialog__body[data-has-media]` | `gap: 14px 24px` | `16px 24px` (행 간격만 +2, 열 24는 이미 4배수) |

---

## 4. 예상 세로 변화와 멈춤 조건

| 조건 | 값 |
|---|---|
| 한 화면·한 폭에서 이번 단계 변화 | **±50px 이상이면 멈춤** |
| 2~4단계 누적 | **±100px 이상이면 멈춤** |

⚠️ **이미 누적 −143px인 피드 520px이 가장 위험하다.** A(20/16)를 택하면 `.post-card`가
변하지 않으므로 이번 단계 피드 영향은 gap 몇 건뿐일 것으로 본다. 실측으로 확인한다.

⚠️ **스튜디오도 주의**: 2·3단계 누적이 800px +16px인데, 이번에 `.studio-models`(−2)와
`.studio-models__card`(+4)가 같이 움직이고 gap도 여러 건 걸린다.

---

## 5. 진행 순서 (제안)

| # | 묶음 | 세로 | 대상 |
|---|---|---|---|
| 1 | 카드 padding 20/16 | 보고만 | 16개 |
| 2 | gap (나) | 보고만 | 86개 |
| 3 | 특수 케이스 (복합값 1건) | 보고만 | 1개 |

**이 단계는 전부 "보고만"이다.** 다만 위 4절의 두 조건에 걸리면 그 자리에서 멈춘다.
검증은 `docH` / 보이는 요소 높이 합 / 18개 조합 · `pnpm verify` 4종 · `tsc --noEmit`.
**커밋만 하고 푸시하지 않는다.**

---

## 확인이 필요한 것

| # | 항목 | 선택지 |
|---|---|---|
| 1 | 카드 padding | **A 20/16 유지(권장)** / B 24/16으로 변경 |
| 2 | `.leaderboard-chart` 아래 12px | **그대로 둔다(권장)** / 20px로 통일 |
| 3 | `.publish-summary` gap 24 > padding 16 | **기록만(권장)** / 이번에 함께 조정 |
| 4 | 텍스트 스택 3건 격자 제외 | **제외(권장)** / 4px로 옮김 |
