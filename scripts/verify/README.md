# 화면 검증 스크립트

브라우저 없이 돌려서 화면 규칙이 깨졌는지 확인하는 개발용 도구다.
소스에서 함수와 CSS 규칙을 그대로 꺼내 실행하므로, 검사 대상은 언제나 지금 저장소의 코드다.

```
pnpm verify              전부 순서대로 돌린다. 하나라도 실패하면 거기서 멈춘다
node scripts/verify/verify-gallery.ts    하나만 돌릴 때
```

저장소 루트에서 실행해야 한다. 소스 경로를 `src/...`로 읽는다.
Node 22.6 이상이면 `.ts`를 그대로 실행한다(타입 스트리핑). 별도 빌드가 필요 없다.

## 무엇을 검사하는가

| 스크립트 | 검사 내용 |
|---|---|
| `verify-gallery.ts` | 사진첩의 정렬된 행 배치. `design-reference/gallery-v1.html`의 행 구성·높이를 그대로 재현하는지, 행이 가로를 정확히 채우는지, 마지막 행과 상한에 걸린 행의 높이가 폭주하지 않는지 |
| `verify-modal.ts` | 사진 상세 모달. 크롭 손실률 계산(21:9→9:16이 76% 등), 규격 칩 4개와 접근성 속성, 값이 없을 때의 생략 처리, 뷰포트를 넘지 않는 모달 크기, 520px에서 칩이 한 줄에 들어가는지 |
| `verify-a11y.ts` | 사진첩 그리드 카드. `<figure>` 안에 실제 `<button>`을 두는 구조, `figcaption`이 막내인지, 층 순서(이미지 < 그라디언트 < 글자 < 히트), 포커스 링이 잘리지 않는지, 사진 위 글자의 대비 |
| `labels.ts` | 이미지·문구 출처 표기. 검수·배포·피드 카드·피드 상세 네 곳의 문구가 같은지, 제공자별 배지가 맞는지, 옛 데이터에서 깨지지 않는지 |
| `verify-tourism-place.ts` | 관광사진의 제목·촬영지 매칭. 이름이 같은 곳이 여럿일 때 주소로 골라내는지 |
| `verify-tourism-photo-status.ts` | 관광사진을 못 가져왔을 때. 404는 조용히 숨기고 나머지 오류는 알리는지 |
| `verify-short-form.ts` | 숏폼에 사진 여러 장. 사진이 틈·겹침 없이 이어지는지, 장수별 총 길이, 그리고 화면과 서버가 같은 숫자를 쓰는지(장당 시간·최소 길이·최대 장수) |
| `verify-dialog.ts` | 닫힌 `<dialog>`가 화면에서 사라지는지. 다이얼로그 **자신에게** `display`를 주면 브라우저 기본값 `dialog:not([open]) { display: none }`을 덮어 닫아도 상자가 남는다. 대상 목록은 소스에서 뽑으므로 새 다이얼로그도 자동으로 걸린다 |
| `verify-fixed-containing-block.ts` | 화면 셸(`#app` · `.screen` · `main.ts` 셸 마크업의 모든 id)에 **`position: fixed` 의 기준점을 옮기는 속성**이 들어갔는지. `transform`·`rotate`·`scale`·`translate`·`filter`·`backdrop-filter`·`perspective`·`contain: layout\|paint\|content\|strict`·`content-visibility: auto\|hidden`·`will-change` 에 그 이름이 든 것. **하나만 붙어도 `fixed` 요소 여덟이 한꺼번에 뷰포트를 떠난다**(102절 실측: 서랍이 화면 밖으로 434.5px). 보호 대상은 `main.ts` 에서 읽으므로 **화면이 늘어도 저절로 걸린다** |
| `verify-social-metric-deltas.ts` | Instagram·Facebook·X 게시물의 누적 조회수·좋아요를 게시일에 몰지 않고 저장된 일별 스냅샷 증가분을 관측일에 재배치하는지, 총 조회수에 실측값만 합산하고 계정 통계 실패 시에도 그래프를 복구하는지 |
| `verify-security.ts` | AI·이미지 프록시 인증과 사용량 제한, 회원가입 계정의 서버 AI 차단, 세션 버전 폐기와 쿠키 수명, 로그인 시도 제한, 회원 탈퇴 시 SNS 토큰·성과 정리, 요청 URL이 Host 헤더를 신뢰하지 않는지 |

## 검사가 실패했을 때

실패가 곧 코드 결함은 아니다. **기능을 일부러 바꾼 뒤라면 스크립트가 낡은 것이다.**
실제로 워터마크 안내 띠를 없앴을 때, 1열 판정을 뷰포트 폭으로 옮겼을 때,
배지 표기를 바꿨을 때 세 번 모두 스크립트 쪽을 고쳐야 했다.

먼저 "기능이 바뀌었나"를 확인하고, 바뀐 게 맞으면 스크립트의 기대값을 갱신한다.

## 구조

⚠️ 두 가지 방식이 섞여 있다.

`verify-tourism-place.ts` 와 `verify-short-form.ts` 는 **소스를 그대로 import 한다.**
그러려면 검사할 모듈이 아무것도 import 하지 않아야 한다 — 서버 코드는 상대 경로를 `.js` 로
적는데 실제 파일은 `.ts` 라 Node 가 찾지 못하기 때문이다.
그래서 순수한 계산은 별도 파일로 떼어 둔다(`tourism-place-match.ts`, `shotstack-timeline.ts`).

아래 방식은 나머지 스크립트가 쓴다.

각 스크립트는 소스에서 필요한 함수만 중괄호 짝을 세어 떼어내고,
OS 임시 폴더에 `.mts`로 쓴 뒤 import해서 실행한다.
임시 폴더에는 `package.json`이 없어 `.ts`는 CommonJS로 잡히므로 `.mts`를 쓴다.
`document`나 `window`가 필요한 함수는 최소한만 흉내 낸 객체를 넣는다.
