import { POSTS_PER_PAGE, fetchPosts } from "./post-api";
import { getCurrentUser } from "../auth/auth-state";
import type { Post, PostPage } from "./types";

/**
 * 카드 표시 상태.
 * ⚠️ `highlighted` 는 오래 **자리만 있고 아무도 안 켰다**(6f82eb9, 2026-08-11 · 태어날 때부터).
 *    홈 갤러리에서 지목해 온 글을 표시하는 데 쓴다 — 아래 `promhub:open-post`(79절).
 */
type PostCardState = { highlighted?: boolean; compact?: boolean };

/** 앱 하단 탭바의 글/숏폼/사진첩이 같은 피드를 서로 다른 기준으로 걸러서 보여준다. */
type FeedMode = "all" | "video" | "image";

/** 레일·상단바의 「내 피드 / 전체 피드」 갈래. `FeedMode` 와 **곱해진다**(94절). */
export type FeedScope = "mine" | "all";

type FeedOptions = { mode?: FeedMode };

/**
 * ⚠️⚠️ **문구를 여섯 벌로 적지 않는다 — 두 축을 곱해서 만든다**(94절 · 40절).
 *
 * 갈래(2) × 형식(3) 이면 제목·개수 문구가 **여섯 가지**다. 그것을 여섯 칸에 적어 두면
 * 「홍보물」이라는 낱말이 여섯 곳에 흩어지고, 한 곳만 고쳐도 아무도 모른다 — 40절 그 자리다.
 * 그래서 **형식마다 이름 하나 · 갈래마다 꾸밈말 하나**만 두고 조합한다. 문자열은 3 + 2 벌뿐이다.
 */
const MODE_NOUN: Record<FeedMode, string> = { all: "홍보물", video: "숏폼 영상", image: "사진" };
const SCOPE_PREFIX: Record<FeedScope, string> = { mine: "내", all: "모든" };

/** 화면 제목. `main.ts` 가 문서 제목을 만들 때도 **이 함수를 가져다 쓴다**(40절). */
export function feedTitle(mode: FeedMode, scope: FeedScope): string {
  return `${SCOPE_PREFIX[scope]} ${MODE_NOUN[mode]}`;
}

/** 제목 옆 개수 줄. 「무엇이 몇 개인지」와 「누구 것인지」를 한 줄에서 말한다. */
function feedNote(mode: FeedMode, scope: FeedScope, count: number): string {
  const noun = MODE_NOUN[mode];
  if (count === 0) return scope === "mine" ? `내가 저장한 ${noun} 없음` : `저장된 ${noun} 없음`;
  const n = count.toLocaleString("ko-KR");
  return scope === "mine" ? `내가 저장한 ${noun} ${n}개 · 최신순` : `저장된 ${noun} ${n}개 · 최신순`;
}

/**
 * 빈 상태의 **안내문**만 형식으로 갈린다 — 무엇을 만들면 되는지는 누구 것이든 같다.
 * ⚠️ **제목은 갈래를 안다**(96절) — 「내 숏폼 영상이 없다」와 「숏폼 영상이 없다」는 다르다.
 *    앞은 **내가 안 만든 것**이고 뒤는 **아무도 안 만든 것**이다. 할 일이 다르다.
 *    제목은 `MODE_NOUN`·`SCOPE_PREFIX` 를 곱해 만든다 — 93절과 같은 방식이라 낱말이 안 흩어진다.
 */
const FEED_EMPTY_HINT: Record<FeedMode, string> = {
  all: "주제를 입력하면 문구·카드뉴스·숏폼이 만들어집니다. 저장한 홍보물이 여기에 쌓입니다.",
  video: "홍보물 만들기에서 숏폼 영상을 만들어 저장하면 여기 모아서 볼 수 있습니다.",
  image: "홍보물 만들기에서 카드뉴스 이미지를 만들어 저장하면 여기 모아서 볼 수 있습니다.",
};

/** 조건 없이 0건일 때의 제목. 갈래 × 형식 여섯 가지가 두 표에서 나온다. */
function emptyTitle(mode: FeedMode, scope: FeedScope): string {
  const noun = MODE_NOUN[mode];
  return scope === "mine" ? `아직 만든 ${noun}이 없습니다` : `아직 저장된 ${noun}이 없습니다`;
}

/** 검색 범위. 「제주」가 지역인지 글에 나온 말인지에 따라 찾고 싶은 것이 달라진다. */
const SEARCH_FIELDS: Array<[string, string]> = [
  ["all", "전체"],
  ["content", "글 내용"],
  ["municipality", "제작 지자체"],
  ["creator", "제작자"],
];

/** 한 페이지에 몇 개를 볼지. 서버 상한(100) 안에서 고른다. */
const PAGE_SIZES = [12, 18, 24, 30];

const SEARCH_PLACEHOLDERS: Record<string, string> = {
  // 고르는 칸에 적힌 말과 맞춘다. 「지역」은 촬영지인지 소속인지 갈려서 쓰지 않기로 한 말이다.
  all: "지자체·제작자·글 내용으로 찾기",
  content: "제목·본문·해시태그로 찾기",
  municipality: "시·도 또는 시·군·구로 찾기",
  creator: "제작자 이름으로 찾기",
};

function matchesMode(post: Post, mode: FeedMode): boolean {
  if (mode === "video") return Boolean(post.media?.shortFormVideoUrl);
  if (mode === "image") return Boolean(post.media?.cardNewsImageUrl);
  return true;
}

const dateFormatter = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : dateFormatter.format(date);
}

function safeMediaUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    const isSameOrigin = url.origin === window.location.origin;
    return url.protocol === "https:" || isSameOrigin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function municipalityLabel(post: Post): string | undefined {
  return post.province && post.district ? `${post.province} ${post.district}` : undefined;
}

/** 누가(로그인 이름) · 어느 지자체 소속인지를 한 배지에 라벨과 함께 보여준다. */
function creatorLabel(post: Post): string | undefined {
  const region = municipalityLabel(post);
  if (post.creatorName && region) return `제작자: ${post.creatorName} · 소속: ${region}`;
  if (post.creatorName) return `제작자: ${post.creatorName}`;
  return region ? `소속: ${region}` : undefined;
}

/**
 * 문구 생성 제공자의 표시명. 옆의 이미지 배지가 "Pollinations.ai"처럼 정돈된 표기를 쓰므로
 * 여기도 대문자 약칭 대신 공식 표기를 쓴다.
 * 스튜디오의 제공자 선택(content-studio.ts의 PROVIDER_LABELS)과 같은 값이어야 한다.
 * 기능 간 직접 import를 하지 않는 규칙이라 각자 두되 값만 맞춘다.
 */
const COPY_PROVIDER_LABELS: Record<string, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

function provenanceBadges(post: Post): string {
  const source = post.media?.imageSource;
  const imageLabel = source?.kind === "tourism-api"
    // provider 값이 "한국관광공사 관광사진 API"로 끝나 접두어에 API를 또 붙이면 겹친다.
    ? `원본 사진 · ${source.provider}${source.location ? ` · ${source.location}` : ""}`
    : source?.kind === "ai-generated"
      ? `AI 생성 이미지 · ${source.provider}`
      : "";
  // 모르는 제공자면 이름을 붙이지 않는다. 특정 이름을 기본값으로 두면
  // 지금 고치는 것과 같은 종류의 거짓 표기가 다시 생긴다. "AI 문구"만으로도 사실이다.
  const copyProvider = post.generation ? COPY_PROVIDER_LABELS[post.generation.provider] : undefined;
  const copyLabel = copyProvider ? `AI 문구 · ${copyProvider}` : "AI 문구";

  if (!imageLabel && !post.generation) return "";
  return `
      <div class="post-provenance" aria-label="홍보물 제작 출처">
        ${imageLabel ? `<span class="post-provenance__badge" data-kind="${source?.kind ?? ""}">${escapeHtml(imageLabel)}</span>` : ""}
        ${post.generation ? `<span class="post-provenance__badge" data-kind="ai-copy">${escapeHtml(copyLabel)}</span>` : ""}
      </div>`;
}

/**
 * 배포 채널의 한국어 이름. **마이페이지가 이것을 가져다 쓴다**(106절).
 *
 * ⚠️⚠️ **`content-studio.ts` 의 `CHANNELS` 와 같은 값이어야 한다**(40절).
 *    스튜디오는 제 표를 따로 갖고, **두 벌이 갈라지는 것은 검사로 막는다** —
 *    `scripts/verify/labels.ts` 가 대조한다. 40절이 말한 둘 중 「검사로 세우는 것」 쪽이다.
 *
 * ⚠️⚠️ **예전 주석은 「기능 간 직접 import 를 하지 않는 규칙」이라고 적었는데 그런 규칙이 없다.**
 *    세어 보니 기능 간 직접 import 가 **30건**이고(타입 빼고), `my-page.ts` 는 **이미**
 *    이 파일에서 `openPostDialog` 를 가져가고 있었다. **주석 하나를 관례로 읽은 것이다**(106절).
 *    그래서 마이페이지에는 **표를 또 두지 않고 이것을 내보낸다** — 40절의 **첫째** 길이다.
 * ⚠️ 스튜디오와는 여전히 두 벌이다 — 그쪽은 `CHANNELS` 가 이름 말고도 설명·아이콘을 함께
 *    들고 있어 모양이 다르다. **거기는 검사로 막는 쪽이 맞다.**
 *
 * ⚠️ 여기 없는 id 가 오면 **id 를 그대로 보여준다.** 이름을 지어내지 않는다 —
 *    쓰는 쪽이 `?? id` 로 물러난다(실측으로 확인했다, 106절).
 */
/**
 * SNS 표시 이름과 두 글자 마크.
 *
 * ⚠️ `leaderboard-metrics.ts` 의 PLATFORM_LABELS · PLATFORM_MARKS 와 **같은 값이어야 한다.**
 *    기능 간 직접 import 를 안 하는 규칙이라 각자 둔다(CHANNEL_LABELS 와 같은 방식).
 * ⚠️ 채널 id 가 아니라 **플랫폼**으로 잡는다 — 「인스타그램 피드」와 「인스타그램 스토리」는
 *    채널이 둘이지만 같은 곳이라, 배지에는 둘 다 `IG · Instagram` 으로 나가는 것이 맞다.
 * ⚠️ 없는 플랫폼이 오면 마크를 비우고 CHANNEL_LABELS 로 물러난다. 이름을 지어내지 않는다.
 */
const PLATFORM_NAMES: Record<string, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
};
const PLATFORM_MARKS: Record<string, string> = {
  instagram: "IG",
  youtube: "YT",
  facebook: "FB",
  x: "X",
};

export const CHANNEL_LABELS: Record<string, string> = {
  promhub: "자체 피드",
  "instagram-feed": "인스타그램 피드",
  "instagram-story": "인스타그램 스토리",
  shortform: "유튜브 쇼츠",
  facebook: "페이스북",
  kakao: "카카오톡 채널",
  youtube: "유튜브 커뮤니티",
  x: "X · 트위터",
};


/**
 * 배포 상태 띠 — 상세 맨 위.
 * ⚠️ **여기서 배포를 실행하는 단추는 두지 않는다.** 피드는 읽기 전용이다
 *    (시안 `design-reference/feed/README.md:139`).
 * ⚠️⚠️ **시안의 보조문이 틀렸다 — 「배포는 마이페이지에서 합니다」가 아니다.**
 *    배포를 실제로 부르는 곳은 저장소에 **하나뿐**이고 그것은 **스튜디오**다
 *    (`content-studio-api.ts:179` → `PATCH /api/posts/:id/deployment`).
 *    마이페이지에는 배포 단추가 없다 — 「자세히 보기」 하나뿐이다(`my-page.ts:126`).
 *    ⚠️ 우리 `facts.md:100` 이 「배포 여부를 **그리는** 곳은 마이페이지」라고 적은 것을
 *    시안이 「배포를 **하는** 곳」으로 읽었다. **그리는 것과 하는 것은 다르다.**
 *    ⚠️ 이 모달은 마이페이지와 공유하므로, 그 문장을 그대로 뒀으면
 *    **마이페이지에서 「마이페이지로 가라」고 말하는 화면**이 됐다.
 * ⚠️ 날짜는 **서버가 준 `publishedAt`** 이다. 시안 목업의 「2026. 9. 2.」 같은 값을 쓰지 않는다.
 */
function deploymentBand(post: Post): string {
  const deployed = post.deployment;
  /**
   * ⚠️ **상자를 걷었다.** 테두리·바탕·점·안내 문구를 다 빼고 한 줄만 남긴다 —
   *    배포된 글이 고리만 남기게 된 뒤로, 안 한 쪽만 상자를 쓰니 그 자리가 더 무거워 보였다.
   * ⚠️ 안내 문구(「배포는 홍보물 만들기에서 합니다」)도 함께 뺐다. 되살리려면 이 줄에 다시 붙인다.
   */
  if (!deployed) {
    return `<p class="post-dialog__deploy-state">아직 배포하지 않음</p>`;
  }
  /**
   * 실제로 올라간 게시물로 가는 고리 — **이 자리에 남는 것은 이것뿐이다.**
   *
   * ⚠️ 띠 자체를 걷었다. 「배포됨」·채널 이름 칩·게시 날짜·상자·보라 바탕 전부.
   *    채널 이름은 아래 정보 표에 있고, 배포 여부는 고리가 있다는 것으로 이미 드러난다.
   *    ⚠️ 그래서 **게시 날짜는 이 화면에서 사라진다.** 머리말의 날짜는 만든 날(createdAt)이라
   *       다른 값이다 — 게시일을 다시 보여야 하면 정보 표에 한 줄 넣는 쪽이 맞다.
   * ⚠️ 주소는 서버가 배포할 때 받아 둔 것이다. 화면이 id 로 조립하지 않는다 —
   *    인스타 미디어 id 로는 공개 주소를 만들 수 없다.
   * ⚠️ `published` 이고 **주소가 있는 것만** 건다. 자체 피드는 나갈 곳이 없어 아무것도 안 뜬다.
   * ⚠️ 저장된 값이라도 safeMediaUrl 로 거르고 rel="noopener" 를 단다.
   */
  /**
   * 하루 뒤 사라지는 채널. 주소는 남지만 **열면 없는 글**이라 걸지 않는다.
   * ⚠️ 채널 id 로 못박는다 — 「인스타그램 스토리」와 「인스타그램 피드」는 플랫폼이 같아
   *    플랫폼으로는 못 가린다.
   */
  const ephemeral = new Set(["instagram-story"]);
  const seen = new Set<string>();
  const links = (deployed.results ?? [])
    .filter((result) => result.status === "published" && !ephemeral.has(result.channel))
    /**
     * ⚠️ **플랫폼마다 하나만 건다.** 같은 곳에 두 번 올렸으면 배지가 똑같이 둘 생기는데,
     *    글자가 같아 무엇이 다른지 알 수 없다. 먼저 온 것(배포한 순서)을 남긴다.
     */
    .filter((result) => {
      if (seen.has(result.platform)) return false;
      seen.add(result.platform);
      return true;
    })
    .map((result) => ({
      platform: result.platform,
      mark: PLATFORM_MARKS[result.platform] ?? "",
      label: PLATFORM_NAMES[result.platform] ?? CHANNEL_LABELS[result.channel] ?? result.channel,
      url: safeMediaUrl(result.remoteUrl),
    }))
    .filter((link): link is { platform: string; mark: string; label: string; url: string } => Boolean(link.url));
  if (links.length === 0) return "";
  return `
      <p class="post-dialog__deploy-links">${links.map((link) => `
        <a class="post-dialog__deploy-link" data-platform="${escapeHtml(link.platform)}"
          href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"
          aria-label="${escapeHtml(link.label)}에 올린 게시물 새 창에서 열기"
          >${escapeHtml(link.mark)} · ${escapeHtml(link.label)} <span aria-hidden="true">↗</span></a>`).join("")}
      </p>`;
}

function infoTable(post: Post): string {
  const gen = post.generation;
  const source = post.media?.imageSource;
  const cuts = post.media?.cardNewsImageUrls?.length ?? (post.media?.cardNewsImageUrl ? 1 : 0);

  const photo = source
    ? `${source.kind === "tourism-api" ? "원본 사진" : "AI 생성 이미지"} · ${source.provider}`
      + (source.location ? ` · ${source.location}` : "")
      + (cuts > 0 ? ` · ${cuts}컷` : "")
    : cuts > 0 ? `${cuts}컷` : "없음";

  const creator = [post.creatorName, municipalityLabel(post)].filter(Boolean).join(" · ");
  const provider = gen ? COPY_PROVIDER_LABELS[gen.provider] : undefined;

  const rows: Array<[string, string]> = [];
  if (creator) rows.push(["제작자", creator]);
  if (provider) rows.push(["문구", `AI 생성 · ${provider}${gen?.model ? ` (${gen.model})` : ""}`]);
  rows.push(["사진", photo]);
  if (gen?.topic) rows.push(["주제", gen.topic]);

  /**
   * ⚠️ 만들 때 **담아 온 관광 사진**. `imageSource`(위 「사진」 행)와 다르다 —
   *    저쪽은 **그려진 그림이 어디서 왔나**이고 이쪽은 **무엇을 보고 썼나**다.
   * ⚠️ `others` 를 개수로만 알린다. 서버 주석이 이유를 적는다 —
   *    「여러 곳을 담았는데 첫 곳만 알리면 글과 사진이 어긋난다」.
   */
  const shot = gen?.sourcePhoto;
  if (shot) {
    const more = shot.others?.length ? ` 외 ${shot.others.length}곳` : "";
    rows.push(["담은 사진", `${shot.title} · ${shot.location}${more}`]);
  }

  const script = gen?.shortFormScript?.trim();
  if (!rows.length && !script) return "";

  return `
      <section class="post-dialog__info" aria-label="홍보물 정보">
        <dl class="post-dialog__info-list">${rows
    .map(([key, value]) => `
          <dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
        </dl>
        ${script ? `<details class="post-dialog__script">
          <summary>숏폼 대본 펼쳐 보기</summary>
          <p>${escapeHtml(script)}</p>
        </details>` : ""}
      </section>`;
}

/**
 * 카드 렌더. `state.highlighted` 는 홈 갤러리에서 지목해 온 글에만 켠다.
 */
function postCard(post: Post, state: PostCardState = {}): string {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  if (state.compact) {
    return `
    <article class="post-card post-card--compact">
      ${imageUrl ? `<img class="post-card__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" loading="lazy" data-post-id="${escapeHtml(post.id)}" />` : ""}
      <h2 class="post-card__title" data-post-id="${escapeHtml(post.id)}">${escapeHtml(post.title)}</h2>
    </article>`;
  }
  /**
   * ⚠️⚠️ **출처 배지 둘이 여기서 빠지고 상세로 갔다**(94절 · 시안 `design-reference/feed/README.md:117`).
   *    예전에는 제목 **위에** 배지가 세 줄 쌓여 제목이 가장 나중에 읽혔다.
   *    카드에 남는 출처 정보는 **제작자·소속 칩 하나**뿐이고 그것은 **맨 아래**로 내려간다.
   * ⚠️ 배지 자체는 안 없앴다 — `openPostDialog` 가 **같은 함수**를 그대로 부른다.
   *    「피드와 스튜디오가 같은 문구를 쓴다」는 그대로 지켜진다(`scripts/verify/labels.ts:72`).
   *
   * ⚠️ 제작자 칩은 **값이 없으면 안 그린다.** 「작성자 미상」 같은 대체 문구를 만들지 않는다 —
   *    46건 중 25건이 빈 값이었고(`facts.md` ⓑ) 없는 말을 지어내는 것이 된다.
   *    자리는 CSS 의 min-height 가 잡아 **카드 높이가 안 흔들린다.**
   * ⚠️⚠️ 마크업 안에 HTML 주석으로 적지 않는다 — 백틱이 템플릿 문자열을 끊는다(실제로 한 번 끊었다).
   */
  const cuts = post.media?.cardNewsImageUrls?.length ?? 0;
  const label = creatorLabel(post);
  return `
    <article class="post-card" data-post-id="${escapeHtml(post.id)}" role="button" tabindex="0"
      aria-label="${escapeHtml(post.title)} 자세히 보기"${state.highlighted ? ' data-highlight="true"' : ""}>
      ${imageUrl ? `<span class="post-card__media">
        <img class="post-card__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)} 카드뉴스" loading="lazy" />
        ${post.media?.shortFormVideoUrl ? '<span class="post-card__flag" data-flag="video">숏폼</span>' : ""}
        ${cuts > 1 ? `<span class="post-card__flag">${cuts}장</span>` : ""}
      </span>` : ""}
      <h2 class="post-card__title">${escapeHtml(post.title)}</h2>
      <p class="post-card__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
      <p class="post-card__content">${escapeHtml(post.content)}</p>
      <div class="post-card__foot">
        ${label ? `<span class="post-card__region">${escapeHtml(label)}</span>` : ""}
      </div>
    </article>`;
}

function emptyState(mode: FeedMode, scope: FeedScope): string {
  return `
      <div class="feed-empty">
        <div class="feed-empty__slots" aria-hidden="true">
          <span class="feed-empty__slot feed-empty__slot--square">1 : 1</span>
          <span class="feed-empty__slot feed-empty__slot--vertical">9 : 16</span>
          <span class="feed-empty__slot feed-empty__slot--text">TXT</span>
        </div>
        <p class="feed-empty__title">${escapeHtml(emptyTitle(mode, scope))}</p>
        <p class="feed-empty__hint">${escapeHtml(FEED_EMPTY_HINT[mode])}</p>
        <button class="feed-empty__cta" type="button" data-screen="studio">홍보물 만들기</button>
      </div>`;
}

/**
 * 검색 상자는 한 번만 그리고 그대로 둔다.
 * 목록을 다시 그릴 때 함께 새로 만들면 타이핑 중에 입력칸이 사라져 글자가 먹히지 않는다.
 * 그래서 결과만 갈아 끼우고 이 상자는 건드리지 않는다.
 */
function renderShell(root: HTMLElement, mode: FeedMode, scope: FeedScope, field: string, keyword: string, from: string, to: string, pageSize: number): void {
  root.innerHTML = `
    <section class="post-feed" aria-labelledby="page-title">
      <header class="feed-head">
        <div class="feed-head__id">
          <h1 class="feed-head__title" id="page-title">${escapeHtml(feedTitle(mode, scope))}</h1>
          <!-- 검색 결과를 소리로 알리는 자리. 목록에 붙이면 카드 30장을 통째로 읽어 못 쓴다.
               이 문구는 다시 만들지 않고 글자만 바꾸므로 낭독기가 변화를 알아챈다. -->
          <p class="feed-head__note" role="status"></p>
        </div>
        <button class="refresh-button" type="button">새로고침</button>
      </header>
      <form class="feed-search" role="search">
        <select class="feed-search__field" aria-label="검색 범위">${SEARCH_FIELDS
    .map(([value, label]) => `<option value="${value}"${value === field ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("")}
        </select>
        <input
          class="feed-search__input"
          type="search"
          name="keyword"
          value="${escapeHtml(keyword)}"
          placeholder="${escapeHtml(SEARCH_PLACEHOLDERS[field] ?? SEARCH_PLACEHOLDERS.all)}"
          aria-label="홍보물 검색" />
        <button class="feed-search__wipe" type="button" data-keyword-clear aria-label="검색어 지우기" hidden>×</button>
        <span class="feed-search__dates">
          <!-- 「부터·까지」는 날짜 뒤에 온다. 한국어에서는 「8월 1일부터」처럼 뒤에 붙는 말이라
               앞에 두면 영어 어순이 되어 읽기가 걸린다. -->
          <label class="feed-search__date">
            <input class="feed-search__from" type="date" value="${escapeHtml(from)}"${to ? ` max="${escapeHtml(to)}"` : ""} aria-label="시작 날짜" />
            <span>부터</span>
          </label>
          <label class="feed-search__date">
            <input class="feed-search__to" type="date" value="${escapeHtml(to)}"${from ? ` min="${escapeHtml(from)}"` : ""} aria-label="종료 날짜" />
            <span>까지</span>
          </label>
          <button class="feed-search__clear" type="button" data-search-clear hidden>날짜 지우기</button>
        </span>
        <!-- 검색 줄에 둔다. 목록 끝에 두면 누를 때마다 목록 길이가 달라져 화면이 뛴다 —
             여기라면 이미 맨 위라 움직일 곳이 없다. 결과가 없을 때도 사라지지 않는다.
             label 로 감싸지 않는다. 라벨은 받은 클릭을 안쪽 컨트롤로 다시 넘겨,
             select 를 직접 누르면 열린 목록이 그 두 번째 클릭에 곧바로 닫힌다. -->
        <span class="feed-search__size">
          <span class="feed-search__size-label" aria-hidden="true">한 페이지에</span>
          <select class="feed-search__size-select" aria-label="한 페이지에 볼 개수">${PAGE_SIZES
    .map((size) => `<option value="${size}"${size === pageSize ? " selected" : ""}>${size}개</option>`)
    .join("")}
          </select>
        </span>
      </form>
      <div class="feed-results"></div>
    </section>`;
}

function renderPosts(root: HTMLElement, postPage: PostPage, mode: FeedMode, scope: FeedScope, keyword = "", field = "all", highlightId?: string): void {
  const filteredPosts = postPage.posts.filter((post) => matchesMode(post, mode));
  const isEmpty = filteredPosts.length === 0;
  const results = root.querySelector<HTMLElement>(".feed-results");
  if (!results) return;
  const note = root.querySelector<HTMLElement>(".feed-head__note");
  // 페이지에 온 것이 아니라 조건에 맞는 전체 개수를 보여준다.
  if (note) note.textContent = feedNote(mode, scope, postPage.totalItems);
  const clear = root.querySelector<HTMLElement>("[data-search-clear]");
  // 「날짜 지우기」는 날짜만 맡는다. 검색어는 그 옆의 × 가 지운다.
  if (clear) clear.hidden = !root.querySelector<HTMLInputElement>(".feed-search__from")?.value
    && !root.querySelector<HTMLInputElement>(".feed-search__to")?.value;
  const wipe = root.querySelector<HTMLElement>("[data-keyword-clear]");
  if (wipe) wipe.hidden = !keyword;
  const input = root.querySelector<HTMLInputElement>(".feed-search__input");
  if (input) input.placeholder = SEARCH_PLACEHOLDERS[field] ?? SEARCH_PLACEHOLDERS.all;
  results.innerHTML = `
      <div class="post-list"${mode !== "all" ? ' data-mode="' + mode + '"' : ""} aria-live="polite">
        ${isEmpty
    ? (keyword
      ? noResult(mode, scope, "keyword", keyword)
      : (root.querySelector<HTMLInputElement>(".feed-search__from")?.value || root.querySelector<HTMLInputElement>(".feed-search__to")?.value
        ? noResult(mode, scope, "date")
        : emptyState(mode, scope)))
    : filteredPosts.map((post) => postCard(post, { compact: mode !== "all", highlighted: post.id === highlightId })).join("")}
      </div>
      ${isEmpty ? "" : `
      <nav class="pagination" aria-label="게시물 페이지">
        <button type="button" data-page="${postPage.page - 1}" ${postPage.page <= 1 ? "disabled" : ""}>이전</button>
        <span>${postPage.page} / ${postPage.totalPages}</span>
        <button type="button" data-page="${postPage.page + 1}" ${postPage.page >= postPage.totalPages ? "disabled" : ""}>다음</button>
      </nav>`}`;
}

/**
 * **조건을 걸어서 0건**일 때. 시안 4b·4c.
 *
 * ⚠️⚠️ **아무것도 없는 것과 다르다.** 조건 때문에 0건이면 **지울 자리를 남겨야** 한다 —
 *    헤더·조건·검색은 그대로 두고 **목록 자리만** 바꾼다(시안 `README:178`).
 * ⚠️ 문구가 **갈래와 형식을 안다** — 「내 숏폼 영상 중에는 없다」와 「숏폼 영상이 없다」는
 *    다음에 할 일이 다르다. 앞은 전체로 넓혀 보라는 말이 되고 뒤는 조건을 풀라는 말이 된다.
 */
function noResult(mode: FeedMode, scope: FeedScope, kind: "keyword" | "date", keyword = ""): string {
  const noun = MODE_NOUN[mode];
  const where = scope === "mine" ? `내 ${noun} 중에는` : `${noun} 중에는`;
  const head = kind === "keyword"
    ? `「${escapeHtml(keyword)}」에 해당하는 것이 ${escapeHtml(where)} 없습니다`
    : `고른 기간에 만든 것이 ${escapeHtml(where)} 없습니다`;
  const hint = kind === "keyword"
    ? "검색은 글자 그대로 찾습니다. 낱말을 줄이거나 지자체·제작자 이름으로 바꿔 보세요."
    : "기간을 넓히거나 지우면 다시 목록이 나옵니다.";
  return `
      <div class="feed-none" role="status">
        <p class="feed-none__title">${head}</p>
        <p class="feed-none__hint">${escapeHtml(hint)}</p>
      </div>`;
}

/**
 * 불러오는 중. 시안 4a.
 *
 * ⚠️⚠️ **폭을 재지 않는다 — 함정 (43) 자리를 만들지 않는다.**
 *    시안은 「현재 격자와 같은 열 수」라고 하는데, 그것을 **JS 로 세면** 숨은 화면에서
 *    0 이 나오거나 전환 중에 틀린 값이 나온다. 대신 **같은 `.post-list` 안에 넣어**
 *    격자가 알아서 나눈다. **세는 코드가 아예 없다.**
 * ⚠️ 여섯 장만 만든다 — 한 쪽이 12~30장이지만 첫 화면에 보이는 것은 그보다 적다.
 * ⚠️ 낭독기용 한 줄은 남긴다. 네모 여섯 개를 읽어 줄 필요가 없다.
 */
function skeleton(mode: FeedMode): string {
  const one = mode === "all"
    ? `<div class="post-card post-skeleton" aria-hidden="true">
        <span class="post-skeleton__media"></span>
        <span class="post-skeleton__bar" data-w="wide"></span>
        <span class="post-skeleton__bar" data-w="mid"></span>
        <span class="post-skeleton__bar" data-w="full"></span>
        <span class="post-skeleton__bar" data-w="narrow"></span>
      </div>`
    : `<div class="post-card post-card--compact post-skeleton" aria-hidden="true">
        <span class="post-skeleton__media" data-square="true"></span>
        <span class="post-skeleton__bar" data-w="mid"></span>
      </div>`;
  return `
      <p class="loading" role="status">불러오는 중…</p>
      <div class="post-list"${mode !== "all" ? ` data-mode="${mode}"` : ""}>${one.repeat(6)}</div>`;
}

/**
 * 요청이 실패했을 때. 시안 4e.
 *
 * ⚠️⚠️ **예전에는 `root.innerHTML` 로 화면을 통째로 갈아 끼웠다** — 헤더·조건·검색이
 *    **다 사라졌다.** 검색어를 넣다가 한 번 실패하면 **그 검색어를 지울 자리조차 없어진다.**
 *    96절에서 **목록 자리만** 바꾸도록 고쳤다(시안 `README:178`·`:186`).
 * ⚠️ 껍데기가 아직 없을 때만(첫 요청이 실패) 통째로 그린다 — 그때는 지울 조건도 없다.
 * ⚠️ 서버가 준 **한국어 문장 한 줄**을 그대로 보여준다. 오류 코드·필드명·재시도 초는
 *    서버가 주지 않으므로 만들지 않는다(`facts.md` 5-3).
 */
function renderError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  const body = `
      <div class="feed-error" role="alert">
        <p class="feed-error__title">홍보물을 불러올 수 없습니다</p>
        <p class="feed-error__message">${escapeHtml(message)}</p>
        <button class="refresh-button" type="button">다시 시도</button>
      </div>`;
  const results = root.querySelector<HTMLElement>(".feed-results");
  if (results) results.innerHTML = body;
  else root.innerHTML = `<section class="post-feed">${body}</section>`;
}

/**
 * 게시물 하나를 모달로 펼친다. 피드와 마이페이지가 같은 모달을 쓴다 —
 * 같은 게시물이 자리에 따라 다르게 보이면 안 되고, 두 벌로 두면 한쪽만 고쳐진다.
 */
/**
 * 카드뉴스는 여러 장이 한 묶음이라 좌우로 넘겨 본다.
 * 한 장뿐이면 넘길 것이 없으므로 지금까지처럼 사진 하나만 둔다.
 *
 * 넘기기는 CSS scroll-snap 에 맡긴다 — 손가락으로 밀기, 휠, 키보드가 모두 브라우저 기본 동작으로
 * 따라오고, 자바스크립트로 위치를 계산하지 않아 화면 폭이 바뀌어도 어긋나지 않는다.
 */
function carouselMarkup(cuts: string[], title: string): string {
  if (cuts.length === 0) return "";
  if (cuts.length === 1) {
    return `<img class="post-dialog__image" src="${escapeHtml(cuts[0])}" alt="${escapeHtml(title)} 카드뉴스" />`;
  }
  return `
      <div class="carousel" data-carousel>
        <div class="carousel__track" data-carousel-track>${cuts
    .map((url, index) => `
          <img class="carousel__item" src="${escapeHtml(url)}" alt="${escapeHtml(title)} 카드뉴스 ${index + 1}번째" ${index === 0 ? "" : 'loading="lazy"'} />`)
    .join("")}
        </div>
        <button class="carousel__arrow carousel__arrow--prev" type="button" data-carousel-step="-1" aria-label="이전 사진">‹</button>
        <button class="carousel__arrow carousel__arrow--next" type="button" data-carousel-step="1" aria-label="다음 사진">›</button>
        <div class="carousel__dots" role="tablist" aria-label="사진 넘기기">${cuts
    .map((_, index) => `
          <button class="carousel__dot" type="button" role="tab" data-carousel-go="${index}" aria-label="${index + 1}번째 사진" aria-selected="${index === 0}"></button>`)
    .join("")}
        </div>
        <span class="carousel__count" data-carousel-count>1 / ${cuts.length}</span>
      </div>`;
}

/** 넘길 때마다 점과 숫자를 실제 스크롤 위치에 맞춘다. 손가락으로 민 것도 여기로 들어온다. */
function wireCarousel(root: ParentNode): void {
  const carousel = root.querySelector<HTMLElement>("[data-carousel]");
  const track = carousel?.querySelector<HTMLElement>("[data-carousel-track]");
  if (!carousel || !track) return;
  const items = [...track.children];
  const dots = [...carousel.querySelectorAll<HTMLElement>("[data-carousel-go]")];
  const count = carousel.querySelector<HTMLElement>("[data-carousel-count]");
  const total = items.length;
  let current = 0;

  const paint = (): void => {
    dots.forEach((dot, index) => dot.setAttribute("aria-selected", String(index === current)));
    if (count) count.textContent = `${current + 1} / ${total}`;
    carousel.querySelector("[data-carousel-step='-1']")?.toggleAttribute("disabled", current === 0);
    carousel.querySelector("[data-carousel-step='1']")?.toggleAttribute("disabled", current === total - 1);
  };

  /**
   * "instant" 로 못 박는다. "smooth" 는 애니메이션을 끈 환경에서 조용히 무시되어
   * 화살표를 눌러도 아무 일이 없고, "auto" 는 CSS 값을 따르므로 같은 함정에 빠진다.
   * 손가락으로 미는 것은 브라우저가 알아서 부드럽게 하므로 여기서 잃을 것이 없다.
   */
  const goTo = (index: number): void => {
    current = Math.min(Math.max(index, 0), total - 1);
    track.scrollTo({ left: current * track.clientWidth, behavior: "instant" });
    paint();
  };

  carousel.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const step = target?.closest<HTMLElement>("[data-carousel-step]")?.dataset.carouselStep;
    if (step) {
      goTo(current + Number(step));
      return;
    }
    const go = target?.closest<HTMLElement>("[data-carousel-go]")?.dataset.carouselGo;
    if (go) goTo(Number(go));
  });

  /**
   * 손가락으로 민 경우를 따라잡는다. scroll 이벤트 대신 지금 어느 장이 보이는지를 본다 —
   * scroll 이벤트는 환경에 따라 오지 않는 일이 있고, 스크롤 위치를 폭으로 나누는 계산은
   * 폭이 0이거나 바뀌는 순간 어긋난다.
   */
  const moveTo = (index: number): void => {
    if (index < 0 || index >= total || index === current) return;
    current = index;
    paint();
  };

  const watcher = new IntersectionObserver((entries) => {
    const shown = entries.find((entry) => entry.isIntersecting);
    if (shown) moveTo(items.indexOf(shown.target));
  }, { root: track, threshold: 0.6 });
  items.forEach((item) => watcher.observe(item));

  // 관찰자와 스크롤 둘 다 본다. 어느 한쪽이 오지 않는 환경이 있어 하나에만 기대지 않는다.
  track.addEventListener("scroll", () => {
    const width = track.clientWidth;
    if (width > 0) moveTo(Math.round(track.scrollLeft / width));
  }, { passive: true });

  paint();
}

/**
 * 상세의 미디어 자리. 시안 `design-reference/feed/README.md:141`.
 *
 * ⚠️⚠️ **영상이 본문·태그 아래 맨 끝에 있었다. 위로 올린다**(96절).
 *    숏폼은 **그 글의 결과물**인데 글을 다 읽고 태그까지 지나야 나왔다.
 * ⚠️ **「영상을 먼저」는 목록 정렬이 아니다** — 시안의 「④ 미디어」 항목 안이고
 *    **모달 안에서의 순서**다. 정렬은 `createdAt` 내림차순 고정이 따로 못 박혀 있다(`README:218`).
 * ⚠️ **형식은 배타가 아니다** — 영상과 사진을 **둘 다** 가진 글이 있다. 그때는 나란히 둔다.
 * ⚠️ 컷 0장 · 영상 없음이면 **미디어 영역 자체를 안 그린다.** 대체 그림을 만들지 않는다.
 */
function mediaMarkup(videoUrl: string | undefined, cuts: string[], title: string): string {
  const video = videoUrl
    ? `<video class="post-dialog__video" src="${escapeHtml(videoUrl)}" controls></video>`
    : "";
  if (!video && cuts.length === 0) return "";
  if (!video) return carouselMarkup(cuts, title);
  if (cuts.length === 0) return video;
  return `
      <div class="post-dialog__media" data-both="true">
        ${video}
        ${carouselMarkup(cuts, title)}
      </div>`;
}

export function openPostDialog(post: Post): void {
  const imageUrl = safeMediaUrl(post.media?.cardNewsImageUrl);
  const videoUrl = safeMediaUrl(post.media?.shortFormVideoUrl);
  // 대표 이미지는 첫 컷에 출처를 새겨 넣은 것이므로 첫 컷 자리에는 대표를 놓고 나머지를 잇는다.
  // 그러지 않으면 같은 사진이 출처 있는 것과 없는 것으로 두 번 나온다.
  const extraCuts = (post.media?.cardNewsImageUrls ?? [])
    .slice(imageUrl ? 1 : 0)
    .map((url) => safeMediaUrl(url))
    .filter((url): url is string => Boolean(url));
  const cuts = imageUrl ? [imageUrl, ...extraCuts] : extraCuts;
  const hashtags = post.generation?.hashtags ?? [];
  const dialog = document.createElement("dialog");
  dialog.className = "post-dialog";
  dialog.innerHTML = `
    <article class="post-dialog__body">
      <header class="post-dialog__head">
        <div class="post-dialog__id">
          ${provenanceBadges(post)}
          ${creatorLabel(post) ? `<span class="post-dialog__region">${escapeHtml(creatorLabel(post)!)}</span>` : ""}
          <h2 class="post-dialog__title">${escapeHtml(post.title)}</h2>
          <p class="post-dialog__meta">${escapeHtml(post.author)} · ${escapeHtml(formatDate(post.createdAt))}</p>
        </div>
        <button class="post-dialog__close" type="button" aria-label="닫기">×</button>
      </header>
      ${deploymentBand(post)}
      ${mediaMarkup(videoUrl, cuts, post.title)}
      <p class="post-dialog__content">${escapeHtml(post.content)}</p>
      ${hashtags.length ? `<div class="post-dialog__tags">${hashtags
        .map((tag) => `<span class="post-dialog__tag">${escapeHtml(tag)}</span>`)
        .join("")}</div>` : ""}
      ${infoTable(post)}
    </article>`;

  wireCarousel(dialog);

  dialog.querySelector(".post-dialog__close")?.addEventListener("click", () => dialog.close());
  // 바깥 영역을 눌러도 닫는다. 내용 영역 클릭은 article에서 멈춘다.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

/** 모드마다 사는 화면 이름. `main.ts` 의 `mountPostFeed` 세 줄과 짝이다. */
const MODE_SCREEN: Record<FeedMode, string> = { all: "feed", video: "shortform", image: "photos" };

export function mountPostFeed(root: HTMLElement, options: FeedOptions = {}): void {
  const mode = options.mode ?? "all";

  /**
   * ⚠️ 문서 제목도 갈래를 따라간다 — **V19 의 나머지 절반**(94절).
   *    `main.ts` 의 `SCREEN_TITLES` 는 화면당 한 줄이라 갈래를 모른다. 그쪽은 그대로 두고
   *    (첫 프레임·다른 화면이 쓴다) **이 화면이 떠 있는 동안만** 여기서 덮어쓴다.
   * ⚠️⚠️ **자기 화면일 때만 쓴다.** `mountPostFeed` 는 셋이 걸려 있어(main.ts) 가리지 않으면
   *    숨은 화면이 남의 제목을 덮는다 — 함정 (22) 와 같은 결이다.
   * ⚠️ 「 | PromHub」 꼬리는 `main.ts` 가 붙이는 것과 같은 모양이어야 한다.
   */
  const syncDocumentTitle = (): void => {
    if (document.documentElement.dataset.screen !== MODE_SCREEN[mode]) return;
    document.title = `${feedTitle(mode, feedScope)} | PromHub`;
  };
  let currentPage = 1;
  let lastPage: PostPage | undefined;

  /** 페이지네이션 버튼 값이 NaN·0·음수·마지막 페이지 초과로 새지 않게 가둔다. */
  const clampPage = (value: number): number => {
    if (!Number.isFinite(value)) return currentPage;
    const last = lastPage?.totalPages ?? Number.MAX_SAFE_INTEGER;
    return Math.min(Math.max(Math.trunc(value), 1), Math.max(last, 1));
  };

  /**
   * 레일·상단바의 「내 피드 / 전체 피드」 갈래.
   *
   * ⚠️⚠️ **예전에는 "all" 모드에서만 뜻이 있었다** — 「숏폼·사진첩 탭은 이 갈래를 모른 채
   *    지금처럼 전체를 본다」가 여기 적혀 있었다. **94절에서 뒤집혔다.**
   *    시안이 「누구 것」과 「형식」을 한 패널에 **나란히** 두었고, 나란히 있으면
   *    **곱해진다고 읽힌다.** 「내 홍보물」을 골랐는데 숏폼에서 남의 것이 나오면
   *    화면이 말한 것과 보여주는 것이 다르다.
   * ⚠️ 서버는 처음부터 곱하고 있었다 — `post-server.ts:224` 가 `mine`·`has` 를 한 줄에서
   *    함께 거른다. 막고 있던 것은 이 파일의 두 줄뿐이었다.
   */
  let feedScope: FeedScope = "all";

  /** 검색어와 뒤질 범위. 범위는 SEARCH_FIELDS 의 값 중 하나다. */
  let keyword = "";
  let searchField = "all";
  let fromDate = "";
  let toDate = "";
  let pageSize = POSTS_PER_PAGE;
  let searchTimer = 0;
  /** 진행 중인 요청. 빨리 치면 늦게 온 옛 응답이 새 결과를 덮어쓴다. */
  let inFlight: AbortController | undefined;

  /**
   * 화면에서 고른 날짜(그 지역의 하루)를 실제 시각으로 바꾼다.
   * 날짜 글자를 그대로 서버에 넘기면 시간대가 어긋나, 화면에 8월 31일로 보이는 글이
   * UTC 로는 8월 30일이라 빠지는 일이 생긴다. 끝날은 그날을 포함하도록 하루 뒤 0시를 보낸다.
   */
  const dayStart = (value: string, plusDays = 0): string => {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day + plusDays).toISOString();
  };

  /**
   * 홈 갤러리에서 지목해 온 글. 그 글이 그려질 때만 강조가 켜진다.
   * ⚠️ 다른 어떤 동작(쪽 넘김·검색·개수·갈래·로그인 변화)이든 `load` 가 이것을 끈다 —
   *    지목이 끝난 뒤에도 강조가 남아 「방금 온 글」이 아닌 것을 가리키면 안 된다.
   */
  let highlightId: string | undefined;

  const load = async (page = currentPage, keepHighlight = false): Promise<void> => {
    if (!keepHighlight) highlightId = undefined;
    const target = clampPage(page);
    // 껍데기(제목·검색 상자)는 없을 때만 만든다. 매번 다시 그리면 타이핑이 끊긴다.
    if (!root.querySelector(".feed-results")) renderShell(root, mode, feedScope, searchField, keyword, fromDate, toDate, pageSize);
    const results = root.querySelector<HTMLElement>(".feed-results");
    if (results) {
      // 결과를 비우면 문서가 짧아진다. 그러면 브라우저가 스크롤을 갈 데까지 끌어당겨,
      // 맨 아래에서 개수를 바꾼 사람이 맨 위로 튕겨 나간다. 자리를 잡아 두어 보던 곳에 머물게 한다.
      results.style.minHeight = `${results.offsetHeight}px`;
      results.innerHTML = skeleton(mode);
    }
    inFlight?.abort();
    const controller = new AbortController();
    inFlight = controller;
    try {
      const postPage = await fetchPosts(target, controller.signal, {
        keyword,
        field: searchField,
        from: dayStart(fromDate),
        to: dayStart(toDate, 1),
        has: mode === "all" ? "" : mode,
        limit: pageSize,
        // ⚠️ 모드를 안 본다 — 갈래와 형식은 곱해진다(94절).
        mine: feedScope === "mine",
      });
      currentPage = postPage.page;
      lastPage = postPage;
      // ⚠️ 껍데기는 다시 안 그리므로(타이핑이 끊긴다) 제목 글자만 갈아 끼운다.
      const heading = root.querySelector<HTMLElement>(".feed-head__title");
      if (heading) heading.textContent = feedTitle(mode, feedScope);
      syncDocumentTitle();
      renderPosts(root, postPage, mode, feedScope, keyword, searchField, highlightId);
    } catch (error) {
      // 새 검색이 앞선 요청을 끊은 것은 오류가 아니다. 화면은 새 요청이 채운다.
      if (controller.signal.aborted) return;
      renderError(root, error);
    } finally {
      // 뒤이은 요청이 잡아 둔 자리는 그쪽이 풀게 둔다. 여기서 풀면 그 사이에 화면이 주저앉는다.
      if (results && inFlight === controller) results.style.minHeight = "";
    }
  };

  /**
   * 페이지를 넘겼으면 처음부터 보여준다.
   * 목록이 아니라 구역 맨 위를 잡는다 — 목록에 맞추면 제목과 검색 상자가 위로 잘려 나간다.
   */
  const showFromTop = (): void => {
    root.querySelector(".post-feed")?.scrollIntoView({ block: "start", behavior: "instant" });
  };

  /**
   * 그 글이 **몇 쪽인지**를 서버에게 물어서 안다. 추가 요청 한 건이다.
   *
   * ⚠️⚠️ **이 계산과 홈 갤러리의 「최신 N건」은 같은 가정 위에 있다 —
   *    「서버가 `createdAt` 내림차순으로 준다」.** 하나가 깨지면 둘 다 조용히 어긋난다.
   *    짝은 `home.ts` 의 `pickCards` 이며 거기에도 같은 말이 적혀 있다(79절 · 40절).
   *
   * 원리: `from = 그 글의 시각` 으로 세면 **자기보다 새(같은) 글의 수가 곧 자기 순번**이다
   * (`from` 은 포함 — 실측: 위치 36 → `totalItems` 37 → 쪽 2).
   * ⚠️ 지금 걸린 조건(검색어·기간 끝·갈래·개수)을 **그대로** 두고 `from` 만 바꾼다.
   *    화면이 보여 줄 목록과 같은 조건으로 세어야 순번이 맞는다.
   */
  const pageOf = async (createdAt: string): Promise<number> => {
    const counted = await fetchPosts(1, undefined, {
      keyword,
      field: searchField,
      from: createdAt,
      to: dayStart(toDate, 1),
      has: mode === "all" ? "" : mode,
      limit: 1,
      mine: feedScope === "mine",
    });
    return Math.max(1, Math.ceil(counted.totalItems / pageSize));
  };

  /**
   * 홈 갤러리에서 카드를 누른 것. 그 글이 있는 쪽으로 가서 **찾아 보여 주고 강조**한다.
   *
   * ⚠️ **모달을 열지 않는다** — 시안이 「상세 모달이 아니라 피드 라우트로 이동한다」고
   *    이름 붙여 배제했다(README:226). 피드 카드가 이미 사진·제목·본문·「자세히 보기」를
   *    가지고 있어, 더 볼지는 **그 사람이** 그 단추로 정한다(79절 4).
   * ⚠️ 못 찾으면 **조용히 실패한다** — 강조만 안 켜지고 피드는 정상이다.
   *    그 사이 글이 지워졌거나, 지금 걸린 검색 조건이 그 글을 빼는 경우다.
   */
  const revealPost = async (id: string, createdAt?: string): Promise<void> => {
    highlightId = id;
    let target = currentPage;
    if (createdAt) {
      // 쪽을 못 세도 멈추지 않는다 — 지금 쪽에서 찾아보고, 없으면 강조가 안 켜진다.
      try { target = await pageOf(createdAt); } catch { /* 지금 쪽에 머문다 */ }
    }
    await load(target, true);
    const card = root.querySelector<HTMLElement>('.post-card[data-highlight="true"]');
    if (card) card.scrollIntoView({ block: "center", behavior: "instant" });
    else showFromTop();
  };

  /**
   * 카드는 로그인 정보가 오기 전에 그려진다. 관심 버튼은 로그인한 사람에게만 붙으므로,
   * 로그인 상태가 바뀌면 다시 그려야 버튼이 나타나고 사라진다.
   */
  window.addEventListener("promhub:auth-changed", () => {
    // 내 피드를 보던 중 로그아웃하면 다음 새로고침·페이지 넘김에서 401로 걸린다.
    // 로그인이 필요 없는 전체 피드로 미리 되돌린다.
    // ⚠️ 모드를 안 본다 — 이제 세 화면 다 갈래를 쓴다(94절).
    if (feedScope === "mine" && !getCurrentUser()) {
      feedScope = "all";
      void load(1);
      return;
    }
    if (lastPage) renderPosts(root, lastPage, mode, feedScope, keyword, searchField);
  });

  /**
   * 레일·상단바가 「내 피드 / 전체 피드」를 고르면 쏘는 신호.
   * ⚠️ **세 모드가 다 듣는다**(94절) — 예전에는 "all" 만 들어서, 숏폼·사진첩으로 옮기면
   *    갈래가 조용히 풀렸다. 셋이 같은 신호를 들어야 **갈래가 화면을 건너 따라간다.**
   * ⚠️ 보이지 않는 화면도 다시 불러온다. 값이 어긋난 채 나중에 보이는 것보다 낫다 —
   *    `load` 가 이전 요청을 `abort` 하므로 겹쳐도 마지막 것만 남는다.
   */
  window.addEventListener("promhub:feed-scope-selected", (event) => {
    const scope = (event as CustomEvent<{ scope?: unknown }>).detail?.scope;
    if ((scope !== "mine" && scope !== "all") || scope === feedScope) return;
    feedScope = scope;
    window.clearTimeout(searchTimer);
    void load(1);
  });

  // 글자마다 서버를 부르지 않고 잠깐 모았다 보낸다. 사진첩 검색과 같은 방식이다.
  const onKeywordChanged = (target: HTMLInputElement, immediate: boolean): void => {
    keyword = target.value.trim();
    // 결과를 기다리지 않고 바로 보인다. 지울 것이 있는데 지우는 단추가 늦게 뜨면 어색하다.
    const wipe = root.querySelector<HTMLElement>("[data-keyword-clear]");
    if (wipe) wipe.hidden = !keyword;
    window.clearTimeout(searchTimer);
    if (immediate) void load(1);
    else searchTimer = window.setTimeout(() => void load(1), 300);
  };

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("feed-search__input")) return;
    onKeywordChanged(target, false);
  });

  // 엔터·Esc 가 보내는 이벤트(브라우저가 그리는 ✕ 는 CSS 로 감춰 우리 것을 쓴다).
  // 뜻이 분명한 동작이라 기다리지 않고 바로 찾는다.
  root.addEventListener("search", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("feed-search__input")) return;
    onKeywordChanged(target, true);
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.classList.contains("feed-search__size-select")) {
      // 한 페이지 개수가 바뀌면 지금 페이지 번호는 뜻이 달라진다. 첫 페이지부터 다시 본다.
      pageSize = Number(target.value) || POSTS_PER_PAGE;
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }

    if (target instanceof HTMLSelectElement && target.classList.contains("feed-search__field")) {
      searchField = target.value;
      // 범위를 바꾸는 것은 뜻이 분명한 동작이라 기다리지 않고 바로 찾는다.
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }
    if (!(target instanceof HTMLInputElement)) return;
    const fromBox = root.querySelector<HTMLInputElement>(".feed-search__from");
    const toBox = root.querySelector<HTMLInputElement>(".feed-search__to");
    if (!fromBox || !toBox) return;

    if (target === fromBox) {
      fromDate = target.value;
      // 끝날이 시작날보다 앞이면 뒤집힌 기간이 된다. 끝날을 시작날에 맞춰 끌어올린다.
      if (toDate && fromDate && toDate < fromDate) {
        toDate = fromDate;
        toBox.value = fromDate;
      }
    } else if (target === toBox) {
      toDate = target.value;
      if (fromDate && toDate && toDate < fromDate) {
        fromDate = toDate;
        fromBox.value = toDate;
      }
    } else {
      return;
    }

    // 달력에서 애초에 못 고르게 막는다. 고친 뒤에 알리는 것보다 낫다.
    toBox.min = fromDate;
    fromBox.max = toDate;

    window.clearTimeout(searchTimer);
    void load(1);
  });

  // 엔터로 새로고침하며 화면이 다시 뜨는 것을 막는다.
  root.addEventListener("submit", (event) => {
    if ((event.target as HTMLElement).classList.contains("feed-search")) {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      void load(1);
    }
  });

  /**
   * ⚠️ 카드가 `role="button"` 이 됐으므로 **Enter·Space 로도 열려야 한다**(94절).
   *    네이티브 `<button>` 이 공짜로 주던 것을 직접 준다. Space 는 스크롤을 막는다.
   * ⚠️ 카드 안의 글자를 고르려고 누른 것과는 다르다 — 키보드는 포커스가 카드에 있을 때만 온다.
   */
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const card = target?.closest<HTMLElement>('.post-card[role="button"]');
    if (!card) return;
    const post = lastPage?.posts.find((item) => item.id === card.dataset.postId);
    if (!post) return;
    event.preventDefault();
    openPostDialog(post);
  });

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    if (target.closest("[data-keyword-clear]")) {
      keyword = "";
      const box = root.querySelector<HTMLInputElement>(".feed-search__input");
      if (box) {
        box.value = "";
        box.focus();
      }
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }

    if (target.closest("[data-search-clear]")) {
      fromDate = "";
      toDate = "";
      for (const box of root.querySelectorAll<HTMLInputElement>(".feed-search__from, .feed-search__to")) {
        box.value = "";
        box.removeAttribute("min");
        box.removeAttribute("max");
      }
      window.clearTimeout(searchTimer);
      void load(1);
      return;
    }

    if (target.closest(".refresh-button")) {
      void load();
      return;
    }

    // <html>에도 data-screen이 붙어 있어 selector를 button으로 좁힌다. 안 그러면 모든 클릭이 여기서 끝난다.
    const screen = target.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
      return;
    }

    const page = target.closest<HTMLElement>("[data-page]")?.dataset.page;
    if (page) {
      // 넘김 단추는 맨 아래에 있어, 그대로 두면 새 페이지의 마지막 카드부터 보게 된다.
      void load(Number(page)).then(showFromTop);
      return;
    }

    /**
     * ⚠️⚠️ **글자를 고르는 중이면 안 연다** — 94절.
     *    카드 전체가 클릭 대상이 되면서(시안 `README:212`) 본문 위 드래그가 **클릭으로도** 들어온다.
     *    실측: 본문을 끌면 **고른 글자가 사라지고 모달이 열렸다.**
     * ⚠️ 예전 주석이 「본문은 텍스트 선택을 위해 클릭 대상에서 뺀다」고 적어 둔 판단을
     *    시안이 모르고 지웠다. **그 판단은 여전히 옳다** — 본문에 주소·이름이 들어 있다.
     * ⚠️ 다만 본문을 통째로 빼지는 않는다. 그러면 시안의 「카드 전체 클릭」이 깨진다.
     *    **고른 글자가 있을 때만** 비켜 준다 — 그냥 누르면 선택이 비므로 평소처럼 열린다.
     */
    if (String(window.getSelection() ?? "").trim()) return;
    const postId = target.closest<HTMLElement>("[data-post-id]")?.dataset.postId;
    const post = lastPage?.posts.find((item) => item.id === postId);
    if (post) openPostDialog(post);
  });

  window.addEventListener("promhub:post-saved", () => void load(1));

  /**
   * ⚠️ 화면을 다시 열 때도 문서 제목을 맞춘다 — 94절.
   *    `load()` 는 화면을 옮긴다고 다시 돌지 않으므로(그래야 요청이 안 는다)
   *    제목만 따로 맞춰 준다. 안 그러면 되돌아왔을 때 `main.ts` 가 쓴
   *    갈래 없는 제목(「홍보물 피드」)이 그대로 남는다.
   * ⚠️ `queueMicrotask` 로 미룬다 — `main.ts` 가 `data-screen` 과 제목을 쓰는 것이
   *    먼저 끝나야 우리가 덮어쓸 수 있다. 등록 순서에 기대지 않는다.
   */
  window.addEventListener("promhub:navigate", () => queueMicrotask(syncDocumentTitle));

  /**
   * 홈 갤러리가 지목한 글. 홈이 `navigate → feed` 와 함께 쏜다.
   *
   * ⚠️ `promhub:navigate` 는 `screen` 만 읽으므로(`main.ts:574`) 글을 실을 수 없다.
   *    라우팅을 안 건드리려고 **별도 이벤트**를 판다 — `promhub:feed-scope-selected` 와 같은 꼴이다.
   * ⚠️⚠️ **`mountPostFeed` 는 셋이 걸려 있다**(홍보물 피드 · 숏폼 · 사진첩 — `main.ts:852-856`).
   *    가리지 않으면 셋이 다 응답해 **엉뚱한 화면이 요청을 쏘고 스크롤을 옮긴다.**
   *    홈이 보내는 곳은 `data-screen="feed"`, 곧 "all" 하나다.
   */
  window.addEventListener("promhub:open-post", (event) => {
    if (mode !== "all") return;
    const { id, createdAt } = (event as CustomEvent<{ id?: string; createdAt?: string }>).detail ?? {};
    if (!id) return;
    void revealPost(id, createdAt);
  });

  void load();
}
