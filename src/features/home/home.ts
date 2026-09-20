// 랜딩·상단바와 같은 로고 마크를 쓴다. 04 배포 다이어그램이 세 번째 자리다(40절) — 75절.
// brandMarkSmall 은 푸터 16×18 전용 — 도형이 다르지만 P 는 같은 상수에서 온다(76절).
import { brandMark, brandMarkSmall } from "../brand/brand-mark";
// 랜딩과 같은 슬라이드 모듈·같은 지역 매핑을 쓴다. 두 벌이 되면 갈라진다(40절) — 73절.
import { homeRegionFilter, regionSearchTerm } from "../gallery/region-data";
import { startPhotoSlides } from "../landing/photo-slides";
// ⚠️ 히어로 제목·본문도 랜딩에서 가져온다(114절). 박아 두면 **두 벌**이 되어 한쪽만 고치게 된다 —
// `landing.ts` 머리말이 40절을 근거로 그렇게 적어 뒀는데 홈이 그 두 벌이었다. `auth.ts` 는 이미 이 길을 쓴다.
import { INTRO_LEAD, INTRO_TITLE_LINES } from "../landing/landing";
// 둘러보기는 **실제 저장된 홍보물**을 보여 준다. 피드와 같은 목록을 같은 함수로 받는다(40절) — 79절.
import { fetchPosts } from "../post-feed/post-api";
import type { Post } from "../post-feed/types";
// 성과는 **계산을 하나도 새로 안 쓴다.** 그 모듈 머리말이 「계산은 공유, 표현은 분리」(25절)이고
// 홈은 deck·성과 화면에 이은 **세 번째 화면**이다. 같은 데이터로 다른 값이 보이면 명백한 버그다 — 80절.
import { fetchLeaderboard } from "../leaderboard/leaderboard-api";
import { METRICS, PERIOD_OPTIONS, formatDate, numberFormatter, sumPlatform, sumTrend } from "../leaderboard/leaderboard-metrics";
import type { LeaderboardData, LeaderboardMetric, SocialPlatform, SocialTrend } from "../leaderboard/types";
import type { HomeAuthDetail, HomeFaq, HomeFormat, HomeGalleryCard, HomeGalleryFormat, WorkflowStep } from "./types";

/**
 * 제작 흐름 01~04. 시안 D 의 문구를 그대로 쓴다(`home.reference.html:162-264`).
 *
 * ⚠️ 02·03 은 **자리표시자 그라데이션**이었고 04 는 우리가 만든 배포 다이어그램이었다.
 *    셋 다 `design-reference/home/workflow-diagrams/` 의 조각으로 바뀌었다 — 82절.
 *    **캡처를 기다리던 자리가 없어졌다**(할 일 V5 의 성격이 바뀌었다).
 */
const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: "brief", index: "01", name: "주제 입력", tone: "violet", visual: "form",
    // ⚠️ 「올릴 채널」을 뺐다(116절) — 브리프 폼에 채널 칸이 없다(ContentBrief: topic·audience·region·
    //    knownFacts·tone·goal). 채널은 04 배포에서 고른다. 옆 그림의 「채널」 칩은 aria-hidden 목업이다.
    description: "축제명이나 관광지 이름을 입력하고, 읽는 사람과 말투, 목표까지 함께 설정하면 그에 딱 맞는 초안이 만들어집니다",
  },
  // ⚠️ 숏폼을 뺐다(114절) — 자동으로 만들어지는 것은 문구와 카드뉴스뿐이다. 숏폼은 올린다.
  // ⚠️ 「동시에」도 뺐다(116절) — 「문구 만들기」는 문구만 내고, 카드뉴스는 「카드뉴스 만들기」를 따로 누른다.
  //    스튜디오 자신이 「문구 → 카드뉴스 → 숏폼 순서로 진행됩니다」라고 적는다.
  { id: "generate", index: "02", name: "생성", tone: "sky", visual: "generate", description: "문구가 먼저 나오고, 이어서 카드뉴스가 만들어집니다" },
  // ⚠️ 「검수」→「검토」(116절) — 스튜디오 STEP_NAMES 가 먼저 「검토」로 바꿨는데 홈·랜딩만 남아 있었다.
  //    「승인」도 뺐다 — 그런 단추가 없다. 실제 단추는 「배포 단계로 넘어가기」다.
  { id: "review", index: "03", name: "검토", tone: "rose", visual: "review", description: "담당자가 읽고 고친 뒤 배포로 넘깁니다" },
  { id: "publish", index: "04", name: "배포", tone: "violet", visual: "deploy", description: "여러 채널로 한 번에 내보냅니다" },
];

/**
 * 채널 넷 — **04 배포 다이어그램과 ⑦ 성과가 함께 쓴다.**
 *
 * ⚠️ 04 를 조각으로 바꾸면서 **`mark`(IG·YT·FB·X) 를 뺐다** — 쓰는 곳이 0이 됐다.
 *    ⚠️ 그런데 **배열 자체는 못 지운다** — 성과의 `CHANNEL_LABELS` 가 여기서 한글 이름을 가져간다.
 *    「04 를 지우면 함께 없어진다」고 셌던 것 중 이 하나가 남았다(82절).
 * ⚠️ 75절이 「우리에겐 공식 애셋이 없어 글자 표식을 쓴다」고 정했는데, 조각이 브랜드 로고를
 *    근사해 그려 왔다. **그 결정이 조각 안에서 뒤집혔다** — 82절에 적었다.
 */
const DEPLOY_NODES = [
  { platform: "instagram", label: "인스타그램" },
  { platform: "youtube", label: "유튜브" },
  { platform: "facebook", label: "페이스북" },
  { platform: "x", label: "X" },
] as const;

const FORMATS: HomeFormat[] = [
  {
    id: "text",
    tone: "violet",
    icon: "text",
    title: "한 번에 완성되는<br>문구와 해시태그",
    description: "축제명만 입력해도 채널 톤에 맞춘 게시글 문구와 해시태그가 자동으로 만들어집니다.",
  },
  {
    id: "card-news",
    tone: "pink",
    icon: "image",
    title: "채널 규격에 맞춘<br>카드뉴스 이미지",
    // 2048×2048 이었다. 실제 규격은 1080×1080 이고 v2E 시안도 그렇게 고쳤다 — 69절 13.
    // ⚠️ 「즉시」를 뺐다(116절) — 스튜디오 빈 상태가 「이미지는 조금 더 걸린다」고 말한다. 1080×1080 은
    //    69절이 정한 채널 규격(인스타 피드 크롭)이라 둔다. 생성 원본은 제공자에 따라 1024·2048 이다.
    description: "실제 한국관광공사 사진을 기반으로 1080×1080 정사각형 카드뉴스 이미지를 생성합니다.",
  },
  {
    id: "short-form",
    tone: "mint",
    icon: "play",
    title: "완성도 높은<br>9:16 숏폼 영상",
    /*
     * ⚠️⚠️ **길이를 말하지 않는다**(114절). `6df158c` 가 숏폼 자동 생성을 걷고 **업로드**로
     *    바꿨으므로 **우리가 길이를 정하지 않는다** — 올리는 사람이 정한다.
     * ⚠️ 예전 값의 이력은 남긴다 — 「15초」가 아니라 **15~25초**(5초/장 · 3~5장)라고 69절 19 가
     *    정했고, v2E 시안은 아직 「15초」다(75절). **그 수가 셋 다 이제 쓰이지 않는다.**
     */
    description: "만들어 둔 9:16 세로 영상을 올리면 카드뉴스·문구와 한 묶음으로 채널에 나갑니다.",
  },
];

/**
 * FAQ 4문항. 시안 G 의 문구를 그대로 옮긴다(`home.reference.html:609-612`).
 *
 * ⚠️ **4번의 「15초」만 고쳤다.** 69절 19 가 「5초/장 · 최소 3장 · 최대 5장」으로 정했고
 *    ④ 에서 기능 카드를 이미 「15~25초」로 고쳤다. 그대로 두면 **같은 화면에 두 값이 남는다** — 76절.
 * ⚠️ **나머지 문구는 임시다.** 특히 「평균 2분 안에」는 근거를 못 찾았다 — 76절 「나중에 고칠 것」.
 */
const FAQS: HomeFaq[] = [
  {
    id: "photo",
    question: "사진은 어떻게 처리되나요?",
    answer: "한국관광공사 오픈 API에서 받아온 원본 사진을 채널 규격에 맞게 자동으로 잘라냅니다. 색 보정이나 생성 편집은 하지 않습니다.",
  },
  {
    id: "edit",
    question: "만들어진 문구를 직접 수정할 수 있나요?",
    // ⚠️ 「검수」→「검토」 · 「승인」→「배포 단계로 넘기기 전에는」(116절) — 승인 단추가 없다.
    answer: "검토 단계에서 문구, 해시태그, 카드뉴스 문안을 모두 수정할 수 있습니다. 배포 단계로 넘기기 전에는 어떤 채널로도 나가지 않습니다.",
  },
  {
    id: "channel",
    question: "어떤 채널로 바로 배포되나요?",
    // ⚠️ 배포 채널 여덟 중 둘(카카오톡 채널·유튜브 커뮤니티)은 mode: "manual" — 파일을 내려받아
    //    직접 올린다(content-studio.ts CHANNELS). 「한 번에」가 전부에 참은 아니라 FAQ 에서만 갈라 말한다(116절).
    answer: "인스타그램, 유튜브 쇼츠, 페이스북, X는 계정을 한 번 연결하면 채널을 골라 한 번에 게시됩니다. 카카오톡 채널과 유튜브 커뮤니티는 파일을 내려받아 직접 올립니다.",
  },
  {
    id: "video",
    // ⚠️ 「얼마나 걸리나」를 「어떻게 올리나」로 바꿨다(114절) — 이제 우리가 만들지 않는다.
    //    76절이 「평균 2분 안에」의 근거를 못 찾아 미결로 두었는데, 그 문장 자체가 없어졌다.
    question: "숏폼 영상은 어떻게 올리나요?",
    answer: "완성된 9:16 MP4 파일을 올리면 카드뉴스·문구와 함께 저장돼 채널로 함께 나갑니다.",
  },
];

/**
 * 둘러보기 형식 탭 셋. 시안 라벨·비율·해상도·트랙 높이를 그대로 쓴다(README:222-225).
 *
 * ⚠️ **해상도는 형식에서 나오는 고정 문자열**이고 이미지의 실제 픽셀이 아니다 — 시안이 그렇게 정했다.
 * ⚠️ `rail` 은 우연한 수가 아니다 — `258 × 비율 + 11(캡션 여백) + 30(캡션 줄)` 이다.
 *    4:3 → 193.5+41 = 234.5 ≈ **235** · 1:1 → 258+41 = **299** · 9:16 → 458.7+41 = 499.7 ≈ **500**.
 *    그래서 캡션 줄 높이를 30px 로 못 박는다 — 거기가 흔들리면 이 상수가 다 어긋난다.
 */
const GALLERY_TABS: Array<{ id: HomeGalleryFormat; label: string; ratio: string; resolution: string; rail: number }> = [
  { id: "text", label: "문구 4:3", ratio: "4 / 3", resolution: "1440×1080", rail: 235 },
  { id: "card-news", label: "카드뉴스 1:1", ratio: "1 / 1", resolution: "1080×1080", rail: 299 },
  { id: "short-form", label: "숏폼 9:16", ratio: "9 / 16", resolution: "1080×1920", rail: 500 },
];

/** 시안이 정한 기본 선택(README:222). */
const GALLERY_DEFAULT: HomeGalleryFormat = "card-news";

/** 카드 폭 258 + 간격 22. 시안이 트랙을 `translateX(-idx * 280)` 으로 민다. */
const GALLERY_STEP = 280;

/**
 * 형식마다 최대 몇 장.
 * ⚠️ 시안은 「형식마다 8장」인데 **실데이터가 모자라면 모자란 대로 둔다**(문구 7건).
 *    8장을 채우려 반복하거나 지어 넣지 않는다 — 그것이 가짜다(79절).
 */
const GALLERY_MAX = 8;

/** 한 번에 받는 글 수(서버 상한 100). 형식 판정은 받아서 여기서 하므로 **요청은 1건**이다. */
const GALLERY_FETCH_LIMIT = 100;

/**
 * 성과 요약 카드 셋의 면 색. 시안 `#F5F3FF` / `#EDF4FF` / `#FFF1F7` 이고
 * 앞뒤 둘은 `--home-violet-tint` · `--home-rose-tint` 와 **값이 같다**. 가운데만 (5,3,3) 차이라 흡수했다.
 * ⚠️ 지표 이름은 여기서 안 짓는다 — 공용 `METRICS` 에서 오고 「총 」만 붙인다.
 *    그래야 deck·성과 화면과 **같은 말**이 된다(둘 다 「총 조회수 / 총 좋아요 / 총 구독자」).
 */
const PERF_TONES: Record<LeaderboardMetric, "violet" | "sky" | "rose"> = {
  views: "violet",
  likes: "sky",
  followers: "rose",
};

/**
 * ⚠️⚠️ **막대로 그리기 시작하는 최소 건수.**
 *
 * 막대 차트는 **비교**를 위한 그림이다. 1건은 비교가 아니고, 2건은 「둘 중 큰 것」이라
 * 글 한 줄이 더 빠르다. **형태가 읽히기 시작하는 것은 3~4개부터**다(시안은 12개를 가정했다).
 * 그래서 그 미만이면 차트 대신 **글로 말한다** — 「실측 N건 · 나머지 M건은 동기화 전입니다」.
 *
 * ⚠️ **저절로 갈린다.** 배포·동기화가 쌓여 `measured` 가 4건이 되는 날 막대로 바뀐다 —
 *    나중에 이 자리를 다시 손댈 필요가 없다. `metricsSource` 는 **연결된 채널에 실제로 배포되고
 *    스냅샷이 하나라도 잡히면** `measured` 가 된다(`leaderboard-routes.ts:122`).
 */
const MEASURED_CHART_MIN = 4;

/** 막대로 보일 최대 건수. 시안 12칸 = 글 6건 × (조회 수 · 좋아요) 두 막대. */
const PERF_CHART_POSTS = 6;

/**
 * 채널 이름 — **한글**이다.
 *
 * ⚠️ 공용 `PLATFORM_LABELS` 는 영문(`Instagram`)이고 시안 F 의 상세 표는 한글(`인스타그램`)이다.
 *    그런데 **홈은 이미 한글 어휘를 쓴다** — 04 배포 다이어그램의 `DEPLOY_NODES` 가 그것이다(75절).
 *    한 화면 안에서 같은 채널이 두 이름으로 불리면 안 되므로 **그쪽에서 가져다 쓴다.**
 */
const CHANNEL_LABELS = Object.fromEntries(
  DEPLOY_NODES.map((node) => [node.platform, node.label]),
) as Record<SocialPlatform, string>;

/** 도넛 조각 색. 채널마다 하나씩, 남는 몫은 `--line-strong`(시안 `#E1DEF0`). */
const CHANNEL_TONES: Record<SocialPlatform, string> = {
  instagram: "var(--home-rose)",
  youtube: "var(--home-violet-bright)",
  facebook: "var(--home-sky)",
  x: "var(--tone-mint-icon)",
};

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

/**
 * 섹션 배지. 시안은 세 섹션(WORKFLOW · GALLERY · ANALYTICS)이 같은 알약에 아이콘만 갈아 낀다(README:196).
 * WORKFLOW 아이콘은 「하나가 둘로 갈라지는 선」(README:197),
 * GALLERY 는 「1:1 사각형 외곽선 + 9:16 세로 사각형 면 겹침」(README:198),
 * ANALYTICS 는 키가 다른 막대 셋이다. **셋이 다 찼다.**
 */
const BADGE_ICONS: Record<"workflow" | "gallery" | "analytics", string> = {
  workflow: `
              <svg class="home-badge__icon" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
                <path d="M5.2 7 8.8 3.4M5.2 7l3.6 3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                <circle cx="2.6" cy="7" r="2.6" fill="currentColor"/>
                <circle cx="11.4" cy="3.4" r="2.6" fill="currentColor"/>
                <circle cx="11.4" cy="10.6" r="2.6" fill="currentColor"/>
              </svg>`,
  gallery: `
              <svg class="home-badge__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <rect x="2.5" y="5" width="11" height="11" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.9"/>
                <rect x="14" y="8" width="7.5" height="12" rx="2.2" fill="currentColor"/>
              </svg>`,
  analytics: `
              <svg class="home-badge__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <rect x="3" y="13" width="4.4" height="8" rx="1.6" fill="currentColor"/>
                <rect x="9.8" y="8" width="4.4" height="13" rx="1.6" fill="currentColor"/>
                <rect x="16.6" y="3.5" width="4.4" height="17.5" rx="1.6" fill="currentColor"/>
              </svg>`,
};

function sectionBadge(kind: "workflow" | "gallery" | "analytics"): string {
  return `
            <p class="home-badge">${BADGE_ICONS[kind]}${kind.toUpperCase()}
            </p>`;
}

/* ---------- 워크플로 02·03·04 다이어그램 (조각 · 82절) ---------- */

/**
 * 형식 아이콘 셋 — **02 의 결과 노드와 03 의 검토 캡슐이 같은 것을 쓴다.**
 * ⚠️ 조각은 같은 SVG 를 두 자리에 각각 적어 두었다. 그대로 옮기면 한쪽만 고쳐질 수 있어
 *    한 벌로 모았다(40절).
 */
const WF_FORMAT_ICONS = {
  text: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.4" y="4" width="15.2" height="2.1" rx="1.05" fill="#5B3BE0"/><rect x="2.4" y="9" width="15.2" height="2.1" rx="1.05" fill="#5B3BE0" opacity="0.62"/><rect x="2.4" y="14" width="9.4" height="2.1" rx="1.05" fill="#5B3BE0" opacity="0.38"/></svg>',
  card: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.6" y="2.6" width="14.8" height="14.8" rx="3.4" stroke="#2B6BC4" stroke-width="2"/><path d="M5.4 13.6 L8.6 9.8 L11.2 12.4 L14.6 8" stroke="#2B6BC4" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  short: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="5.6" y="1.8" width="8.8" height="16.4" rx="2.6" stroke="#C0417B" stroke-width="2"/><path d="M8.8 7.6 L12.4 10 L8.8 12.4 Z" fill="#C0417B"/></svg>',
} as const;

/**
 * 04 의 채널 아이콘 넷.
 * ⚠️ **75절 결정이 여기서 뒤집혔다** — 「공식 애셋이 없어 글자 표식(IG·YT·FB·X)을 쓴다」였는데
 *    조각이 브랜드 로고를 근사해 그려 왔다. 근사한 것이라 여전히 공식 애셋은 아니다(82절).
 */
const WF_CHANNEL_ICONS: Record<string, string> = {
  instagram: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.6" stroke="#E1306C" stroke-width="2.1"/><circle cx="12" cy="12" r="4.4" stroke="#E1306C" stroke-width="2.1"/><circle cx="17.4" cy="6.6" r="1.35" fill="#E1306C"/></svg>',
  youtube: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="1.5" y="5" width="21" height="14" rx="4.2" fill="#FF0000"/><path d="M10 9.2 L15.4 12 L10 14.8 Z" fill="#FFFFFF"/></svg>',
  facebook: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1877F2"/><path d="M14.6 8.2 H13.2 C12.5 8.2 12.2 8.6 12.2 9.3 V10.5 H14.5 L14.2 12.9 H12.2 V20.2 H9.6 V12.9 H8 V10.5 H9.6 V9 C9.6 6.9 10.8 5.9 12.7 5.9 C13.5 5.9 14.2 6 14.6 6.05 Z" fill="#FFFFFF"/></svg>',
  x: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="4.6" fill="#0F1419"/><path d="M6.4 6.2 H9.3 L11.9 9.9 L14.9 6.2 H17.4 L13.2 11.3 L17.8 17.8 H14.9 L12.1 13.8 L8.8 17.8 H6.3 L10.8 12.3 Z" fill="#FFFFFF"/></svg>',
};

/** 검토 완료 체크 — 03 의 캡슐 셋이 같은 것을 쓴다. */
const WF_CHECK = '<svg class="wf-check" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.3 L4.6 8.9 L10 3.2" fill="none" stroke="#4AA37B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * 연결선 한 가닥 — 바탕선과 흐르는 대시 **두 겹**이다.
 * ⚠️ 두 겹이 **같은 `d`** 를 써야 한다. 따로 적으면 한쪽만 고쳐져 선이 갈라진다.
 */
function wfWire(path: string, gradient: string, delay: number): string {
  return `
                <g>
                  <path class="wf-wire-base" stroke="url(#${gradient})" d="${path}"/>
                  <path class="wf-wire-flow" d="${path}" style="animation-delay:${delay}s;"/>
                </g>`;
}

/** 그라데이션 정의. id 는 조각마다 달라야 한다 — 한 문서 안에 셋이 함께 있다. */
function wfGradient(id: string): string {
  return `
                <defs>
                  <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="#7C5CFF"/>
                    <stop offset="1" stop-color="#C3B0FF"/>
                  </linearGradient>
                </defs>`;
}

/**
 * 중앙 칩 — **02·03·04 셋이 공유한다.** 구분은 배지로만 한다(02 `AI` · 03 `검수` · 04 없음).
 *
 * ⚠️⚠️ P 마크는 **`brandMark()` 를 가져다 쓴다.** 조각은 같은 도형을 인라인으로 들고 왔는데
 *    (기둥·볼·진행 토막·머리·어깨가 전부 일치) **카운터를 흰색으로 칠하고 색을 `#6E4BFF` 로 못 박았다.**
 *    75절이 「칠하면 밝은 면에 어두운 타일이 박히고, 뚫어 두면 둘 다에서 맞다」로 이미 판단한 자리라
 *    그대로 붙였으면 **P 가 네 벌째**가 됐다 — 40절이 막으려는 것이 그것이다(82절).
 */
function wfChip(badge?: string): string {
  return `
              <div class="wf-chip-wrap">
                <div class="wf-chip">${brandMark("wf-chip__mark")}
                  <div class="wf-chip-word">Prom<em>Hub</em></div>${badge ? `
                  <div class="wf-badge">${escapeHtml(badge)}</div>` : ""}
                </div>
              </div>`;
}

/**
 * 02·03·04 의 다이어그램.
 *
 * ⚠️ **좌표가 두 벌이다** — 연결선은 `viewBox` 단위(520×325)이고 칩·pill·노드는 CSS px 이다.
 *    선의 양 끝을 요소의 **중심**에 두어 폭이 바뀌어도 틈이 안 생기게 짜여 있다.
 *    수치를 고치려면 `design-reference/home/workflow-diagrams/READ-ME-FIRST.md` 를 먼저 읽을 것.
 * ⚠️ **여백을 4의 배수로 안 맞췄다** — 아래 CSS 주석에 이유가 있다(82절).
 */
function wfFigure(kind: "generate" | "review" | "deploy"): string {
  if (kind === "generate") {
    /*
     * ⚠️⚠️ **숏폼 가지를 걷었다**(114절 7-2). `6df158c` 뒤로 숏폼은 **AI 가 만드는 것이 아니라
     *    올리는 것**이라, 여기 두면 그림이 「AI 가 숏폼을 낸다」고 거짓말을 한다.
     * ⚠️ **03 검수·04 배포에는 그대로 둔다** — 그 둘은 **올린 숏폼도 포함**하므로 지금도 맞다.
     *    걷을 곳은 02 하나뿐이었다.
     */
    const targets = [
      { icon: WF_FORMAT_ICONS.text, label: "문구" },
      { icon: WF_FORMAT_ICONS.card, label: "카드뉴스 1:1" },
    ].map((item) => `
                <div class="wf-target">
                  <span class="wf-node">${item.icon}</span>
                  <span class="wf-target-label">${escapeHtml(item.label)}</span>
                </div>`).join("");
    return `
            <div class="home-step__visual wf-figure" aria-hidden="true">
              <svg class="wf-wires" viewBox="0 0 520 325" aria-hidden="true">${wfGradient("wfGradGen")}
                <path class="wf-wire-hint" d="M96 162 H230"/>${
    // 가지 2개. 끝 x = round(520 × 0.68 + 18) = 372
    // ⚠️ 끝 y 는 **재서 얻었다**(114절 7-2). `.wf-targets` 가 `space-evenly` 라 가지 수가 바뀌면
    //    자리가 다시 나뉜다 — 셋일 때 72·162·252 였고 **둘이면 103·222** 다(브라우저 실측,
    //    아이콘 중심이 viewBox 로 102.9·222.1). 가지를 늘리거나 줄이면 여기를 다시 재라.
    // ⚠️ 시작 y 는 162(AI 칩 중심) 둘레로 좁혔다 — 셋일 때 155·162·169 였다.
    wfWire("M290 158 C 352 158 356 103 372 103", "wfGradGen", 0)}${
    wfWire("M290 166 C 352 166 356 222 372 222", "wfGradGen", 0.5)}
              </svg>
              <div class="wf-source">
                <div class="wf-pill"><span class="wf-live"></span><span>주제 입력</span></div>
                <span class="wf-caption">진주 남강유등축제</span>
              </div>${wfChip("AI")}
              <div class="wf-targets wf-targets--gen">${targets}
              </div>
            </div>`;
  }

  if (kind === "review") {
    const inputs = [
      { icon: WF_FORMAT_ICONS.text, label: "문구" },
      { icon: WF_FORMAT_ICONS.card, label: "카드뉴스" },
      { icon: WF_FORMAT_ICONS.short, label: "숏폼" },
    ].map((item) => `
                <div class="wf-input">
                  <span class="wf-node--sm">${item.icon}</span>
                  <span class="wf-input-label">${escapeHtml(item.label)}</span>${WF_CHECK}
                </div>`).join("");
    return `
            <div class="home-step__visual wf-figure" aria-hidden="true">
              <svg class="wf-wires" viewBox="0 0 520 325" aria-hidden="true">${wfGradient("wfGradRev")}
                <path class="wf-wire-hint" d="M290 162 H408"/>${
    // 모이는 가지 3개. 출발 x = 150(캡슐 안), 끝 x = 230(칩 아래)
    wfWire("M150 72 C 194 72 192 155 230 155", "wfGradRev", 0)}${
    wfWire("M150 162 C 194 162 192 162 230 162", "wfGradRev", 0.5)}${
    wfWire("M150 253 C 194 253 192 169 230 169", "wfGradRev", 1)}
              </svg>
              <div class="wf-inputs">${inputs}
              </div>${wfChip("검토")}
              <div class="wf-outcome">
                <div class="wf-outcome-pill">
                  <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.3 L4.6 8.9 L10 3.2" fill="none" stroke="#5B3BE0" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  <span>배포 준비 완료</span>
                </div>
                <!-- ⚠️ 「4개 채널」→「다채널」(116절) — 랜딩 요약과 같은 말. 그림의 아이콘 넷(DEPLOY_NODES)은 그대로다. -->
                <span class="wf-caption">다채널 대기</span>
              </div>
            </div>`;
  }

  // ⚠️ 채널 이름은 DEPLOY_NODES 에서 가져온다 — 조각에 박힌 글자를 두면 성과 화면과 두 벌이 된다.
  const channels = DEPLOY_NODES.map((node) => `
                <div class="wf-target">
                  <span class="wf-node">${WF_CHANNEL_ICONS[node.platform] ?? ""}</span>
                  <span class="wf-target-label">${escapeHtml(node.label)}</span>
                </div>`).join("");
  return `
            <div class="home-step__visual wf-figure" aria-hidden="true">
              <svg class="wf-wires" viewBox="0 0 520 325" aria-hidden="true">${wfGradient("wfGradDep")}
                <path class="wf-wire-hint" d="M96 162 H230"/>${
    // 가지 4개. 끝 x = round(520 × 0.70 + 18) = 382
    wfWire("M290 152 C 352 152 356 54 382 54", "wfGradDep", 0)}${
    wfWire("M290 158 C 352 158 356 126 382 126", "wfGradDep", 0.5)}${
    wfWire("M290 166 C 352 166 356 198 382 198", "wfGradDep", 1)}${
    wfWire("M290 172 C 352 172 356 270 382 270", "wfGradDep", 1.5)}
              </svg>
              <div class="wf-source">
                <div class="wf-pill"><span class="wf-live"></span><span>검토 완료</span></div>
                <!-- ⚠️ 가운뎃점 사이 공백을 뺐다 — 조각은 「문구 · 카드뉴스 · 숏폼」인데 **105.1px** 이라
                     389 에서 쓸 수 있는 97px 을 넘었다. 공백 넷을 빼면 **93.1px** 로 들어간다(실측).
                     ⚠️ 셋을 줄이거나 뭉뚱그리지 않았다 — 무엇이 나오는지가 이 줄의 내용이다(82절). -->
                <span class="wf-caption">문구·카드뉴스·숏폼</span>
              </div>${wfChip()}
              <div class="wf-targets wf-targets--dep">${channels}
              </div>
            </div>`;
}

/**
 * 스텝 하나의 시각.
 *
 * ⚠️ 셋 다 `aria-hidden` 이다 — 본문이 이미 같은 것을 글로 말한다. 특히 01 의 폼은
 *    「진주 남강유등축제」 같은 **예시 값**이라 보조기기가 사용자 데이터처럼 읽으면 안 된다.
 * ⚠️ 그 예시는 지표가 아니라 **입력 화면의 그림**이다. 「더미를 제품에 넣지 않는다」는
 *    가짜 **채널 지표**를 실제처럼 보이는 것을 막는 규칙이고(69절 17), 여기엔 수치가 없다.
 */
function stepVisual(step: WorkflowStep): string {
  if (step.visual === "form") {
    return `
            <div class="home-step__visual home-step__form" aria-hidden="true">
              <p class="home-step__label">주제</p>
              <p class="home-step__input">진주 남강유등축제</p>
              <div class="home-step__form-row">
                <div>
                  <p class="home-step__label">채널</p>
                  <p class="home-step__chips">
                    <span class="home-step__chip home-step__chip--violet">인스타그램</span>
                    <span class="home-step__chip">유튜브</span>
                  </p>
                </div>
                <div>
                  <p class="home-step__label">말투</p>
                  <p class="home-step__chips">
                    <span class="home-step__chip home-step__chip--sky">친근하게</span>
                    <span class="home-step__chip">정보 중심</span>
                  </p>
                </div>
              </div>
            </div>`;
  }

  if (step.visual === "generate") return wfFigure("generate");
  if (step.visual === "review") return wfFigure("review");
  return wfFigure("deploy");
}

/**
 * 01~04 블록. 2열 그리드에서 텍스트가 좌·우로 번갈아 선다(시안).
 * ⚠️ DOM 순서는 언제나 「번호 → 제목 → 본문 → 시각」이다 — 좌우는 CSS 의 order 가 바꾼다.
 *    좁은 폭에서 1열로 접으면 그 DOM 순서가 그대로 읽는 순서가 된다(README:448).
 */
function steps(): string {
  return WORKFLOW_STEPS.map((step, index) => `
            <li class="home-step home-step--${step.tone} home-reveal home-reveal--${index}" data-side="${index % 2 === 0 ? "left" : "right"}">
              <div class="home-step__body">
                <p class="home-step__index">${escapeHtml(step.index)}</p>
                <h3 class="home-step__title">${escapeHtml(step.name)}</h3>
                <p class="home-step__description">${escapeHtml(step.description)}</p>
              </div>
              ${stepVisual(step)}
            </li>`).join("");
}

/** 형식 카드 아이콘. 도형은 흰색 자식 span으로 조합해 기존 feature-card 아이콘과 같은 방식을 쓴다. */
function formatIcon(icon: HomeFormat["icon"]): string {
  if (icon === "text") {
    return `
          <span class="home-format__icon home-format__icon--text" aria-hidden="true">
            <span class="home-format__glyph"></span>
            <span class="home-format__glyph"></span>
            <span class="home-format__glyph"></span>
          </span>`;
  }
  if (icon === "image") {
    return `
          <span class="home-format__icon home-format__icon--image" aria-hidden="true">
            <span class="home-format__glyph"></span>
          </span>`;
  }
  return `
          <span class="home-format__icon home-format__icon--play" aria-hidden="true">
            <span class="home-format__glyph"></span>
          </span>`;
}

/**
 * 기능 카드 한 장. 시안 순서는 「아이콘 타일 → 제목 → 본문 → 더 알아보기」다.
 *
 * ⚠️ 시안 링크는 `#more-copy`·`#more-image`·`#more-video` 인데 **셋 다 라우트가 아니다**
 *    (`isScreen()` 목록에 없다). 그대로 옮기면 「눌러도 아무 일이 없는 자리」가 셋 는다 — 51절.
 *    셋 다 `studio` 로 보낸다. 그 앵커가 뜻을 갖게 되면 되살릴 자리다(75절).
 * ⚠️ 셋의 보이는 글자가 같으므로 어느 카드의 것인지를 숨은 글로 덧붙인다 —
 *    보이는 글자는 그대로 두어 음성 조작이 「더 알아보기」로 눌리게 한다.
 */
function formatCard(format: HomeFormat, position: number): string {
  return `
          <div class="home-format home-format--${escapeHtml(format.tone)} home-reveal home-reveal--${position}">
            ${formatIcon(format.icon)}
            <p class="home-format__title">${format.title}</p>
            <p class="home-format__description">${escapeHtml(format.description)}</p>
            <button class="home-format__more" type="button" data-screen="studio">더 알아보기 →<span class="home-format__more-context"> — ${escapeHtml(format.title.replace("<br>", " "))}</span></button>
          </div>`;
}

/**
 * FAQ 아코디언 한 문항.
 *
 * ⚠️ `<details>` 가 아니라 **버튼 + `aria-expanded`** 다. 「하나만 열린다」는 어차피 JS 가 필요하고,
 *    저장소가 이미 두 곳에서 이 꼴을 쓴다(`.app-nav__panel` 74절 · `.deck-rail__group`).
 * ⚠️ 제목 구조를 지키려고 버튼을 `<h3>` 안에 둔다 — 목차에서 질문이 항목으로 잡힌다.
 * ⚠️ 캐럿은 `▾` 글자가 아니라 SVG 다. 글자는 글꼴에 따라 모양과 세로 위치가 달라진다.
 *    **`pointer-events: none` 을 CSS 에서 함께 준다 — 함정 (16).**
 */
function faqItem(faq: HomeFaq, index: number): string {
  const open = index === 0;
  return `
            <div class="home-faq__item" data-open="${open}">
              <h3 class="home-faq__head">
                <button class="home-faq__question" type="button" data-faq-toggle="${escapeHtml(faq.id)}"
                  aria-expanded="${open}" aria-controls="home-faq-${escapeHtml(faq.id)}">${escapeHtml(faq.question)}
                  <svg class="home-faq__caret" viewBox="0 0 12 8" aria-hidden="true" focusable="false">
                    <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </button>
              </h3>
              <p class="home-faq__answer" id="home-faq-${escapeHtml(faq.id)}"${open ? "" : " hidden"}>${escapeHtml(faq.answer)}</p>
            </div>`;
}

/**
 * 단일 아코디언 배선. 열린 것을 다시 누르면 **모두 닫힌다**(시안 `openFaq: -1`).
 * ⚠️ 다시 그리지 않고 **속성 셋만 바꾼다**(`data-open` · `aria-expanded` · `hidden`) — 저장소 관례다.
 */
function startFaq(root: HTMLElement): void {
  const items = Array.from(root.querySelectorAll<HTMLElement>(".home-faq__item"));
  if (items.length === 0) return;
  let openFaq: string | undefined = FAQS[0]?.id;

  const apply = (): void => {
    for (const item of items) {
      const button = item.querySelector<HTMLButtonElement>("[data-faq-toggle]");
      const answer = item.querySelector<HTMLElement>(".home-faq__answer");
      if (!button || !answer) continue;
      const open = button.dataset.faqToggle === openFaq;
      item.dataset.open = String(open);
      button.setAttribute("aria-expanded", String(open));
      answer.hidden = !open;
    }
  };

  root.addEventListener("click", (event) => {
    // ⚠️ Element 로 받는다. HTMLElement 로 좁히면 캐럿 SVG 를 누른 것이 버려진다 — 함정 (16).
    //    CSS 의 pointer-events: none 과 짝으로 두어 어느 쪽이 빠져도 안 죽게 한다.
    const target = event.target instanceof Element ? event.target : undefined;
    const button = target?.closest<HTMLElement>("[data-faq-toggle]");
    const id = button?.dataset.faqToggle;
    if (!id) return;
    openFaq = openFaq === id ? undefined : id;
    apply();
  });
}

/**
 * 글 하나의 형식. 저장된 미디어로 가른다 — 서버가 형식 필드를 주지 않는다.
 *
 * ⚠️⚠️ **숏폼이 먼저다.** 실측한 숏폼 12건은 **전부 카드뉴스 컷도 함께** 가지고 있어,
 *    순서를 바꾸면 12건이 통째로 카드뉴스 탭으로 샌다.
 */
function galleryFormatOf(post: Post): HomeGalleryFormat {
  if (post.media?.shortFormVideoUrl) return "short-form";
  if (post.media?.cardNewsImageUrl || post.media?.cardNewsImageUrls?.length) return "card-news";
  return "text";
}

// 기능 간 import 금지 규칙에 따라 safeMediaUrl 을 여기에 다시 선언한다(photo-slides.ts:54 와 같은 이유).
function safeMediaUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.origin === window.location.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 카드에 얹을 그림.
 *
 * ⚠️⚠️ **문구는 언제나 없다.** 실데이터 문구 7건은 **자기 그림이 0건**이라, 넣으려면 반드시
 *    남의 것(관광공사 사진)을 빌려야 한다. 빌려 얹으면 「그 글의 사진」으로 읽히고 **그것이 거짓말**이다
 *    (69절 9 · 79절 2). 시안은 「문구도 관광공사 원본 사진을 가진다」지만 **실데이터가 그렇지 않다.**
 * ⚠️ **숏폼은 반대다.** `cardNewsImageUrls[0]` 은 **그 글 자신이 만들어 함께 저장한 첫 컷**이다 —
 *    빌린 것이 아니라 그 글의 것이라 거짓말이 아니다. 실측: 숏폼 12건 **전부** 컷을 가진다.
 *    가르는 선은 「그림이 있느냐」가 아니라 **「그 그림이 그 글의 것이냐」**다.
 */
function galleryThumbnail(post: Post, format: HomeGalleryFormat): string | undefined {
  if (format === "text") return undefined;
  const cuts = post.media?.cardNewsImageUrls ?? [];
  const first = format === "short-form" ? cuts[0] ?? post.media?.cardNewsImageUrl : post.media?.cardNewsImageUrl ?? cuts[0];
  return safeMediaUrl(first);
}

/**
 * 캡션 왼쪽. 시안은 「작성자 이름」이고 **지역명이 아니다**(README:227).
 *
 * ⚠️ 그런데 실데이터는 `creatorName` 이 39건 중 **25건 `null`** 이다. 그래서 세 단계로 물러난다 —
 *    작성자 → 지역 → **비운다.** 「PromHub」 같은 기본값을 지어 넣지 않는다. **비움이 정직하다**(79절).
 * ⚠️ 문구 7건 중 6건은 지역도 없어 **비는 자리가 실제로 생긴다.**
 * ⚠️ `post-feed.ts` 의 `creatorLabel` 과 값이 다르다 — 그쪽은 「제작자: 」를 앞에 붙인다.
 *    시안이 여기서는 이름만 쓰라고 해서 묶지 않았다.
 */
function galleryByline(post: Post): string | undefined {
  if (post.creatorName) return post.creatorName;
  return post.province && post.district ? `${post.province} ${post.district}` : undefined;
}

/**
 * 받은 글을 형식별로 나눈다.
 *
 * ⚠️⚠️ **「최신 N건」은 「서버가 `createdAt` 내림차순으로 준다」에 기댄다.**
 *    `post-feed.ts` 의 쪽 계산(`pageOf`)이 **같은 가정** 위에 있다 —
 *    **하나가 깨지면 둘 다 조용히 어긋난다**(79절 · 40절 「같아야 하는 두 벌」).
 *    받은 순서를 그대로 쓰고 여기서 다시 정렬하지 않는 것이 그 가정을 한 곳에만 두는 길이다.
 */
function pickCards(posts: Post[]): Record<HomeGalleryFormat, HomeGalleryCard[]> {
  const picked: Record<HomeGalleryFormat, HomeGalleryCard[]> = { "text": [], "card-news": [], "short-form": [] };
  for (const post of posts) {
    const format = galleryFormatOf(post);
    if (picked[format].length >= GALLERY_MAX) continue;
    picked[format].push({
      id: post.id,
      title: post.title,
      thumbnailUrl: galleryThumbnail(post, format),
      // 줄바꿈을 한 칸으로 눕힌다 — 그림 없는 카드가 발췌를 몇 줄로만 보여 준다.
      excerpt: post.content.replace(/\s+/g, " ").trim(),
      byline: galleryByline(post),
      createdAt: post.createdAt,
    });
  }
  return picked;
}

/**
 * 카드 한 장.
 *
 * ⚠️ 그림이 있으면 「사진 + 어둠막 + 흰 제목 2행」, 없으면 「옅은 면 + 검은 제목 + 발췌」다.
 *    **없는 그림을 채우지 않고 짜임을 바꾼다** — 위 `galleryThumbnail` 의 이유와 짝이다.
 * ⚠️ **숏폼에 재생 시간을 표시하지 않는다**(README:224) — `00:15` 배지도 진행바도 넣지 않는다.
 * ⚠️ `data-created` 를 함께 싣는다 — 피드가 이 값으로 **몇 쪽인지**를 센다(`post-feed.ts` `pageOf`).
 */
function galleryCard(card: HomeGalleryCard, tab: (typeof GALLERY_TABS)[number]): string {
  const shot = card.thumbnailUrl
    ? `
                <img class="home-gallery__image" src="${escapeHtml(card.thumbnailUrl)}" alt="" loading="lazy" decoding="async" />
                <span class="home-gallery__scrim" aria-hidden="true"></span>
                <span class="home-gallery__card-title">${escapeHtml(card.title)}</span>`
    : `
                <span class="home-gallery__card-title home-gallery__card-title--plain">${escapeHtml(card.title)}</span>
                <span class="home-gallery__excerpt">${escapeHtml(card.excerpt)}</span>`;
  return `
            <li class="home-gallery__item">
              <button class="home-gallery__card" type="button"
                data-gallery-card="${escapeHtml(card.id)}" data-created="${escapeHtml(card.createdAt)}">
                <span class="home-gallery__shot${card.thumbnailUrl ? "" : " home-gallery__shot--plain"}" style="aspect-ratio: ${tab.ratio};">${shot}
                </span>
                <span class="home-gallery__caption">
                  <span class="home-gallery__by">${card.byline ? escapeHtml(card.byline) : ""}</span>
                  <span class="home-gallery__res">${escapeHtml(tab.resolution)}</span>
                </span>
              </button>
            </li>`;
}

/**
 * 둘러보기 캐러셀.
 *
 * ⚠️ **자동으로 넘어가지 않는다** — 시안에 자동 넘김이 없다. 예전 스토리 뷰어는 3초마다 돌았다.
 * ⚠️ 좁은 폭(≤699)에서는 **네이티브 가로 스크롤**이 위치를 맡는다. 그때 `transform` 을 함께 걸면
 *    두 벌이 서로 밀어 어긋난다 — 한쪽만 켠다.
 */
function startGallery(root: HTMLElement): void {
  const section = root.querySelector<HTMLElement>("[data-gallery]");
  const viewport = root.querySelector<HTMLElement>("[data-gallery-viewport]");
  const track = root.querySelector<HTMLElement>("[data-gallery-track]");
  const dotsBox = root.querySelector<HTMLElement>("[data-gallery-dots]");
  const status = root.querySelector<HTMLElement>("[data-gallery-status]");
  const tabButtons = Array.from(root.querySelectorAll<HTMLElement>("[data-gallery-tab]"));
  const arrows = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-gallery-step]"));
  if (!section || !viewport || !track || !dotsBox || !status) return;

  // 좁은 폭 판정은 CSS 와 **같은 문자열**을 쓴다 — 두 벌이 되면 경계에서 갈라진다(함정 23·40).
  const swipeWidth = window.matchMedia("(max-width: 699px)");
  let cards: Record<HomeGalleryFormat, HomeGalleryCard[]> = { "text": [], "card-news": [], "short-form": [] };
  let format: HomeGalleryFormat = GALLERY_DEFAULT;
  let index = 0;
  /** 네이티브 스크롤이 우리 스크롤을 다시 부르는 되먹임을 막는다. */
  let scrolling = false;

  const tabOf = (id: HomeGalleryFormat): (typeof GALLERY_TABS)[number] =>
    GALLERY_TABS.find((item) => item.id === id) ?? GALLERY_TABS[1];

  /**
   * 한 칸(카드 폭 + 간격)을 **DOM 에서 잰다.**
   *
   * ⚠️⚠️ 상수로 두면 안 된다 — 시안이 좁은 폭에서 간격을 `22 → 14` 로 줄이라고 한다.
   *    280 을 그대로 쓰면 좁은 폭에서 한 칸마다 **8px 씩 어긋나 쌓인다.**
   *    CSS 가 값을 가지고 JS 가 그것을 읽으면 두 벌이 안 생긴다(40절).
   */
  const stepPx = (): number => {
    const first = track.children[0] as HTMLElement | undefined;
    const second = track.children[1] as HTMLElement | undefined;
    const measured = first && second ? second.offsetLeft - first.offsetLeft : 0;
    return measured > 0 ? measured : GALLERY_STEP;
  };

  /**
   * 한 번에 보이는 장수.
   * ⚠️ **시안은 `visible = 4` 로 못 박았다** — 1240 한 폭만 보고 쓴 값이다(주석에 그렇게 적혀 있다).
   *    그대로 옮기면 1024 아래에서 **마지막 카드에 영영 못 닿는다**(트랙이 덜 밀린다).
   *    그래서 「보이는 장수」라는 **뜻은 그대로** 두고 실제 폭에서 센다.
   *    마지막 카드 뒤에는 간격이 안 붙으므로 그만큼 되돌려 센다.
   */
  const visibleCount = (): number => {
    const step = stepPx();
    const card = (track.children[0] as HTMLElement | undefined)?.offsetWidth ?? 258;
    return Math.max(1, Math.floor((viewport.clientWidth + (step - card)) / step));
  };

  /** 시안 그대로: 마지막 칸은 「마지막 카드가 보이는 자리」다 — 끝에 빈 자리가 남지 않는다. */
  const maxIndex = (): number => Math.max(0, cards[format].length - visibleCount());

  const paint = (): void => {
    const list = cards[format];
    const tab = tabOf(format);

    for (const button of tabButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.galleryTab === format));
    }
    section.style.setProperty("--gallery-rail", `${tab.rail}px`);
    track.innerHTML = list.map((card) => galleryCard(card, tab)).join("");
    // ⚠️ 자리를 재기 전에 먼저 켠다 — 숨은 채로는 clientWidth 가 0 이라 칸 수가 어긋난다.
    viewport.hidden = list.length === 0;
    status.hidden = list.length > 0;

    const last = maxIndex();
    index = Math.min(Math.max(0, index), last);

    // ⚠️ 도트 수는 **카드 수가 아니라 설 수 있는 자리 수**다(시안 `maxIdx + 1`).
    dotsBox.innerHTML = list.length === 0 ? "" : Array.from({ length: last + 1 }, (_, dot) => `
              <button class="home-gallery__dot" type="button" data-gallery-go="${dot}"
                aria-label="${dot + 1}번째 자리" aria-current="${dot === index}"></button>`).join("");
    dotsBox.hidden = list.length === 0;

    if (swipeWidth.matches) {
      // 네이티브 스크롤이 위치를 맡는다 — transform 을 걸면 두 벌이 싸운다.
      track.style.transform = "";
      scrolling = true;
      viewport.scrollLeft = index * stepPx();
      // 스크롤 이벤트가 한 박자 뒤에 오므로 그 뒤에 푼다.
      window.setTimeout(() => { scrolling = false; }, 0);
    } else {
      viewport.scrollLeft = 0;
      track.style.transform = `translateX(${-index * stepPx()}px)`;
    }

    for (const arrow of arrows) {
      const step = Number(arrow.dataset.galleryStep);
      arrow.disabled = list.length === 0 || (step < 0 ? index === 0 : index >= last);
    }
  };

  const go = (next: number): void => { index = next; paint(); };

  root.addEventListener("click", (event) => {
    // ⚠️ Element 로 받는다 — 버튼 안의 도형을 누른 것이 버려지지 않게(함정 16).
    const target = event.target instanceof Element ? event.target : undefined;

    const tab = target?.closest<HTMLElement>("[data-gallery-tab]")?.dataset.galleryTab;
    if (tab) {
      // 탭을 바꾸면 인덱스를 0으로 되돌린다(README:222).
      format = tab as HomeGalleryFormat;
      index = 0;
      paint();
      return;
    }

    const step = target?.closest<HTMLElement>("[data-gallery-step]")?.dataset.galleryStep;
    if (step) { go(index + Number(step)); return; }

    const dot = target?.closest<HTMLElement>("[data-gallery-go]")?.dataset.galleryGo;
    if (dot) { go(Number(dot)); return; }

    const cardButton = target?.closest<HTMLElement>("[data-gallery-card]");
    const id = cardButton?.dataset.galleryCard;
    if (!id) return;
    /**
     * ⚠️ **모달을 열지 않는다** — 시안이 「상세 모달이 아니라 피드 라우트로 이동한다」고
     *    이름 붙여 배제했다(README:226). 피드로 보내고, 피드가 그 글을 찾아 강조한다.
     * ⚠️ 라우팅은 안 건드린다 — `promhub:navigate` 는 `screen` 만 읽으므로 글은 **별도 이벤트**로 싣는다.
     */
    window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "feed" } }));
    window.dispatchEvent(new CustomEvent("promhub:open-post", {
      detail: { id, createdAt: cardButton?.dataset.created },
    }));
  });

  // 좁은 폭에서 손가락으로 민 것을 도트에 반영한다. post-feed 의 컷 캐러셀과 같은 방식이다.
  viewport.addEventListener("scroll", () => {
    if (scrolling || !swipeWidth.matches) return;
    const next = Math.round(viewport.scrollLeft / stepPx());
    if (next === index) return;
    index = Math.min(Math.max(0, next), maxIndex());
    for (const dot of Array.from(dotsBox.querySelectorAll<HTMLElement>("[data-gallery-go]"))) {
      dot.setAttribute("aria-current", String(Number(dot.dataset.galleryGo) === index));
    }
  }, { passive: true });

  /**
   * 폭이 바뀌면 보이는 장수가 달라져 **설 수 있는 자리 수(도트)도 달라진다.**
   *
   * ⚠️⚠️ `resize` 만으로는 모자랐다 — 실측으로 잡았다. 홈은 **부팅 때 숨은 채로 마운트**되고
   *    사진 목록도 그때 온다. 그 순간 `clientWidth` 가 **0** 이라 「보이는 장수」가 1로 세어져
   *    **도트가 5개가 아니라 8개**로 그려졌다(1440 · 카드뉴스 8장). 화면에 올라와도
   *    `resize` 는 안 나므로 영영 안 고쳐진다.
   * ⚠️ 그래서 **폭을 얻는 순간**을 직접 본다. 높이는 무시한다 — 탭 전환이 높이를 바꾸므로
   *    높이까지 보면 제가 부른 것에 제가 다시 반응한다.
   */
  let lastWidth = viewport.clientWidth;
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      const width = viewport.clientWidth;
      if (width === lastWidth) return;
      lastWidth = width;
      paint();
    }).observe(viewport);
  }
  window.addEventListener("resize", paint);
  swipeWidth.addEventListener("change", paint);

  /**
   * ⚠️ 요청은 **한 번**이다. 형식 판정을 받아서 여기서 하므로 탭을 바꿔도 더 받지 않는다.
   * ⚠️ 실패하면 **지어내지 않는다** — 빈 채로 두고 그대로 말한다.
   */
  paint();
  void fetchPosts(1, undefined, { limit: GALLERY_FETCH_LIMIT })
    .then((page) => {
      cards = pickCards(page.posts);
      status.textContent = "아직 저장된 홍보물이 없습니다.";
      paint();
    })
    .catch(() => {
      status.textContent = "홍보물을 불러오지 못했습니다.";
      paint();
    });
}

/* ---------- 성과 대시보드 (시안 F · 80절) ---------- */

/** 기간 문자열 「2026.08.11 – 09.09」. 시안이 끝 날짜에서 연도를 뺀다. */
function periodRange(data: LeaderboardData): string {
  const end = new Date(data.generatedAt);
  if (Number.isNaN(end.valueOf())) return "";
  const start = new Date(end);
  start.setDate(start.getDate() - (data.periodDays - 1));
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${start.getFullYear()}.${pad(start.getMonth() + 1)}.${pad(start.getDate())} – ${pad(end.getMonth() + 1)}.${pad(end.getDate())}`;
}

/**
 * 요약 카드 밑에 붙는 줄.
 *
 * ⚠️⚠️ **여기가 이번 절의 새 자리다 — 「연결은 됐는데 값이 0」.**
 *    「아직 데이터가 없습니다」는 **틀린 말**이다. 데이터는 왔고(기간 치 점이 다 있다) **재 보니 0** 이다.
 *    그래서 0 을 숨기지 않고 **몇 채널을 셌는지**를 말한다 — 그것이 없으면 아래 표의 채널 넷을 보고
 *    「넷 다 재서 0」으로 읽힌다. **잴 것이 없는 것과 재 보니 그대로인 것은 다른 사실이다**(`deck.ts:291-292`).
 * ⚠️ 연결이 **아예 없을 때**의 문구는 deck 의 것을 **그대로** 쓴다 — 두 화면이 다른 말을 하면 안 된다.
 */
function performanceNote(data: LeaderboardData): string {
  const connected = data.accounts.filter((account) => account.connected);
  if (connected.length === 0) return "계정을 연결하면 채워집니다";
  const names = connected.map((account) => CHANNEL_LABELS[account.platform] ?? account.platform).join(" · ");
  return `${names} ${connected.length}채널 기준 · ${formatDate(data.generatedAt)}까지`;
}

function performanceCards(data: LeaderboardData): string {
  const note = performanceNote(data);
  return METRICS.map((metric) => `
              <article class="home-perf__card" data-tone="${PERF_TONES[metric.id]}">
                <span class="home-perf__card-label">총 ${escapeHtml(metric.label)}</span>
                <strong class="home-perf__card-value">${escapeHtml(numberFormatter.format(sumTrend(data.trends, metric.id)))}</strong>
                <span class="home-perf__card-note">${escapeHtml(note)}</span>
              </article>`).join("");
}

/**
 * 홍보물별 조회 수 / 좋아요.
 *
 * ⚠️⚠️ **`estimated` 는 한 건도 안 그린다.** 그것은 **글 id 를 해시해 지어낸 값**이고
 *    (`leaderboard/types.ts` 가 그렇게 적어 두었다), 성과 화면은 글마다 「실측/예시」 딱지를 붙여 가린다.
 *    **막대에는 딱지를 붙일 자리가 없다** — 그리는 순간 「예시」라는 사실이 **그림에서 사라진다.**
 * ⚠️ 그래서 `measured` 만 쓰고, 그것이 `MEASURED_CHART_MIN` 미만이면 **글로 말한다.**
 */
function performanceChart(data: LeaderboardData): string {
  const title = '<p class="home-perf__box-title">홍보물별 조회 수 / 좋아요 비교</p>';
  const measured = data.posts.filter((post) => post.metricsSource === "measured");
  const pending = data.posts.length - measured.length;

  if (measured.length < MEASURED_CHART_MIN) {
    const line = data.posts.length === 0
      ? "아직 배포한 홍보물이 없습니다."
      : measured.length === 0
        ? `아직 동기화된 홍보물이 없습니다 · ${numberFormatter.format(pending)}건이 동기화 전입니다.`
        : `실측 ${numberFormatter.format(measured.length)}건 · 나머지 ${numberFormatter.format(pending)}건은 동기화 전입니다.`;
    return `${title}
                <p class="home-perf__empty">${escapeHtml(line)}</p>
                <p class="home-perf__empty-sub">동기화된 홍보물이 ${MEASURED_CHART_MIN}건이 되면 막대로 견줍니다.</p>`;
  }

  const shown = measured.slice(0, PERF_CHART_POSTS);
  const peak = Math.max(1, ...shown.flatMap((post) => [post.views, post.likes]));
  const bars = shown.flatMap((post) => ([
    { kind: "views", label: "조회 수", value: post.views, title: post.title },
    { kind: "likes", label: "좋아요", value: post.likes, title: post.title },
  ])).map((bar) => `
                  <span class="home-perf__bar" data-kind="${bar.kind}" style="height: ${Math.max(2, Math.round((bar.value / peak) * 100))}%"
                    title="${escapeHtml(bar.title)} · ${bar.label} ${escapeHtml(numberFormatter.format(bar.value))}"></span>`).join("");
  return `${title}
                <div class="home-perf__bars" role="img" aria-label="실측 ${shown.length}건의 조회 수와 좋아요 비교">${bars}
                </div>
                <p class="home-perf__legend">
                  <span class="home-perf__legend-item" data-kind="views">조회 수</span>
                  <span class="home-perf__legend-item" data-kind="likes">좋아요</span>
                </p>`;
}

/**
 * 채널별 비율 도넛 하나.
 *
 * ⚠️ 총합이 0 이면 **비율이 없다.** `conic-gradient` 로 0/0 을 그리면 **뜻 없는 원**이 되므로
 *    회색 원과 「나눌 값이 없습니다」로 둔다 — **0 을 비율처럼 보이게 하지 않는다.**
 */
function performanceDonut(trends: SocialTrend[], metric: LeaderboardMetric, label: string): string {
  const slices = trends
    .map((trend) => ({ platform: trend.platform, value: sumPlatform(trend, metric) }))
    .filter((slice) => slice.value > 0);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total === 0) {
    return `
                  <div class="home-perf__donut">
                    <span class="home-perf__ring" data-empty="true" aria-hidden="true"></span>
                    <span class="home-perf__donut-label">${escapeHtml(label)}</span>
                    <span class="home-perf__donut-note">나눌 값이 없습니다</span>
                  </div>`;
  }
  let running = 0;
  const stops = slices.map((slice) => {
    const from = (running / total) * 100;
    running += slice.value;
    const to = (running / total) * 100;
    return `${CHANNEL_TONES[slice.platform]} ${from.toFixed(2)}% ${to.toFixed(2)}%`;
  }).join(", ");
  return `
                  <div class="home-perf__donut">
                    <span class="home-perf__ring" style="background: conic-gradient(${stops})" aria-hidden="true"></span>
                    <span class="home-perf__donut-label">${escapeHtml(label)}</span>
                  </div>`;
}

/**
 * 채널별 상세.
 *
 * ⚠️⚠️ **연결 안 된 채널에 `0` 을 쓰지 않는다.** `0` 은 「재 봤더니 0」이라는 뜻인데
 *    이 채널들은 **잰 적이 없다.** 그래서 값 대신 「연결 안 됨」을 놓는다.
 * ⚠️ 합계는 **연결된 채널만** 더한다(`sumTrend` 가 그렇게 센다) — 그래야 위 요약 카드와 한 자리도 안 어긋난다.
 */
function performanceTable(data: LeaderboardData): string {
  const byPlatform = new Map(data.trends.map((trend) => [trend.platform, trend]));
  const rows = data.accounts.map((account) => {
    const trend = account.connected ? byPlatform.get(account.platform) : undefined;
    const name = `<th scope="row">${escapeHtml(CHANNEL_LABELS[account.platform] ?? account.platform)}</th>`;
    if (!trend) {
      return `
                    <tr data-state="off">${name}
                      <td class="home-perf__off" colspan="3">연결 안 됨</td>
                    </tr>`;
    }
    const cells = METRICS.map((metric) => `<td>${escapeHtml(numberFormatter.format(sumPlatform(trend, metric.id)))}</td>`).join("");
    return `
                    <tr>${name}${cells}</tr>`;
  }).join("");
  const totals = METRICS.map((metric) => `<td>${escapeHtml(numberFormatter.format(sumTrend(data.trends, metric.id)))}</td>`).join("");
  return `
              <section class="home-perf__detail">
                <p class="home-perf__box-title">채널별 상세</p>
                <div class="home-perf__table-wrap" data-perf-table>
                  <table class="home-perf__table">
                    <thead>
                      <tr><th scope="col">채널</th>${METRICS.map((metric) => `<th scope="col">${escapeHtml(metric.label)}</th>`).join("")}</tr>
                    </thead>
                    <tbody>${rows}
                      <tr data-state="total"><th scope="row">합계</th>${totals}</tr>
                    </tbody>
                  </table>
                </div>
                <!-- ⚠️ 넘칠 때만 켠다 — 아래 startPerformance 의 관찰자가 hidden 을 푼다. -->
                <p class="home-perf__scroll-hint" data-perf-hint hidden>← 좌우로 스크롤</p>
              </section>`;
}

function performanceBody(data: LeaderboardData): string {
  return `
            <div class="home-perf__summary">${performanceCards(data)}
            </div>
            <div class="home-perf__grid">
              <section class="home-perf__box">${performanceChart(data)}
              </section>
              <section class="home-perf__box">
                <div class="home-perf__donuts">${METRICS.map((metric) => performanceDonut(data.trends, metric.id, `채널별 ${metric.label}`)).join("")}
                </div>
                <p class="home-perf__channels">${data.accounts.map((account) => `
                  <span class="home-perf__chip" data-state="${account.connected ? "on" : "off"}"
                    style="--chip: ${CHANNEL_TONES[account.platform]}">${escapeHtml(CHANNEL_LABELS[account.platform] ?? account.platform)}</span>`).join("")}
                </p>
              </section>
            </div>${performanceTable(data)}`;
}

/**
 * 성과 패널 배선.
 *
 * ⚠️ 기간을 바꿀 때마다 **그 기간을 새로 받는다**(`?days=`). 앞 요청은 끊는다 —
 *    78절 「끊기와 재시도는 짝이다」 그대로라, 홈을 떠나면 끊고 **돌아왔는데 비어 있으면 다시 받는다.**
 * ⚠️ 계정이 들어온 뒤에 시작한다 — 이 파일은 auth-state 를 직접 import 하지 않고 이벤트로만 받는다.
 */
function startPerformance(root: HTMLElement): void {
  const body = root.querySelector<HTMLElement>("[data-perf-body]");
  const range = root.querySelector<HTMLElement>("[data-perf-range]");
  const periods = Array.from(root.querySelectorAll<HTMLElement>("[data-perf-period]"));
  if (!body || !range) return;

  // 시안 기본은 30일이다(README:221) — PERIOD_OPTIONS 의 마지막.
  let days: number = PERIOD_OPTIONS[PERIOD_OPTIONS.length - 1];
  let pending: AbortController | undefined;
  let loaded = false;
  const onHome = (): boolean => document.documentElement.dataset.screen === "home";

  const paintPeriods = (): void => {
    for (const button of periods) button.setAttribute("aria-pressed", String(Number(button.dataset.perfPeriod) === days));
  };

  /**
   * 표가 **실제로 넘칠 때만** 「← 좌우로 스크롤」을 켠다.
   *
   * ⚠️ 시안은 모바일에서 늘 두라고 하는데, 실측하면 표 자리가 420 을 넘는 폭
   *    (창 약 508 위)에서는 **다 들어온다.** 거기서 켜면 「안 넘치는데 넘친다」는
   *    거짓말이 된다 — 80절 「데이터가 없으면 없다고 보인다」와 같은 결이다.
   */
  const syncScrollHint = (): void => {
    const wrap = body.querySelector<HTMLElement>("[data-perf-table]");
    const hint = body.querySelector<HTMLElement>("[data-perf-hint]");
    if (!wrap || !hint) return;
    hint.hidden = wrap.scrollWidth <= wrap.clientWidth + 1;
  };

  /**
   * ⚠️⚠️ **폭만 본다** — 높이는 내용이 바뀌면 같이 바뀌므로, 높이까지 보면
   *    제가 부른 것에 제가 다시 반응한다(⑦ 이 둘러보기에서 세운 규칙 · 함정 43).
   * ⚠️ 관찰 대상은 **패널 본문**이다 — 표는 기간을 바꿀 때마다 새로 그려져 사라진다.
   *    본문은 안 사라지므로 다시 붙일 일이 없다.
   * ⚠️ 부팅 때 홈이 숨어 있으면 폭이 0 이라 힌트가 꺼진 채로 그려지는데,
   *    화면에 올라오는 순간 폭이 바뀌어 여기가 다시 켠다 — 함정 (43) 이 막는 그 자리다.
   */
  let lastBodyWidth = body.clientWidth;
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (body.clientWidth === lastBodyWidth) return;
      lastBodyWidth = body.clientWidth;
      syncScrollHint();
    }).observe(body);
  }

  const load = (): void => {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    loaded = false;
    body.innerHTML = '<p class="home-perf__status" role="status">성과를 불러오는 중…</p>';
    void fetchLeaderboard(days, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        range.textContent = periodRange(data);
        body.innerHTML = performanceBody(data);
        syncScrollHint();
        loaded = true;
        /**
         * ⚠️⚠️ **이미 받은 계정 목록을 알린다**(112절). 상단바의 SNS 채널 수가 이것을 쓴다.
         *
         * 계정만 주는 서버 자리가 없어 그 값은 이 묶음 안에 들어 있다. 상단바가 따로 부르면
         * **같은 것을 두 번 받는다** — 40절 자리다. 여기 한 줄이면 호출이 안 는다.
         * ⚠️ `accounts` 는 **기간과 무관하다** — 서버가 `PLATFORMS`·연결 상태만 보고 만든다
         *    (`leaderboard-routes.ts:382`, 그 블록에 `days` 흔적이 0). 홈은 30일, 성과는 14일을
         *    부르는데 두 응답의 `accounts` 가 같은 까닭이다.
         * ⚠️ 듣는 넷 중 아무도 이 이벤트를 되쏘지 않는다(전수 확인) — 메아리가 안 생긴다.
         */
        window.dispatchEvent(new CustomEvent("promhub:social-accounts-loaded", {
          detail: { accounts: data.accounts, source: "home" },
        }));
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        range.textContent = "";
        // ⚠️ 못 받았으면 **아무 수도 짓지 않는다.** 빈 채로 두고 그대로 말한다.
        body.innerHTML = '<p class="home-perf__status" role="status">성과를 불러오지 못했습니다.</p>';
      });
  };

  root.addEventListener("click", (event) => {
    // ⚠️ Element 로 받는다 — 버튼 안의 도형을 누른 것이 버려지지 않게(함정 16).
    const target = event.target instanceof Element ? event.target : undefined;
    const chosen = target?.closest<HTMLElement>("[data-perf-period]")?.dataset.perfPeriod;
    if (!chosen || Number(chosen) === days) return;
    days = Number(chosen);
    paintPeriods();
    load();
  });

  let started = false;
  window.addEventListener("promhub:auth-changed", (event) => {
    const { user } = (event as CustomEvent<HomeAuthDetail>).detail ?? {};
    if (user?.role !== "creator") {
      // 홈은 마운트된 채 숨었다 다시 보인다. 로그아웃 때 요청·완료 표시·본문을 함께
      // 비워야 다음 로그인 전까지 앞 계정의 성과가 DOM에 남지 않는다.
      pending?.abort();
      pending = undefined;
      started = false;
      loaded = false;
      range.textContent = "";
      body.innerHTML = '<p class="home-perf__status" role="status">로그인하면 최신 성과를 불러옵니다.</p>';
      syncScrollHint();
      return;
    }
    if (started) return;
    started = true;
    paintPeriods();
    load();
  });

  window.addEventListener("promhub:navigate", () => {
    queueMicrotask(() => {
      if (!onHome()) { pending?.abort(); pending = undefined; return; }
      // 떠나면서 끊긴 채로 돌아오면 비어 있다 — 다시 받는다.
      // 로그인 신호가 먼저 요청을 시작하고 곧바로 홈 이동 신호가 오는 경로에서는
      // pending이 있다. 그 요청을 끊고 똑같이 한 번 더 받지 않는다.
      if (started && !loaded && !pending) load();
    });
  });
}

/**
 * 스크롤 등장. 형식 카드가 뷰포트에 들어올 때 재생한다.
 * IntersectionObserver가 없거나 관찰이 끝내 발동하지 않아도 폴백 타이머가 전부 켜 준다.
 *
 * ⚠️ 히어로는 여기서 빠졌다(73절). 새 히어로는 랜딩과 같은 방식으로 CSS animation 이
 *    직접 건다(home-hero-enter · home-rise) — `.home-hero .home-reveal` 이 0개가 됐다.
 * ⚠️ 01~04 블록이 들어오면서 대상이 늘었다(75절). 선택자를 안 늘리면 스텝은 숨은 채로 남는다 —
 *    `.home-reveal` 의 기본 상태가 「안 보임」이라 관찰 대상에서 빠지는 것이 곧 사라지는 것이다.
 */
function revealOnScroll(root: HTMLElement): void {
  const cards = Array.from(root.querySelectorAll<HTMLElement>(".home-steps .home-reveal, .home-formats__grid .home-reveal"));
  const show = (element: HTMLElement): void => { element.dataset.revealed = "true"; };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    cards.forEach(show);
    return;
  }

  if (!("IntersectionObserver" in window)) {
    cards.forEach(show);
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
      observer.unobserve(entry.target);
      show(entry.target as HTMLElement);
    });
  }, { rootMargin: "0px 0px -6% 0px" });

  cards.forEach((card) => observer.observe(card));
  window.setTimeout(() => {
    cards.forEach(show);
    observer.disconnect();
  }, 1_800);
}

/**
 * 계정 상태를 화면에 반영한다. 홈 전체를 다시 그리지 않고 필요한 곳만 고쳐 쓴다 —
 * 다시 그리면 등장 애니메이션이 처음부터 재생되고 스크롤 위치도 흔들린다.
 *
 * ⚠️ CTA 문구 바꾸기가 없어졌다(73절). 시안이 히어로 단추를 「홍보물 만들기」·「워크스페이스 열기」
 *    **고정 문구 둘**로 정했고, 랜딩이 생겨 로그인 안 한 사람은 홈에 착지하지 않는다.
 *    ⚠️ 주소로 홈에 닿는 길은 남아 있지만 두 단추 다 게이트에 걸려 로그인으로 간다.
 */
function syncAuthUi(root: HTMLElement, role?: string): void {
  const performance = root.querySelector<HTMLElement>("[data-performance-section]");
  if (performance) performance.hidden = role !== "creator";
}

/**
 * 히어로에 걸 관광공사 검색어. 소속 지자체를 사진첩과 **같은 매핑**으로 옮긴다.
 *
 * ⚠️ user.province 를 그대로 넘기면 한 장도 안 나온다 — 가입 목록에는 실제와 다른 이름이 있다.
 *    실측: 「전남광주통합특별시 화순군」 0장 · 「전라남도 화순군」 166장(73절).
 * ⚠️ 매핑이 없는 시/도면 undefined 를 준다 — 그러면 슬라이드가 전국에서 뽑는다.
 */
function heroRegion(user?: HomeAuthDetail["user"]): string | undefined {
  const filter = homeRegionFilter(user?.province, user?.district);
  return filter ? regionSearchTerm(filter.region, filter.district) : undefined;
}

export function mountHome(root: HTMLElement): void {
  root.innerHTML = `
    <div class="home">
      <!-- 히어로 — 랜딩과 같은 4겹 레이어를 쓰되 높이가 680px 이고 어둠막이 한 단 옅다(시안 C).
           ⚠️ 로고 락업을 넣지 않는다 — 상단 바에 이미 로고가 있어 중복이 된다. -->
      <section class="home-hero" aria-labelledby="home-title">
        <div class="home-hero__photos" aria-hidden="true"></div>
        <div class="home-hero__scrim" aria-hidden="true"></div>
        <div class="home-hero__vignette" aria-hidden="true"></div>
        <div class="home-hero__tint" aria-hidden="true"></div>
        <div class="home-hero__inner home__band">
          <!--
            ⚠️⚠️ 랜딩에서 가져다 쓴다(114절). 예전에는 제목과 본문을 여기 박아 두어
               랜딩·로그인과 두 벌이었다 — landing.ts 주석이 40절을 근거로 그것을
               경고해 뒀는데도 홈이 그 두 벌이었다. 주석이 있어도 안 막혔다.
            ⚠️ 제목은 br 을 넣어야 해서 escapeHtml 을 안 건다 — 배열을 우리가 들고 있고
               사용자 입력이 아니다. 본문은 글자뿐이라 escape 한다(랜딩·로그인과 같다).
            ⚠️ 이 주석 안에 백틱을 쓰지 말 것 — 템플릿 리터럴이 거기서 끊긴다(실제로 걸렸다).
          -->
          <h1 class="home-hero__title" id="home-title">${INTRO_TITLE_LINES.join("<br>")}</h1>
          <p class="home-hero__lead">${escapeHtml(INTRO_LEAD)}</p>
          <div class="home-hero__actions">
            <button class="home-hero__cta home-hero__cta--primary" type="button" data-screen="studio">홍보물 만들기</button>
            <button class="home-hero__cta home-hero__cta--secondary" type="button" data-screen="deck">대시보드 열기</button>
          </div>
        </div>
        <!-- 캡션과 표시기 — photo-slides 가 채우고 hidden 을 푼다. 랜딩과 같은 구조다. -->
        <div class="home-hero__foot" hidden>
          <span class="home-hero__caption"></span>
          <div class="home-hero__dots" role="presentation"></div>
        </div>
      </section>

      <!-- 시안 D. 배지 → 헤더(좌측 정렬) → 01~04 블록 → 기능 카드 3장이 **한 구역**이다. -->
      <section class="home-generate home__band" aria-labelledby="home-generate-title">
        <div class="home-generate__intro">${sectionBadge("workflow")}
          <h2 class="home-generate__title" id="home-generate-title">홍보물 제작하기</h2>
          <!-- ⚠️ 숏폼을 「완성됩니다」에서 뺐다(114절) — 자동으로 나오는 초안은 문구와 카드뉴스뿐이고
               숏폼은 만들어 둔 MP4 를 올린다. 대신 뒷문장에서 올리는 것으로 말한다. -->
          <p class="home-generate__lead">축제나 관광지 이름만 입력하면 채널별 규격에 맞춘 문구·카드뉴스 초안이 한 번에 완성됩니다. 숏폼 영상을 올려 함께 묶고, 검토 후 바로 배포하세요.</p>
        </div>
        <ol class="home-steps">${steps()}
        </ol>
        <!-- 카드 셋은 시안에서 이 구역 안에 있다. 제 이름을 잃지 않게 안쪽 section 으로 둔다.
             ⚠️ aria-label 에서 「한 번에 만들어지는」을 뺐다(116절) — 셋 중 숏폼은 올리는 것이다. -->
        <section class="home-formats" aria-label="홍보물 형식 세 가지">
          <div class="home-formats__grid">${FORMATS.map((format, index) => formatCard(format, index)).join("")}
          </div>
        </section>
      </section>

      <!-- 시안 E. 전 폭 그라데이션 띠 위에 헤더 행 → 형식 탭 → 트랙 → 도트가 선다.
           ⚠️ 띠가 화면 폭을 다 쓰므로 안쪽에 home__band 를 따로 둔다 — FAQ 와 같은 짜임이다. -->
      <section class="home-gallery" aria-labelledby="home-gallery-title" data-gallery>
        <div class="home-gallery__inner home__band">
          <div class="home-gallery__head">
            <div class="home-gallery__intro">${sectionBadge("gallery")}
              <h2 class="home-gallery__title" id="home-gallery-title">홍보물 둘러보기</h2>
              <p class="home-gallery__lead">형식을 골라서 봅니다. 카드를 누르면 해당 홍보물의 피드로 이동합니다.</p>
            </div>
            <!-- ⚠️ 좁은 폭에서는 숨긴다(시안) — 그때는 손가락으로 민다. -->
            <div class="home-gallery__arrows">
              <button class="home-gallery__arrow" type="button" data-gallery-step="-1" aria-label="이전 홍보물">←</button>
              <button class="home-gallery__arrow" type="button" data-gallery-step="1" aria-label="다음 홍보물">→</button>
            </div>
          </div>
          <div class="home-gallery__tabs" role="group" aria-label="홍보물 형식">${GALLERY_TABS.map((tab) => `
            <button class="home-gallery__tab" type="button" data-gallery-tab="${tab.id}" aria-pressed="${tab.id === GALLERY_DEFAULT}">${escapeHtml(tab.label)}</button>`).join("")}
          </div>
          <div class="home-gallery__viewport" data-gallery-viewport>
            <ul class="home-gallery__track" data-gallery-track></ul>
          </div>
          <!-- ⚠️ 못 채우면 지어내지 않고 그대로 말한다. -->
          <p class="home-gallery__status" data-gallery-status role="status" hidden>홍보물을 불러오는 중…</p>
          <div class="home-gallery__dots" data-gallery-dots role="group" aria-label="캐러셀 위치" hidden></div>
        </div>
      </section>

      <!-- 시안 F. 배지 → 헤더 → 패널(기간 · 요약 3 · 차트/도넛 · 상세 표).
           ⚠️ 서버가 주는 지표는 **조회 수 · 좋아요 · 구독자 셋뿐**이다 — 댓글·저장·공유·참여율을
              쓰는 요소를 만들지 않는다(69절 15 · README:231).
           ⚠️ 값은 전부 실데이터다. 시안이 적어 준 수(1,969,445 …)는 **한 자리도 안 쓴다** — 80절. -->
      <section class="home-performance home__band" aria-labelledby="home-performance-title" data-performance-section hidden>
        <div class="home-performance__intro">${sectionBadge("analytics")}
          <h2 class="home-performance__title" id="home-performance-title">성과 대시보드</h2>
          <p class="home-performance__lead">채널별 조회 수와 좋아요, 구독자 수를 한 화면에서 비교합니다.</p>
        </div>
        <div class="home-panel">
          <div class="home-panel__head">
            <p class="home-panel__title">SNS 채널 반응 분석</p>
            <span class="home-panel__range" data-perf-range></span>
            <div class="home-panel__periods" role="group" aria-label="기간">${PERIOD_OPTIONS.map((option) => `
              <button class="home-panel__period" type="button" data-perf-period="${option}" aria-pressed="false"><span class="home-panel__period-full">최근 </span>${option}일</button>`).join("")}
            </div>
            <!-- 시안에 링크 카드가 없어 뺐다. 성과 화면으로 가는 길은 여기 한 줄로 남긴다. -->
            <button class="home-panel__more" type="button" data-screen="dashboard">자세히 →</button>
          </div>
          <div class="home-panel__body" data-perf-body>
            <p class="home-perf__status" role="status">성과를 불러오는 중…</p>
          </div>
        </div>
      </section>

      <section class="home-faq home__band" aria-labelledby="home-faq-title">
        <div class="home-faq__inner">
          <h2 class="home-faq__title" id="home-faq-title">FAQ</h2>
          <div class="home-faq__list">${FAQS.map((faq, index) => faqItem(faq, index)).join("")}
          </div>
        </div>
      </section>

      <!-- 시안 H. 좌 로고 / 우 문구 한 줄이다.
           ⚠️ 「v0.9 BETA」를 뺐다 — 시안에 없고, v2D 에서 헤더의 같은 표시를 빼기로 정한 것과 짝이다.
              남겨 두면 같은 것이 반쪽만 빠진다(76절). -->
      <footer class="home-foot">
        <div class="home-foot__inner home__band">
          <span class="home-foot__brand">${brandMarkSmall("home-foot__mark")}
            <span class="home-foot__name">Prom<span class="home-foot__name-hub">Hub</span></span>
          </span>
          <p class="home-foot__note">한국관광공사 오픈 API 연동</p>
        </div>
      </footer>
    </div>`;

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    // <html>의 data-screen까지 올라가지 않도록 button으로 한정한다.
    const trigger = target?.closest<HTMLElement>("button[data-screen]");
    if (!trigger) return;

    const screen = trigger.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });

  // 홈은 한 번만 그려지고 계속 떠 있으므로, 로그인·로그아웃이 일어나면 여기서 고쳐 준다.
  // auth feature를 직접 import하지 않는다 — 판정에 필요한 값은 이 이벤트가 이미 싣고 온다.
  // 세션 복원(initAuthState)도 같은 이벤트를 쏘므로 첫 진입도 이 경로로 맞춰진다.
  // ⚠️ 히어로 사진은 소속 지자체로 거는데, 마운트 때는 아직 계정을 모른다 —
  //    이 파일은 auth-state 를 직접 import 하지 않고 이벤트로만 받는다(위 주석).
  //    그래서 계정이 처음 들어온 뒤에 한 번만 시작한다. 로그아웃했다 다시 로그인해도
  //    다시 걸지 않는다 — 사진층을 두 벌 만들게 된다.
  let slidesStarted = false;
  window.addEventListener("promhub:auth-changed", (event) => {
    const { user } = (event as CustomEvent<HomeAuthDetail>).detail ?? {};
    syncAuthUi(root, user?.role);
    if (slidesStarted || !user) return;
    slidesStarted = true;
    // ⚠️ refresh 는 홈만 켠다 — 랜딩은 미결 「로그인해도 랜딩이 사진을 받는다」가
    //    「한 번 낭비」에서 「계속 낭비」로 커진다(78절).
    startPhotoSlides(root, { prefix: "home-hero", screen: "home", region: heroRegion(user), refresh: true });
  });

  revealOnScroll(root);
  startGallery(root);
  startPerformance(root);
  startFaq(root);
}
