# 2단계 font-size 치환 — 선택자별 예상 이동량

스케일 C안: **10 / 12 / 14 / 17 / 20 / 25 / 32**   ·   line-height 는 건드리지 않는다

치환 302 · 의도된 예외 10 · 합계 312.  예외 사유는 `design-decisions.md` 1절 "의도된 예외" 표 참고.

> ## ✅ 2단계 완료 — 8개 묶음 전부 끝
>
> **리터럴 10 / 토큰 302 / 합계 312.** 남은 리터럴 10개가 의도된 예외 10개와 정확히 일치한다.
> 화면에서 스케일 밖 크기도 그 예외들뿐이다. `pnpm verify` 4종 통과.
> 마무리 요약과 미결 항목은 `design-decisions.md` 12절.

진행 순서: 설정 → 피드 → 성과 → 사진첩 → 스튜디오 → 로그인 → 홈 → 공용

### 남은 묶음 공통 규칙 — clamp 흡수는 세 폭 전부 보고한다

clamp는 폭마다 값이 다르다. **한 폭만 보고 판단하면 다른 폭에서 반대 방향으로 움직인다.**
실제로 `.leaderboard-post-dialog__head h2`를 1440px(30→20, 축소)만 보고 넘어갔다가
800·520px에서는 20→20으로 변화가 없었다는 것을 뒤늦게 확인했고, 그 결과 25px 정정이 필요해졌다.
`.leaderboard-head h1`도 1440에서 −14.08인데 800·520에서는 +2로 **방향이 반대**다.

앞으로 clamp를 고정값으로 흡수하는 선언은 **1440 / 800 / 520 세 폭의 before·after를 표로 만들어**
보고한 뒤 다음 묶음으로 넘어간다.

### ⚠️ 토큰 선택 정정 1건 — `.leaderboard-post-dialog__head h2` (2819 · 3218)

`--text-title-size`(20px) → **`--text-display-sm-size`(25px)**.

본문 `.leaderboard-post-dialog__content`가 14px이라 20px은 **6px 차이**뿐이어서 제목으로 읽히지 않았다.
25px이면 11px 차이가 나고 `.gallery__title`(32) · `.auth__title`(25)과 같은 계열에 들어간다.
**예외가 아니라 스케일 7종 안에서의 선택 정정**이므로 예외 10개는 그대로다.

폭별 실측 (제목 40자, 최장 게시물):

| 폭 | 원래(clamp) | 묶음2 적용 | **정정 후** | 줄 수 | 가로 넘침 | 다이얼로그 |
|---|---|---|---|---|---|---|
| 1440 | 30px (2줄) | 20px (1줄) | **25px (1줄)** | 원래보다 1줄 적다 | 0 | 860px 상한, 내부 스크롤 +7 |
| 800 | 20px (1줄) | 20px (1줄) | **25px (2줄)** | +1줄 (+39px) | 0 | 860px 상한, 내부 스크롤 +39 |
| 520 | 20px (2줄) | 20px (2줄) | **25px (3줄)** | +1줄 (+45.5px) | 0 | 880px 상한, 내부 스크롤 +46 |

`.leaderboard-post-dialog`에 `max-height: calc(100dvh - 40px)` + `overflow-y: auto`가 있어
**늘어난 만큼 내부 스크롤로 흡수된다.** 화면 밖으로 나가지 않고 가로 잘림도 없다.
따라서 `clamp(20px, 2.5vw, 25px)` 같은 상한 조정은 필요하지 않다 —
고정 25px이 "폭에 따라 규칙이 갈리지 않는다"는 A안 원칙에도 맞는다.

### ⚠️ 줄 번호는 파일이 길어지면 밀린다 — 값으로 대조할 것

iOS 확대 방지 커밋이 `styles.css`에 **9줄을 더했다**(주석 5줄 + 선택자 6줄, 2988줄 자리).
그 아래의 모든 줄 번호가 +9 밀렸고, 이 표와 치환 스크립트의 앵커가 한꺼번에 어긋났다.

- 묶음7(홈) 치환에서 **5행이 "매칭 0건"으로 실패**했다. 스크립트가 *"그 줄에 기대한 값이
  정확히 하나 있을 때만 바꾼다"* 는 안전장치를 갖고 있어 **한 건도 저장하지 않고 멈췄다.**
  잘못된 선언을 건드리지 않았다.
- 2992 초과 줄 번호 **26개를 +9로 정정**했고(이미 치환을 끝낸 묶음 포함), 재실행에서 36/36 통과했다.

**앞으로 이 표를 볼 때**: 줄 번호는 참고용이고 **선택자와 값이 기준**이다.
`styles.css` 위쪽을 편집하면 아래 줄 번호가 전부 밀린다.

### 별건 — iOS 확대 방지 규칙 수정은 이 표와 무관하다

`@media (max-width: 520px)`의 확대 방지 규칙(2988~3001줄)에 입력 선택자 6종을 추가했다.
**font-size 값을 새로 만들지 않고 기존 `var(--text-title-sm-size)` 선언의 선택자 목록만 늘린 것**이라
아래 312행 중 어느 것도 바뀌지 않는다. 사유와 실측은 `design-decisions.md` 부록 A-5.

추가한 6종: `.auth__field input, .auth__field select` · `.region-picker__input` ·
`.draft-panel .draft-title` · `.draft-tags__input` · `.edit-block textarea` · `.leaderboard-period select`

### ⚠️ 토큰 선택 정정 2건 더 — 다이얼로그 세 단 규칙 적용

규칙과 "본문"의 정의는 `design-decisions.md` 1-2절.

**`.post-dialog__title` (967) — 20 → 25px** (본문 `__content` 14px, 세 단)
제목 40자 최장 게시물:

| 폭 | before 20px | after 25px | 줄 수 | 가로 잘림 | 다이얼로그 내부 스크롤 |
|---|---|---|---|---|---|
| 1440 | 46.9px (2줄) | 60.6px (2줄) | 유지 | 0 | 0 |
| 800 | 46.9px (2줄) | 60.6px (2줄) | 유지 | 0 | 0 |
| 520 | 46.9px (2줄) | **90.9px (3줄)** | +1줄 (+44px) | 0 | 0 |

**`.photo-dialog__title` (3090, @≤520) — 17 → 20px** (본문 12px, 세 단)
1440·800은 이미 20px이라 바뀌지 않는다. 목적은 **폭에 따라 위계가 갈리던 것을 없애는 것**이다.

| 폭 | before | after | 줄 수 | 가로 잘림 |
|---|---|---|---|---|
| 1440 | 20px (23.4) | 20px (23.4) | 1 | 0 |
| 800 | 20px (23.4) | 20px (23.4) | 1 | 0 |
| 520 | **17px (20.0)** | **20px (23.4)** | 1 | **0** |

`white-space: nowrap` + `text-overflow: ellipsis` 헤더라 넘치면 말줄임으로 처리된다.
가장 긴 관광지명("고창 병바위 일원", 8자)에서 520px 잘림 0을 확인했다.


## 설정 — 선언 4개 (치환 4, 값 변화 3, 예외 0) ✅ 완료

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 935 | `.settings-head__title` | 17px | 17px | 0 | `--text-title-sm-size` |
| 938 | `.settings-card__title` | 14.5px | 14px | -0.5 | `--text-body-size` |
| 939 | `.settings-card__desc` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 949 | `.settings-card__cta` | 13px | 12px | -1 | `--text-caption-size` |

## 피드 — 선언 32개 (치환 32, 값 변화 20, 예외 0) ✅ 완료

> **분류 정정.** 아래 `.leaderboard-post-dialog__*` 10개(2819~2842줄, 3218줄)는 이름의
> `post-` 접두어 때문에 피드로 묶었지만 **실제로는 성과 화면**에서 열리는 게시물 상세다.
> 치환은 이 묶음에서 끝냈으므로 옮기지 않고 표시만 고친다. 성과 묶음의 선언 수(42)에는
> 포함되지 않는다. 화면별로 다시 세면 **피드 22 · 성과 52**다.

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 808 | `.feed-link` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 828 | `.feed-head__title` | 17px | 17px | 0 | `--text-title-sm-size` |
| 829 | `.feed-head__note` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 837 | `.refresh-button, .pagination button, .post-card__open` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 845 | `#post-feed-root > .loading, #shortform-root > .loading, ` | 13px | 12px | -1 | `--text-caption-size` |
| 850 | `.post-card--compact .post-card__title` | 12px | 12px | 0 | `--text-caption-size` |
| 865 | `.post-card__title` | 15px | 14px | -1 | `--text-body-size` |
| 866 | `.post-card__meta` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 867 | `.post-card__content` | 13px | 12px | -1 | `--text-caption-size` |
| 868 | `.post-card__open` | 12px | 12px | 0 | `--text-caption-size` |
| 890 | `.post-provenance__badge` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 894 | `.pagination` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 908 | `.feed-empty__slot` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 915 | `.feed-empty__title` | 15px | 14px | -1 | `--text-body-size` |
| 916 | `.feed-empty__hint` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 925 | `.feed-empty__cta` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 967 | `.post-dialog__title` | 20px | **25px** | **+5** | `--text-display-sm-size` · ⚠️ 정정 (다이얼로그 세 단 규칙) |
| 968 | `.post-dialog__meta` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 981 | `.post-dialog__close` | 18px | 17px | -1 | `--text-title-sm-size` |
| 987 | `.post-dialog__content` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 992 | `.post-dialog__tag` | 12px | 12px | 0 | `--text-caption-size` |
| 2302 | `.post-card__region, .post-dialog__region` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 2819 | `.leaderboard-post-dialog__head h2` | `clamp(20px, 2.5vw, 30px)` | **25px** | clamp 흡수 | `--text-display-sm-size` · **성과 소속** · ⚠️ 정정 (아래 참고) |
| 2820 | `.leaderboard-post-dialog__meta` | 11.5px | 12px | +0.5 | `--text-caption-size` · **성과 소속** |
| 2821 | `.leaderboard-post-dialog__close` | 12px | 12px | 0 | `--text-caption-size` · **성과 소속** |
| 2825 | `.leaderboard-post-dialog__platform` | 9px | 10px | +1 | `--text-eyebrow-size` · **성과 소속** |
| 2832 | `.leaderboard-post-dialog__metrics small` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` · **성과 소속** |
| 2833 | `.leaderboard-post-dialog__metrics strong` | 18px | 17px | -1 | `--text-title-sm-size` · **성과 소속** |
| 2839 | `.leaderboard-post-dialog__copy-label` | 10px | 10px | 0 | `--text-eyebrow-size` · **성과 소속** |
| 2840 | `.leaderboard-post-dialog__content` | 14px | 14px | 0 | `--text-body-size` · **성과 소속** |
| 2842 | `.leaderboard-post-dialog__hint` | 9.5px | 10px | +0.5 | `--text-eyebrow-size` · **성과 소속** |
| 3227 | `.leaderboard-post-dialog__head h2` `@@media (max-width: 520px` | 20px | **25px** | **+5** | `--text-display-sm-size` · **성과 소속** · ⚠️ 정정 |

## 성과 — 선언 42개 (치환 39, 값 변화 29, 예외 3) ✅ 완료

> 위 피드 표의 `.leaderboard-post-dialog__*` 10개도 이 화면 소속이다 (묶음2에서 처리).
> 이 표의 42개에는 포함되지 않는다.

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 2654 | `.leaderboard-eyebrow` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 2659 | `.leaderboard-head h1` | `clamp(30px, 3.2vw, 48px)` | 32px | clamp 흡수 | `--text-display-size` |
| 2660 | `.leaderboard-head__lead` | 15px | 14px | -1 | `--text-body-size` |
| 2663 | `.leaderboard-period` | 12px | 12px | 0 | `--text-caption-size` |
| 2673 | `.leaderboard-period select, .leaderboard-refresh, .leade` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2693 | `.leaderboard-demo` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2696 | `.leaderboard-demo__mark` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 2713 | `.leaderboard-account__name` | 12px | 12px | 0 | `--text-caption-size` |
| 2714 | `.leaderboard-account__state` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2723 | `.leaderboard-platform__mark` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 2734 | `.leaderboard-summary__label` | 12px | 12px | 0 | `--text-caption-size` |
| 2735 | `.leaderboard-summary__change` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 2738 | `.leaderboard-summary__value` | `clamp(28px, 3vw, 42px)` | — | — | **유지(예외)** |
| 2742 | `.leaderboard-summary__demo` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 2743 | `.leaderboard-summary__note` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2752 | `.leaderboard-chart__head h2, .leaderboard-section__head ` | 18px | 17px | -1 | `--text-title-sm-size` |
| 2754 | `.leaderboard-chart__tab` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 2758 | `.leaderboard-legend__item` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2768 | `.leaderboard-chart__grid text, .leaderboard-chart__date` | `9px` | — | — | **제외(SVG)** |
| 2772 | `.leaderboard-chart__demo` | 34px | 32px | **-2** | `--text-display-size` |
| 2779 | `.leaderboard-chart__empty` | 13px | 12px | -1 | `--text-caption-size` |
| 2782 | `.leaderboard-section__count` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2787 | `.leaderboard-posts__caption` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2788 | `.leaderboard-posts__table th` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2798 | `.leaderboard-post__thumb--empty` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 2800 | `.leaderboard-post__title` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2801 | `.leaderboard-post__date` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2803 | `.leaderboard-post__platform` | 8px | 10px | **+2** | `--text-eyebrow-size` |
| 2808 | `.leaderboard-post__number` | 12px | 12px | 0 | `--text-caption-size` |
| 2810 | `.leaderboard-posts__empty strong` | 16px | 17px | +1 | `--text-title-sm-size` |
| 2811 | `.leaderboard-posts__empty span` | 12px | 12px | 0 | `--text-caption-size` |
| 2813 | `.leaderboard-posts__empty button, .leaderboard-error but` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2848 | `.leaderboard-connect__close` | 12px | 12px | 0 | `--text-caption-size` |
| 2849 | `.leaderboard-connect__notice` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 2853 | `.leaderboard-connect__identity strong` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2854 | `.leaderboard-connect__identity span` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2855 | `.leaderboard-connect__account button` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2859 | `.leaderboard--loading h1, .leaderboard-error h1` | 28px | 25px | **-3** | `--text-display-sm-size` |
| 2864 | `.leaderboard-error p:not(.leaderboard-eyebrow)` | 13px | 12px | -1 | `--text-caption-size` |
| 3203 | `.leaderboard-head h1` `@@media (max-width: 520px` | 30px | 32px | **+2** | `--text-display-size` |
| 3204 | `.leaderboard-head__lead` `@@media (max-width: 520px` | 14px | 14px | 0 | `--text-body-size` |
| 3214 | `.leaderboard-summary__value` `@@media (max-width: 520px` | `28px` | — | — | **유지(예외)** |

## 사진첩 — 선언 50개 (치환 50, 값 변화 37, 예외 0) ✅ 완료

> **`.gallery__title` 폭별 3선언.** clamp은 아니지만 폭마다 값이 다르므로 같은 규칙으로 셋 다 적는다.
>
> | 폭 | 줄 | before | after | 이동 | 요소 높이 |
> |---|---|---|---|---|---|
> | 1440 | 1610 | 38px | 32px | **−6** | 45.14 → 38.29 |
> | 800 | 2930 | 28px | 25px | **−3** | 33.71 → 30.29 |
> | 520 | 3059 | 22px | 20px | **−2** | 26.29 → 23.43 |
>
> 세 폭 모두 같은 방향(축소)이고 스케일 자리도 32/25/20으로 한 단씩 내려간다.

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 641 | `.crop__label` | 9.5px | 10px | +0.5 | `--text-eyebrow-size` |
| 643 | `.crop__note` | 12px | 12px | 0 | `--text-caption-size` |
| 644 | `.crop__missing` | 12px | 12px | 0 | `--text-caption-size` |
| 645 | `.crop__warning` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 654 | `.crop__anchor` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 1609 | `.gallery__eyebrow` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1610 | `.gallery__title` | 38px | 32px | **-6** | `--text-display-size` |
| 1626 | `.gallery-search__mark` | 12px | 12px | 0 | `--text-caption-size` |
| 1627 | `.gallery-search__hint` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1637 | `.gallery-search__input` | 16px | 17px | +1 | `--text-title-sm-size` |
| 1651 | `.gallery-tab` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 1667 | `.gallery-provider` | 9.5px | 10px | +0.5 | `--text-eyebrow-size` |
| 1683 | `.gallery-chip` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 1693 | `.gallery__count` | 14px | 14px | 0 | `--text-body-size` |
| 1699 | `.gallery-skeleton__label` | 13px | 12px | -1 | `--text-caption-size` |
| 1735 | `.gallery-photo__placeholder` | 13px | 12px | -1 | `--text-caption-size` |
| 1778 | `.gallery-photo__title` | 14.5px | 14px | -0.5 | `--text-body-size` |
| 1805 | `.gallery-audio-card__mark` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1807 | `.gallery-audio-card__place` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1808 | `.gallery-audio-card__title` | 18px | 17px | -1 | `--text-title-sm-size` |
| 1809 | `.gallery-audio-card__meta` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1811 | `.gallery-audio-card__unavailable` | 12px | 12px | 0 | `--text-caption-size` |
| 1812 | `.gallery-audio-card__script` | 12px | 12px | 0 | `--text-caption-size` |
| 1829 | `.gallery-empty__title, .gallery-error__title` | 17px | 17px | 0 | `--text-title-sm-size` |
| 1830 | `.gallery-empty__hint, .gallery-error__message` | 13px | 12px | -1 | `--text-caption-size` |
| 1831 | `.gallery-error__label` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1835 | `.gallery__progress` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1836 | `.gallery__progress[data-error="true"]` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 1846 | `.gallery__more` | 14.5px | 14px | -0.5 | `--text-body-size` |
| 1894 | `.photo-dialog__title` | 21px | 20px | -1 | `--text-title-size` |
| 1895 | `.photo-dialog__meta` | 13px | 12px | -1 | `--text-caption-size` |
| 1908 | `.photo-dialog__close` | 16px | 17px | +1 | `--text-title-sm-size` |
| 1955 | `.photo-dialog__fallback` | 13px | 12px | -1 | `--text-caption-size` |
| 1977 | `.photo-dialog__loading` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2002 | `.crop-chip__label` | 13px | 12px | -1 | `--text-caption-size` |
| 2004 | `.crop-chip__loss` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2009 | `.photo-dialog__resolution` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2010 | `.photo-dialog__provider` | 12px | 12px | 0 | `--text-caption-size` |
| 2020 | `.photo-dialog__cta` | 15.5px | 14px | -1.5 | `--text-body-size` |
| 2027 | `.photo-dialog__esc` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2930 | `.gallery__title` `@@media (max-width: 800px` | 28px | 25px | **-3** | `--text-display-sm-size` |
| 2935 | `.gallery-chip` `@@media (max-width: 800px` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2936 | `.gallery__more` `@@media (max-width: 800px` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 3068 | `.gallery__title` `@@media (max-width: 520px` | 22px | 20px | **-2** | `--text-title-size` |
| 3099 | `.photo-dialog__title` `@@media (max-width: 520px` | 18px | **20px** | **+2** | `--text-title-size` · ⚠️ 정정 (폭별 위계 통일) |
| 3100 | `.photo-dialog__meta` `@@media (max-width: 520px` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 3101 | `.photo-dialog__close` `@@media (max-width: 520px` | 15px | 14px | -1 | `--text-body-size` |
| 3107 | `.crop-chip__label` `@@media (max-width: 520px` | 12px | 12px | 0 | `--text-caption-size` |
| 3108 | `.crop-chip__loss` `@@media (max-width: 520px` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 3111 | `.photo-dialog__esc` `@@media (max-width: 520px` | 10px | 10px | 0 | `--text-eyebrow-size` |

## 스튜디오 — 선언 69개 (치환 68, 값 변화 40, 예외 1) ✅ 완료

> **⚠️ 2992줄 — iOS 확대 방지 규칙이 이 묶음에 섞여 있다.**
>
> ```css
> @media (max-width: 520px) {
>   /* iOS는 16px 미만인 입력 요소를 탭하면 화면을 확대해 선택을 방해한다. */
>   input, textarea, select, .field input, ..., .image-count select { font-size: 16px → var(--text-title-sm-size); }
> }
> ```
>
> - **선택자 이름에 `studio`가 없는데 스튜디오로 분류됐다.** 실제로는 **앱 전체의 입력 요소**에 걸린다.
>   눈에 띄는 곳은 입력이 10개 있는 스튜디오뿐이라 520px 문서 높이가 +7px 늘었다.
> - **17px은 안전하다.** iOS는 `< 16px`일 때만 확대하므로 17px에서도 확대가 일어나지 않는다.
> - 다만 이 선언의 목적은 *"16px 이상"* 이지 *"17px"* 이 아니다. 나중에 스케일에 맞춘다며
>   14px으로 내리면 **확대가 되살아난다.** 주석에 그 뜻이 적혀 있으므로 지우지 말 것.
> - 부작용: 520px에서 모든 입력 요소가 화면에서 가장 큰 본문급 글자가 된다 (본문 12~14px 대비 17px).


| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 145 | `.studio-eyebrow` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 149 | `.studio-head__title` | 17px | 17px | 0 | `--text-title-sm-size` |
| 150 | `.studio-head__topic` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 159 | `.studio-badge` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 191 | `.studio-steps__mark` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 194 | `.studio-steps__name` | 13px | 12px | -1 | `--text-caption-size` |
| 200 | `.studio-steps__item[data-state="done"] .studio-steps__ma` | `0` | — | — | **제외(0)** |
| 201 | `.studio-steps__item[data-state="done"] .studio-steps__ma` | 12px | 12px | 0 | `--text-caption-size` |
| 220 | `.brief-form__hint` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 236 | `.brief-photo__eyebrow` | 9.5px | 10px | +0.5 | `--text-eyebrow-size` |
| 237 | `.brief-photo__title` | 13px | 12px | -1 | `--text-caption-size` |
| 238 | `.brief-photo__meta` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 241 | `.field > span` | 12px | 12px | 0 | `--text-caption-size` |
| 250 | `.field input, .field textarea, .field select` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 273 | `.studio-output__count` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 288 | `.studio-wizard-next, .studio-wizard-back` | 18px | 17px | -1 | `--text-title-sm-size` |
| 302 | `.step-model-note` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 365 | `.studio-slot__box` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 372 | `.studio-slot__name` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 377 | `.studio-models__title` | 16px | 17px | +1 | `--text-title-sm-size` |
| 378 | `.studio-models__hint` | 12px | 12px | 0 | `--text-caption-size` |
| 382 | `.studio-models__card > span` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 383 | `.studio-models__card strong` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 384 | `.studio-models__card small` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 386 | `.studio-models__control .studio-slot__change` | 13px | 12px | -1 | `--text-caption-size` |
| 395 | `.studio-slot__change` | 16px | 17px | +1 | `--text-title-sm-size` |
| 419 | `.model-dropdown__title` | 12px | 12px | 0 | `--text-caption-size` |
| 423 | `.studio-empty__title` | 14px | 14px | 0 | `--text-body-size` |
| 424 | `.studio-empty__hint` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 428 | `.draft-panel .draft-title` | 15px | 14px | -1 | `--text-body-size` |
| 431 | `.draft-panel summary` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 433 | `.prompt-details p` | 12px | 12px | 0 | `--text-caption-size` |
| 435 | `.prompt-details strong` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 438 | `.model-picker__summary` | 12px | 12px | 0 | `--text-caption-size` |
| 452 | `.model-picker__check` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 468 | `.media-actions button` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 479 | `.edit-block__label` | 12px | 12px | 0 | `--text-caption-size` |
| 480 | `.edit-block__hint` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 498 | `.edit-block__action, .cut__action, .ghost-action, .publi` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 516 | `.edit-block textarea` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 530 | `.cut__label` | 9.5px | 10px | +0.5 | `--text-eyebrow-size` |
| 544 | `.complete-panel__title` | 20px | 20px | 0 | `--text-title-size` |
| 545 | `.complete-panel__note` | 13px | 12px | -1 | `--text-caption-size` |
| 572 | `.publish-summary__source` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 576 | `.publish-summary__copy` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 585 | `.publish-legend` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 594 | `.publish-group__label` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 595 | `.publish-group__count` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 614 | `.channel-card__mark` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 617 | `.channel-card__name` | 14px | 14px | 0 | `--text-body-size` |
| 618 | `.channel-card__note` | 12px | 12px | 0 | `--text-caption-size` |
| 619 | `.channel-card__spec` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 620 | `.channel-card__hint` | 12px | 12px | 0 | `--text-caption-size` |
| 621 | `.channel-card__result` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 630 | `.channel-card__action` | 12px | 12px | 0 | `--text-caption-size` |
| 662 | `.publish-note` | 12px | 12px | 0 | `--text-caption-size` |
| 666 | `.studio-steps__name--link` | 13px | 12px | -1 | `--text-caption-size` |
| 681 | `.draft-tags__chip` | 12px | 12px | 0 | `--text-caption-size` |
| 695 | `.draft-tags__remove` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 708 | `.draft-tags__add` | 12px | 12px | 0 | `--text-caption-size` |
| 722 | `.draft-tags__input` | 12px | 12px | 0 | `--text-caption-size` |
| 726 | `.draft-tags__hint` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 740 | `.render-progress__title` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 741 | `.render-progress__elapsed` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 769 | `.render-progress__stage` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 791 | `.studio-status, .media-status, .model-picker__status, .c` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 799 | `.studio-save__note` | 12px | 12px | 0 | `--text-caption-size` |
| 816 | `.image-count` | 12px | 12px | 0 | `--text-caption-size` |
| 3001 | `input, textarea, select,   .field input, .field textarea` `@@media (max-width: 520px` | 16px | 17px | +1 | `--text-title-sm-size` |

## 로그인 — 선언 46개 (치환 46, 값 변화 37, 예외 0) ✅ 완료

> **`.auth*` 6덩어리 점검 결과 — 남은 리터럴 0개.** 파일 전체에서 `.auth`가 붙은 font-size 리터럴이 없다.
> 6덩어리(2111~2144 / 2277~2382 / 2438~2441 / 2569~2600 / 2925~2931 / 3120~3157) 안에 남은 리터럴은
> 전부 사이에 끼어 있는 **다른 컴포넌트**의 것이다 (`.app-nav__user` · `.confirm-dialog__message` ·
> `.mobile-toolbar__status` · `.home-mock__*`). 공용·홈 묶음에서 처리한다.
>
> **폭별 3선언 2세트** — clamp는 아니지만 같은 규칙으로 셋 다 적는다.
>
> | 선택자 | 1440 | 800 | 520 |
> |---|---|---|---|
> | `.auth__title` (2394 · 2964 · 3164) | 28 → **25** (−3) | 24 → **25** (**+1, 방향 반대**) | 21 → **20** (−1) |
> | `.auth__intro-title` (2347 · 2963 · 3157) | 24 → **25** (+1) | 20 → **20** (0) | 18 → **17** (−1) |
>
> `.auth__title`은 1440에서 줄고 800에서 늘어난다. 세 폭을 다 보지 않았으면 놓쳤을 자리다.
>
> **⚠️ 별건 2개** — 결정문 부록 A-4(`.auth-signed`가 렌더되지 않음) · A-5(로그인 입력이 iOS 확대 대상).
> 둘 다 이번 단계에서 고치지 않았다.


| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 2158 | `.auth-signed__avatar` | 20px | 20px | 0 | `--text-title-size` |
| 2162 | `.auth-signed__name` | 16px | 17px | +1 | `--text-title-sm-size` |
| 2163 | `.auth-signed__region` | 13px | 12px | -1 | `--text-caption-size` |
| 2164 | `.auth-signed__role` | 12px | 12px | 0 | `--text-caption-size` |
| 2165 | `.auth-signed__hint` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2174 | `.auth-signed__logout` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 2347 | `.auth__intro-title` | 24px | 25px | +1 | `--text-display-sm-size` |
| 2356 | `.auth__guide-case` | 14px | 14px | 0 | `--text-body-size` |
| 2357 | `.auth__guide-answer` | 16px | 17px | +1 | `--text-title-sm-size` |
| 2363 | `.auth__guide-detail` | 14px | 14px | 0 | `--text-body-size` |
| 2384 | `.auth__tab` | 14px | 14px | 0 | `--text-body-size` |
| 2394 | `.auth__title` | 28px | 25px | **-3** | `--text-display-sm-size` |
| 2395 | `.auth__field` | 13px | 12px | -1 | `--text-caption-size` |
| 2396 | `.auth__hint` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 2407 | `.auth__field input, .auth__field select` | 15px | 14px | -1 | `--text-body-size` |
| 2416 | `.auth__role legend` | 13px | 12px | -1 | `--text-caption-size` |
| 2457 | `.role-card__title` | 15px | 14px | -1 | `--text-body-size` |
| 2458 | `.role-card__desc` | 13px | 12px | -1 | `--text-caption-size` |
| 2473 | `.auth__role-hint` | 13px | 12px | -1 | `--text-caption-size` |
| 2489 | `.demo-accounts__title` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2490 | `.demo-accounts__hint` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 2507 | `.demo-account__label` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2509 | `.demo-account__credential` | 12px | 12px | 0 | `--text-caption-size` |
| 2510 | `.demo-account[data-primary="false"] .demo-account__crede` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 2511 | `.demo-account__note` | 11.5px | 12px | +0.5 | `--text-caption-size` |
| 2517 | `.region-picker__label` | 13px | 12px | -1 | `--text-caption-size` |
| 2526 | `.region-picker__input` | 15px | 14px | -1 | `--text-body-size` |
| 2566 | `.region-picker__district` | 15px | 14px | -1 | `--text-body-size` |
| 2567 | `.region-picker__province` | 13px | 12px | -1 | `--text-caption-size` |
| 2569 | `.region-picker__more` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2574 | `.region-picker__error` | 13px | 12px | -1 | `--text-caption-size` |
| 2575 | `.region-picker__tip` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2584 | `.region-picker__fallback` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2598 | `.region-picker__chosen` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 2604 | `.auth__error` | 14px | 14px | 0 | `--text-body-size` |
| 2625 | `.auth__submit` | 16px | 17px | +1 | `--text-title-sm-size` |
| 2963 | `.auth__intro-title` `@@media (max-width: 800px` | 20px | 20px | 0 | `--text-title-size` |
| 2964 | `.auth__title` `@@media (max-width: 800px` | 24px | 25px | +1 | `--text-display-sm-size` |
| 2966 | `.auth__guide-detail` `@@media (max-width: 800px` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 3166 | `.auth__intro-title` `@@media (max-width: 520px` | 18px | 17px | -1 | `--text-title-sm-size` |
| 3169 | `.auth__guide-case` `@@media (max-width: 520px` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 3170 | `.auth__guide-answer` `@@media (max-width: 520px` | 14px | 14px | 0 | `--text-body-size` |
| 3173 | `.auth__title` `@@media (max-width: 520px` | 21px | 20px | -1 | `--text-title-size` |
| 3181 | `.auth__submit` `@@media (max-width: 520px` | 15px | 14px | -1 | `--text-body-size` |
| 3187 | `.demo-account__note` `@@media (max-width: 520px` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 3189 | `.demo-accounts__hint` `@@media (max-width: 520px` | 11px | 10px | -1 | `--text-eyebrow-size` |

## 홈 — 선언 42개 (치환 36, 값 변화 21, 예외 6) ✅ 완료

> **예외 6개 원문 유지 확인** — 세 폭 계산값이 before와 완전히 같다.
>
> | 선택자 | 1440 | 800 | 520 |
> |---|---|---|---|
> | `.home-hero__title` (1263 · 2945 · 3118) | 54px | 41.6px | 34.4px |
> | `.home-mock--feed .home-mock__headline` (1422) | 24px | 28.3212px | 24px |
> | `.home-mock--short .home-mock__headline` (1423) | 17px | 17px | 17px |
> | `.home-mock__text` (1441) | 21px | 17px | 14px |
>
> **폭별 3선언 1세트** — `.home-hero__lead`는 방향이 갈린다.
> 1440·800에서 16 → **17px (+1, 늘어남)**, 520에서 15 → **14px (−1, 줄어듦)**.

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 1257 | `.home-hero__eyebrow` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1263 | `.home-hero__title` | `clamp(2.1rem, 3.9vw, 3.375` | — | — | **유지(홈)** |
| 1270 | `.home-hero__lead` | 16px | 17px | +1 | `--text-title-sm-size` |
| 1280 | `.home-hero__cta` | 15px | 14px | -1 | `--text-body-size` |
| 1295 | `.home-hero__link` | 15px | 14px | -1 | `--text-body-size` |
| 1315 | `.home-workflow__label` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1338 | `.home-workflow__index` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1340 | `.home-workflow__name` | 13px | 12px | -1 | `--text-caption-size` |
| 1341 | `.home-workflow__description` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 1365 | `.home-gallery__axis` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1402 | `.home-mock__label` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1403 | `.home-mock__time` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 1412 | `.home-mock__spec` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 1422 | `.home-mock--feed .home-mock__headline` | `clamp(24px, 7.4cqw, 38px)` | — | — | **유지(홈)** |
| 1423 | `.home-mock--short .home-mock__headline` | `clamp(17px, 9.5cqw, 24px)` | — | — | **유지(홈)** |
| 1424 | `.home-mock__sub` | 13px | 12px | -1 | `--text-caption-size` |
| 1425 | `.home-mock__note` | 12px | 12px | 0 | `--text-caption-size` |
| 1440 | `.home-mock__badge` | 9px | 10px | +1 | `--text-eyebrow-size` |
| 1441 | `.home-mock__text` | `clamp(17px, 1.5vw, 21px)` | — | — | **유지(홈)** |
| 1443 | `.home-mock__tag` | 12px | 12px | 0 | `--text-caption-size` |
| 1449 | `.home-mock__name` | 13px | 12px | -1 | `--text-caption-size` |
| 1451 | `.home-mock__source` | 12px | 12px | 0 | `--text-caption-size` |
| 1453 | `.home-mock__ratio` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1466 | `.home-features__title` | 19px | 20px | +1 | `--text-title-size` |
| 1467 | `.home-features__count` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1495 | `.feature-card__index` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1496 | `.feature-card__arrow` | 15px | 14px | -1 | `--text-body-size` |
| 1497 | `.feature-card__title` | 18px | 17px | -1 | `--text-title-sm-size` |
| 1498 | `.feature-card__description` | 13px | 12px | -1 | `--text-caption-size` |
| 1507 | `.feature-card__badge` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1563 | `.feature-card__tag` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1575 | `.feature-card__label` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 1581 | `.home-foot__name` | 14px | 14px | 0 | `--text-body-size` |
| 1582 | `.home-foot__note` | 12px | 12px | 0 | `--text-caption-size` |
| 1583 | `.home-foot__version` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2945 | `.home-hero__title` `@@media (max-width: 800px` | `clamp(2rem, 5.4vw, 2.6rem)` | — | — | **유지(홈)** |
| 3118 | `.home-hero__title` `@@media (max-width: 520px` | `clamp(1.7rem, 8.4vw, 2.15r` | — | — | **유지(홈)** |
| 3119 | `.home-hero__lead` `@@media (max-width: 520px` | 15px | 14px | -1 | `--text-body-size` |
| 3121 | `.home-hero__cta, .home-hero__link` `@@media (max-width: 520px` | 14px | 14px | 0 | `--text-body-size` |
| 3124 | `.home-workflow__description` `@@media (max-width: 520px` | 12px | 12px | 0 | `--text-caption-size` |
| 3146 | `.home-mock__text` `@@media (max-width: 520px` | 14px | 14px | 0 | `--text-body-size` |
| 3148 | `.home-mock__tag` `@@media (max-width: 520px` | 11px | 10px | -1 | `--text-eyebrow-size` |

## 공용 — 선언 21개 (치환 21, 값 변화 14, 예외 0) ✅ 완료

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 959 | `.notice__label` | 10px | 10px | 0 | `--text-eyebrow-size` |
| 960 | `.notice__title` | 17px | 17px | 0 | `--text-title-sm-size` |
| 1039 | `.app-nav__name` | 17px | 17px | 0 | `--text-title-sm-size` |
| 1052 | `.app-nav__link` | 14px | 14px | 0 | `--text-body-size` |
| 1115 | `.app-menu__link` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 1173 | `.app-tabbar__label` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 1211 | `.app-notice` | 13px | 12px | -1 | `--text-caption-size` |
| 2096 | `.app-nav__role-badge` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2111 | `.app-nav__login, .app-nav__logout` | 13px | 12px | -1 | `--text-caption-size` |
| 2122 | `.app-nav__user` | 13px | 12px | -1 | `--text-caption-size` |
| 2131 | `.app-nav__withdraw` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2211 | `.account-menu__avatar` | 13px | 12px | -1 | `--text-caption-size` |
| 2219 | `.account-menu__province` | 10.5px | 10px | -0.5 | `--text-eyebrow-size` |
| 2220 | `.account-menu__district` | 13px | 12px | -1 | `--text-caption-size` |
| 2249 | `.account-menu__head-name` | 13px | 12px | -1 | `--text-caption-size` |
| 2257 | `.account-menu__item` | 13px | 12px | -1 | `--text-caption-size` |
| 2264 | `.account-menu__item--danger` | 12px | 12px | 0 | `--text-caption-size` |
| 2278 | `.confirm-dialog__message` | 14px | 14px | 0 | `--text-body-size` |
| 2286 | `.confirm-dialog__cancel, .confirm-dialog__confirm` | 13px | 12px | -1 | `--text-caption-size` |
| 2922 | `.app-nav__link` `@@media (max-width: 800px` | 15px | 14px | -1 | `--text-body-size` |
| 2956 | `.app-nav__login` `@@media (max-width: 800px` | 12px | 12px | 0 | `--text-caption-size` |

## 기타 — 선언 6개 (치환 6, 값 변화 5, 예외 0) ✅ 완료

| 줄 | 선택자 | 지금 | → | 이동 | 토큰 / 사유 |
|---|---|---|---|---|---|
| 264 | `.primary-action, .save-action` | 13.5px | 14px | +0.5 | `--text-body-size` |
| 505 | `.ghost-action` | 12.5px | 12px | -0.5 | `--text-caption-size` |
| 1860 | `.cardnews-source` | 11px | 10px | -1 | `--text-eyebrow-size` |
| 2071 | `.mobile-toolbar__status` | 13px | 12px | -1 | `--text-caption-size` |
| 2926 | `.mobile-toolbar__status` `@@media (max-width: 800px` | 12px | 12px | 0 | `--text-caption-size` |
| 3054 | `.mobile-toolbar__status` `@@media (max-width: 520px` | 12.16px | 12px | -0.16 | `--text-caption-size` |