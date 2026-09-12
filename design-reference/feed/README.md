# 핸드오프: 홍보물 피드 UI 개편 (PromHub)

## 개요

`홍보물 피드` 화면과 그 형제 화면(`숏폼 모아보기`·`사진첩`), 상세 모달, 빈 상태·로딩·오류, 반응형까지의 개편안입니다.
목표는 세 가지였습니다.

1. 카드에서 제목이 가장 먼저 읽히게 한다 (지금은 출처 배지 3줄이 제목 위에 쌓여 있다).
2. 지금 어느 갈래(내 것 / 전체)를 보고 있는지 본문에서 읽히게 한다.
3. 서버가 이미 보내 주지만 그리지 않던 값(`deployment`, `generation.model/topic/shortFormScript`)에 자리를 준다 — 단, 상세에서만.

**없는 데이터는 그리지 않는다**가 이 개편의 기본 규칙입니다. 조회·좋아요·공유·저장·댓글·순위·정렬 선택·재생 시간·해상도·패싯(지역/제작자 목록)은 서버에 없으므로 어디에도 등장하지 않습니다.

## 이 번들의 디자인 파일에 대해

`feed-redesign.dc.html` 은 **HTML로 만든 디자인 레퍼런스**입니다. 의도한 모양과 동작을 보여주는 시안이지, 그대로 가져다 쓰는 프로덕션 코드가 아닙니다.
할 일은 **이 시안을 기존 코드베이스의 환경·패턴 안에서 다시 만드는 것**입니다. 이 제품은 바닐라 TS + DOM 문자열 렌더링(`innerHTML`) 구조이므로, 새 프레임워크를 도입하지 말고 현재의 `post-feed.ts` / `styles.css` 구조 안에서 구현하세요.

시안 파일은 캔버스형 문서라 여러 시안이 한 페이지에 나란히 놓여 있습니다. 각 시안에는 `1c`, `2a` 같은 id 뱃지가 붙어 있고, 이 문서는 그 id로 참조합니다.

## 충실도

**High-fidelity.** 색·타이포·간격·상태가 확정값입니다. 아래 「디자인 토큰」의 값을 그대로 쓰세요.
다만 썸네일·영상 자리는 **줄무늬 자리표시자**로 그려져 있습니다 — 실제로는 `media.cardNewsImageUrl` / `cardNewsImageUrls` / `shortFormVideoUrl` 이 들어갑니다.

---

## 지켜야 할 기존 결정 (되돌리지 말 것)

`post-feed.ts` 주석에 근거가 남아 있는 판단들입니다. 개편 중에도 유지합니다.

| 규칙 | 이유 |
|---|---|
| 검색 상자는 목록과 함께 다시 그리지 않는다 | 타이핑 중 입력칸이 사라져 글자가 먹힌다 |
| 「부터 / 까지」는 날짜 **뒤**에 온다 | 한국어 어순 |
| 개수 고르개를 목록 **끝**에 두지 않는다 | 누를 때마다 목록 길이가 달라져 화면이 뛴다 |
| 컨트롤을 `<label>` 로 감싸지 않는다 | 라벨이 클릭을 다시 넘겨 열린 `select` 가 곧바로 닫힌다 |
| 「지역」이라는 낱말을 쓰지 않는다 | 촬영지인지 소속인지 갈린다 |
| 결과 알림(`role="status"`)을 목록에 붙이지 않는다 | 낭독기가 카드 전체를 읽는다 |
| 검색은 300ms 디바운스, 엔터·Esc는 즉시 | 글자마다 서버를 부르지 않는다 |
| 결과 자리 높이를 미리 잡아 둔다 | 맨 아래에서 개수를 바꾼 사람이 위로 튕긴다 |
| 캐러셀은 CSS `scroll-snap` 으로 넘긴다 | JS 슬라이더로 바꾸면 터치·휠·키보드 기본 동작을 잃는다 |
| 대표 사진이 캐러셀 첫 컷을 대체한다 | 같은 사진이 출처 있는 것/없는 것으로 두 번 나오는 것을 막는다 |
| 상세 모달은 피드와 마이페이지가 **공유**한다 | 두 벌로 두면 한쪽만 고쳐진다 |

### 배선용 훅 (이름을 바꾸면 끊김)

`data-post-id` · `data-highlight` · `data-page` · `data-keyword-clear` · `data-search-clear` · `data-mode` · `data-kind` · `data-screen="studio"` ·
`.feed-results` · `.feed-head__note` · `.feed-search__input` · `.feed-search__from` · `.feed-search__to` · `.feed-search__field` · `.feed-search__size-select` · `.post-feed` · `.refresh-button` · `input[name="keyword"]`

⚠️ `.post-card` 는 **피드와 숏폼·사진첩이 함께 씁니다.** 전체 카드와 compact 카드를 같이 고치세요.

---

## 화면

### 1. 홍보물 피드 (시안 `1c`)

**하는 일** — 저장된 홍보물을 훑고, 찾고, 상세를 연다. 읽기 전용(생성은 스튜디오, 수정·삭제·배포는 마이페이지).

**레이아웃 (1440 기준, 본문 1152)**

```
헤더      제목 + 개수 줄 ................... 우측 [새로고침]
          ────────── 1px #EAE7F2 ──────────
본문      grid-template-columns: 198px minmax(0,1fr); gap: 26px
  좌      조건 패널 (sticky 아님, 카드형)
  우      검색줄(44px) → 카드 격자 3열 gap 16 → 쪽 넘김
```

바깥 여백: 헤더 `26px 32px 22px`, 본문 `22px 32px 32px`.

**헤더**
- 제목 `h2` 23px/700, `letter-spacing:-0.02em`, `#1A1626` — **갈래에 따라 문구가 바뀐다**: `내 홍보물` / `모든 홍보물`.
- 부제 13px `#6B6480` — `내가 저장한 홍보물 20개 · 최신순` / `저장된 홍보물 46개 · 최신순`.
  → 현재 `FEED_COPY` 는 `FeedMode` 한 축으로만 갈리고 `feedScope` 칸이 없습니다. **문구표에 scope 축을 추가**해야 합니다(미결 V19).
- 새로고침 단추: 높이 38, `padding 0 14px`, `border 1px #E2DEEE`, `radius 10`, 13px/500 `#4A4359`, 좌측에 14px 회전 화살표 아이콘. hover → `border-color:#C9BEF2; color:#4E24C4`.

**조건 패널 (좌, 폭 198)**
`background:#fff; border:1px solid #E8E5F0; radius 12`, 내부 섹션은 `padding:14px 12px`, 섹션 사이 `1px #EFECF7` 구분선.

| 섹션 | 내용 |
|---|---|
| 누구 것 | `내 홍보물 20` / `모든 홍보물 46` — 행 하나씩, 개수는 우측 정렬 `tabular-nums`. 선택된 행: `background:#EFE9FF; color:#4E24C4; 600`. |
| 형식 | `전체` / `숏폼 모아보기` / `사진첩` — 선택: `background:#F4F2FA; color:#1A1626; 600`. **다른 화면으로 이동**(`mountPostFeed` 3벌). |
| 기간 | 라벨 우측에 「지우기」(11.5px `#6C3CE9` 600). 날짜칸 2개, 높이 34, `border 1px #E4E0EF`, radius 8, 좌측 날짜 12.5px `#2F2A3D` / 우측 `부터`·`까지` 11.5px `#6B6480`. |
| 한 페이지에 | 한 줄, 우측에 `12개 ▾` (높이 30). 선택지 12·18·24·30. |

섹션 라벨: 11px/600 `#655E7A`, `letter-spacing:0.08em`.
행 hover: `background:#F4F2FA`(누구 것) / `#F7F5FC`(형식).

⚠️ **두 축을 한 줄의 탭으로 합치지 마세요.** `feedScope`(누구 것)와 `FeedMode`(형식)는 곱해지는 축입니다.

**검색줄 (우측 열 상단)**
높이 44, `background:#fff; border:1px solid #E2DEEE; radius 11; padding:0 14px`.
좌측 돋보기 16px `#9A93AD` → 입력칸(14px, placeholder `지자체 · 제작자 · 글 내용으로 찾기`, `#6B6480`) → 우측 범위 select `전체 ▾` (높이 30, `background:#F4F2FA`, radius 8, 12.5px `#3F3950`).
범위 값: `all` 전체 / `content` 글 내용 / `municipality` 지자체 / `creator` 제작자.

**카드 (전체 카드)**
`display:flex; flex-direction:column; background:#fff; border:1px solid #E8E5F0; radius 13; overflow:hidden; cursor:pointer`
hover → `border-color:#C9BEF2; box-shadow:0 14px 30px -22px rgba(76,40,190,.55)`, `transition: box-shadow .15s, border-color .15s`.

위에서 아래로:

1. **썸네일** `aspect-ratio:16/10`. 사진이 없으면(7건/46) 자리표시자 대신 **미디어 영역 자체를 생략**하지 말고, 현재처럼 사진 블록을 빼되 아래 본문 영역만 렌더 — 시안에서는 회색 줄무늬로 표시했습니다.
   - 우상단 겹침 표시(배타 아님, 둘 다 붙을 수 있음): `▶ 숏폼`, `N장`. 높이 22, `padding 0 8px`, radius 6, `background:rgba(20,16,32,.78)`, 11px/600 흰색.
   - 좌상단(홈에서 넘어왔을 때만): `홈에서 찾은 글` — `background:#6C3CE9`, 흰색 11px/600.
2. **제목** `h3` 14.5px/600, `line-height:1.45`, `word-break:keep-all`, `letter-spacing:-0.01em`, `#1A1626`. 줄 수 제한 없음(18~49자, 줄바꿈 0건).
3. **작성자 · 날짜** 12px `#6B6480`, `tabular-nums` — `PromHub AI · 2026. 9. 11. 오후 6:38` (`ko-KR`, `dateStyle:medium`, `timeStyle:short`).
4. **본문 미리보기** 12.5px/1.6 `#5C556E`, `-webkit-line-clamp:3`.
5. **제작자 칩** — `margin-top:auto; padding-top:12px; min-height:22px`. 칩: 높이 20, `padding 0 7px`, radius 5, `background:#F4F2F7`, 11px/500 `#4E4964`. 내용은 `creatorLabel()` 네 갈래 중 값이 있는 것만:
   - 이름+지역 → `김홍보 · 전북특별자치도 전주시`
   - 이름만 → `김홍보`
   - 지역만 → `전북특별자치도 전주시`
   - 둘 다 없음(25건/46) → **칩을 렌더하지 않는다.** 「작성자 미상」 같은 대체 문구를 만들지 말 것. `min-height:22px` 때문에 카드 높이는 유지됩니다.

⚠️ **카드에서 뺀 것**: 사진 출처 배지, `AI 문구 · Gemini` 배지. 둘 다 **상세로 이동**했습니다. 카드에 남는 출처 정보는 제작자·소속 하나뿐입니다.

내부 여백 `14px 15px 13px`, 요소 간 `gap:7px`.

**쪽 넘김** — 목록 아래 가운데. `이전`/`1 / 2`/`다음`. 단추 높이 34, `border 1px #E4E0EF`, radius 9, 13px. 비활성 글자 `#6B6480`. 커서 페이징 없음, 쪽 번호 방식 유지(홈 강조의 `pageOf()` 가 이 가정 위에 있음).

**홈에서 넘어온 강조** — `data-highlight="true"` 카드에 `inset:0` 오버레이 `border:2px solid #6C3CE9; radius 13; box-shadow:0 0 0 4px rgba(108,60,233,.14); pointer-events:none`. 모달은 열지 않습니다. 쪽 넘김·검색·개수·갈래·로그인 변화 시 해제.

---

### 2. 상세 모달 (시안 `2a` 문구만 / `2b` 카드뉴스 / `2c` 숏폼)

네이티브 `<dialog>` + `showModal()` 유지. 폭 `min(680px, calc(100% - 32px))`, `max-height: calc(100vh - 32px)`, radius 16.
**피드와 마이페이지가 공유하는 모달**이므로 양쪽을 함께 확인하세요.

위에서 아래로:

1. **제목 + 닫기** — `padding:26px 28px 0`. 제목 22px/700, `line-height:1.4`, `word-break:keep-all`. **줄 수 제한 없음.** 닫기 단추 32×32, `border 1px #E8E5F0`, radius 9.
2. **작성자 · 날짜** 13px `#6B6480` `tabular-nums`.
3. **배포 상태 띠** (`padding:18px 28px 0`) — 높이 자동, `padding:12px 14px`, radius 11.
   - 배포됨(14건/46): `background:#F2EEFD; border:1px solid #DED3F8`. 8px 점 `#6C3CE9` + `배포됨`(13px/600 `#3B2B6B`) + 채널 칩(흰 배경, 11.5px/600 `#4E24C4`) + 우측 `2026. 9. 2. 게시`(12.5px `#5C556E`).
     채널 값: `promhub` · `instagram-feed` · `instagram-story` · `shortform` · `facebook` · `x` → 한국어 라벨로 표기.
   - 미배포: `background:#F7F6FB; border:1px solid #EAE7F2`, 점 `#B7AFC9`, `아직 배포하지 않음` + 보조문 `배포는 마이페이지에서 합니다`. **여기서 배포를 실행하는 단추는 두지 않습니다**(피드는 읽기 전용).
4. **미디어** — 형식은 배타적이지 않으므로 **있는 것만 순서대로** 쌓습니다. 형식 배지·탭은 만들지 않습니다.
   - 영상 있음 → **영상을 먼저**(현재는 본문·태그 아래 맨 끝 → 위로 올림). 9:16, radius 12, 좌상단 코너 라벨, 가운데 재생 버튼. 사진이 함께 있으면 우측에 캐러셀을 나란히(`grid-template-columns:216px minmax(0,1fr); gap:14px`).
   - 사진만 → 1:1 캐러셀 전폭.
   - 컷 0장 → 미디어 영역 자체를 그리지 않음(대체 그림 금지).
   - 캐러셀: 우상단 `1 / N` 카운터(높이 24, `rgba(20,16,32,.78)`), 우측 가운데 `›` 원형 34px(흰색 94%), 하단 가운데 도트 7px. **CSS scroll-snap 유지.**
5. **본문 전문** 14.5px/1.8 `#2F2A3D`, `white-space:pre-wrap`. 자르지 않음(46건 중 18건에 줄바꿈 있음).
6. **해시태그 칩** 0~9개. 높이 26, `padding 0 10px`, radius 7, `background:#F1EDFB`, 12.5px/500 `#4E24C4`. 0개면 영역 생략.
7. **「정보」 표** — `margin:24px 28px 26px; padding:16px 18px; background:#FAF9FD; border:1px solid #EDEAF5; radius 12`, `grid-template-columns:84px minmax(0,1fr); gap:10px 14px`, 12.5px. 라벨 `#6B6480`, 값 `#2F2A3D`.

   | 라벨 | 값 | 출처 |
   |---|---|---|
   | 제작자 | `김홍보 · 전북특별자치도 전주시` | `creatorName` + `province`/`district` |
   | 문구 | `AI 생성 · Gemini (gemini-3.6-flash)` | `generation.provider` + `generation.model` ← **지금 안 쓰는 값** |
   | 사진 | `원본 사진 · 한국관광공사 관광사진 API · 전라북도 전주시 완산구 · 5컷` 또는 `AI 생성 이미지 · Pollinations.ai · 3컷` 또는 `없음` | `imageSource` |
   | 주제 | 만들 때 넣은 주제 원문 | `generation.topic` ← **지금 안 쓰는 값** |
   | 숏폼 대본 | 「펼쳐 보기」(`#4E24C4` 500) → 아코디언 | `generation.shortFormScript` ← **지금 안 쓰는 값** |

   값이 없는 행은 통째로 생략합니다.

---

### 3. 숏폼 모아보기 · 사진첩 — compact 카드 (시안 `3a`, `3b`)

같은 `.post-card` 의 두 번째 모양(`post-card--compact`). 사진과 제목뿐입니다.
이 두 화면은 **레일이 걸려 있지 않아** 본문이 1425px(피드는 1152px)입니다.

바뀌는 것:

- 격자 `gap: 8 → 12`, 카드 안쪽 `padding: 8 → 9`.
- 카드에 **테두리 추가** — `border:1px solid #E8E5F0; radius 12`, hover `border-color:#C9BEF2; box-shadow:0 12px 26px -20px rgba(76,40,190,.55)`. 지금은 테두리가 없어 격자가 한 덩어리로 보입니다.
- 썸네일 1:1, radius 8. 제목 13.5px/600, **2줄 클램프 유지** + 두 줄 자리를 항상 확보(길이에 따라 격자가 어긋나지 않게).
- 숏폼: 좌하단 재생 원형 26px `rgba(20,16,32,.7)`. **재생 시간은 그리지 않습니다** — 서버가 주지 않습니다.
- 사진첩: 우상단 컷 수 칩(`N장`), 1컷이면 생략.

---

### 4. 빈 상태 · 로딩 · 오류 (시안 `4a`~`4e`)

**원칙: 조건 때문에 0건일 때는 헤더·조건 패널·검색을 남기고 목록 자리만 바꾼다.** 조건을 걸어 0건이 됐는데 지울 자리까지 사라지면 안 됩니다. (현재 오류 화면은 화면을 통째로 바꿉니다 — 이것도 목록 자리만 바꾸도록 변경.)

| 갈래 | 화면 |
|---|---|
| **4a 불러오는 중** | 카드 자리 스켈레톤 6장(현재 격자와 같은 열 수). 썸네일 자리 `linear-gradient(100deg,#EFECF7 30%,#F7F5FC 50%,#EFECF7 70%)`, `background-size:220% 100%`, 1.4s 무한 shimmer. 텍스트 바 `#EFECF7`/`#F4F2FA`. 낭독기용 `role="status"` 한 줄은 유지. |
| **4b 검색어 0건** | 검색칸에 입력어를 남기고 × 지우기 노출. 카드 자리에 돋보기 아이콘 + `「{검색어}」에 해당하는 홍보물이 없습니다` (15px/600) + 안내 `검색은 글자 그대로 찾습니다. 낱말을 줄이거나 지자체·제작자 이름으로 바꿔 보세요.` + 단추 `검색어 지우기`(보라) / `모든 홍보물에서 찾기`(흰, 내 피드일 때만). |
| **4c 기간만 0건** | 달력 아이콘 + `2026. 8. 1. – 9. 11. 에 만든 홍보물이 없습니다` + `기간을 넓히거나 지우면 다시 목록이 나옵니다.` + `기간 지우기`. |
| **4d 조건 없이 0건** | 큰 빈 상태. `1:1` 78×78 / `9:16` 56×98 / `TXT` 78×62 줄무늬 슬롯 3개(하단 정렬, radius 10) + `아직 저장한 홍보물이 없습니다`(17px/700) + 기존 문구 `주제를 입력하면 문구·카드뉴스·숏폼이 만들어집니다. 저장한 홍보물이 여기에 쌓입니다.` + CTA `홍보물 만들기 →`(높이 40, `#6C3CE9`, radius 10, `data-screen="studio"`). |
| **4e 요청 실패** | 경고 아이콘(`#B4433F`, 배경 `#FBEDED`) + `홍보물을 불러올 수 없습니다` + **서버가 준 한국어 문장 한 줄** + `다시 시도`. 오류 코드·필드명·재시도 초는 서버가 주지 않으므로 만들지 않습니다. 카드 테두리만 `#F0DEDE`. |

---

### 5. 반응형 (시안 `5a`~`5d`)

경계를 **홈과 통일**합니다 — `1024` · `700`. 여기에 3열↔2열 전환용 `1200` 을 더합니다.
(현재 피드는 800·520이라 801~1024 구간에서 카드가 237px로 눌립니다.)

| 폭 | 레일 | 조건 | 격자 |
|---|---|---|---|
| ≥1200 | 보임 | 좌측 패널 | 3열 gap 16 |
| 1024–1199 | 보임 | **접힘** — `조건` 단추 + 칩 줄 | 2열 gap 14 |
| <1024 | **드로어** (상단바에 햄버거+로고) | 접힘 | 2열 gap 14 |
| <700 | 드로어 | 접힘 | **1열 가로형 카드** |

- **조건 단추** — 높이 42, `border 1px #E2DEEE`, radius 10, 우측에 활성 조건 수 뱃지(`#6C3CE9`, 흰 11px/600).
- **칩 줄** — 시트를 닫아도 남습니다. 갈래 칩은 `background:#EFE9FF; color:#4E24C4; 600`, 나머지는 흰 배경 + `border 1px #E2DEEE`. 각 칩 우측 `×`.
- **조건 시트(5d)** — 아래에서 올라오는 시트. 헤더 `조건` + `모두 지우기`, 섹션은 패널과 같은 순서(누구 것 / 형식 / 기간 / 한 페이지에), 하단에 `20개 보기` 확정 단추(높이 42, `#6C3CE9`).
- **<700 가로형 카드** — `grid-template-columns:124px minmax(0,1fr); gap:12px; padding:10px`. 썸네일 1:1 radius 9, 제목 2줄·본문 2줄 클램프. 1열 세로 카드는 한 장이 화면을 다 먹어 훑기가 안 됩니다.
- 숏폼·사진첩은 레일이 없으므로 1024 규칙이 의미 없습니다. 열 수 전환(3→2→1)만 같은 값으로 맞춥니다.

---

## 인터랙션 · 상태

- **카드 클릭 지점 3곳(썸네일·제목·카드 전체)이 모두 같은 상세 모달을 엽니다.** `data-post-id` 필수. 「자세히 보기」 단추는 카드에서 제거하고 카드 전체를 클릭 대상으로 삼았습니다 — 키보드 접근을 위해 카드를 `<a>` 또는 `role="button"` + `tabindex="0"` 으로 만들고 포커스 링을 주세요.
- **검색**: 300ms 디바운스, 엔터·Esc 즉시. 입력칸은 재렌더하지 않음.
- **조건 변경**(갈래·형식·기간·개수·검색) → `load()` 재호출, 강조(`data-highlight`) 해제.
- **hover**: 카드 테두리 `#C9BEF2` + 그림자, `transition .15s`. 패널 행은 배경만.
- **전환**: 새 애니메이션을 넣지 않았습니다. 모달은 기존 `<dialog>` 동작 그대로.
- **API**: `GET /api/posts` 하나뿐. `page` / `limit`(12·18·24·30, 서버 상한 100) / `keyword` / `field` / `from`·`to`(ISO) / `has`(video·image) / `mine=1`(로그인 필수, 401). 응답 `{ posts, page, totalPages, totalItems }`.
- **정렬은 `createdAt` 내림차순 고정** — 정렬 UI를 만들지 마세요. 홈 갤러리의 「최신 N건」과 `pageOf()` 가 이 가정 위에 있습니다.

## 디자인 토큰

**색**

| 용도 | 값 |
|---|---|
| 배경(셸) | `#F7F6FB` |
| 표면 | `#FFFFFF` |
| 보조 표면 / 정보 표 | `#FAF9FD` |
| 테두리 | `#E8E5F0` · 입력 `#E2DEEE` · 내부선 `#EFECF7` · 얇은선 `#EAE7F2` |
| 본문 잉크 | `#1A1626`(제목) · `#2F2A3D`(본문) · `#3F3950` · `#4E4964` |
| 보조 잉크 | `#5C556E` · `#6B6480`(최소 대비 기준선) · `#655E7A`(라벨) |
| 브랜드 | `#6C3CE9` · 진한 `#4E24C4` · 연한 배경 `#EFE9FF` / `#F1EDFB` / `#F2EEFD` · 테두리 `#DED3F8` · hover 테두리 `#C9BEF2` |
| 중립 칩 | 배경 `#F4F2F7` / `#F4F2FA`, 글자 `#4E4964` |
| 오류 | `#B4433F`, 배경 `#FBEDED`, 테두리 `#F0DEDE` |
| 오버레이 뱃지 | `rgba(20,16,32,.78)` |
| 강조 링 | `#6C3CE9` + `0 0 0 4px rgba(108,60,233,.14)` |

⚠️ 12px 이하 보조 텍스트는 `#6B6480` 보다 밝게 쓰지 마세요(4.5:1 기준). placeholder에만 더 밝은 값을 허용합니다.

**타이포** — Pretendard. 화면 제목 23/700, 모달 제목 22/700, 섹션 제목 17/700, 카드 제목 14.5/600(compact 13.5/600), 본문 14.5/1.8(모달)·12.5/1.6(카드), 메타 12~13, 라벨 11/600 `letter-spacing:.08em`. 제목류 `letter-spacing:-0.02em`, 한국어 제목은 `word-break:keep-all`. 날짜·개수는 `font-variant-numeric:tabular-nums`.

**간격** — 4 / 6 / 8 / 10 / 12 / 14 / 16 / 20 / 22 / 26 / 32.
**radius** — 5(작은 칩) / 6·7(뱃지) / 8·9(컨트롤) / 10·11(입력·단추) / 12·13(카드) / 14·16(패널·모달).
**그림자** — 카드 hover `0 14px 30px -22px rgba(76,40,190,.55)`, 모달 `0 24px 60px -30px rgba(26,22,38,.45)`.

## 에셋

새 이미지·아이콘 에셋 없음. 아이콘은 1.6 굵기 인라인 SVG(돋보기·달력·새로고침·경고)이며 기존 아이콘 세트가 있으면 그것으로 대체하세요.
썸네일 자리의 줄무늬(`repeating-linear-gradient(135deg,#EDEAF6 0 8px,#E5E1F2 8px 16px)`)는 **시안용 자리표시자**입니다 — 빈 상태 4d의 `1:1 / 9:16 / TXT` 슬롯만 실제로 쓰입니다.

## 파일

- `feed-redesign.dc.html` — 전체 시안. 턴별로 섹션이 나뉘어 있고 id 뱃지로 참조합니다.
  - `1c` 피드 목록 / `2a`~`2c` 상세 모달 / `3a`·`3b` compact / `4a`~`4e` 빈 상태·로딩·오류 / `5a`~`5d` 반응형
- `facts.md` — 개편 전 실측·코드 조사 자료(데이터 46건 기준). 숫자와 제약의 근거입니다.
- `screenshots/` — 시안 캡처(2x). 파일명이 시안 id와 대응합니다.

  | 파일 | 시안 |
  |---|---|
  | `1c-feed-list.png` | 피드 목록 |
  | `2a-detail-copy.png` · `2b-detail-cardnews.png` · `2c-detail-shortform.png` | 상세 모달 세 갈래 |
  | `3a-compact-shortform.png` · `3b-compact-photos.png` | compact 카드 |
  | `4a-loading-skeleton.png` · `4b-empty-search.png` · `4c-empty-daterange.png` · `4d-empty-first-run.png` · `4e-error.png` | 빈 상태·로딩·오류 |
  | `5a-1024-1199.png` · `5b-below-1024.png` · `5c-below-700.png` · `5d-filter-sheet.png` | 반응형 |

## 구현 시 손대는 곳 (조사 기준)

`src/features/post-feed/post-feed.ts`(743줄, `innerHTML` 5곳: `renderShell`·`renderPosts`·`renderError`·`openPostDialog`·로딩) · `types.ts` · `styles.css`(`.post-card` 계열 1417~1466, 모달 1740, 반응형 7369~7698).

⚠️ **`generation.sourcePhoto` 는 서버가 보내는데 `Post` 타입에 선언이 없어 조용히 버려집니다.** 정보 표에서 쓰려면 타입부터 추가해야 합니다.
⚠️ `post-feed.ts` 의 78%가 팀원 작성입니다. 범위를 정하기 전에 팀과 합의하세요.
