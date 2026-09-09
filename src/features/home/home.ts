import heroCardNews from "../../assets/hero-cardnews.jpg";
// 랜딩·상단바와 같은 로고 마크를 쓴다. 04 배포 다이어그램이 세 번째 자리다(40절) — 75절.
// brandMarkSmall 은 푸터 16×18 전용 — 도형이 다르지만 P 는 같은 상수에서 온다(76절).
import { brandMark, brandMarkSmall } from "../brand/brand-mark";
// 랜딩과 같은 슬라이드 모듈·같은 지역 매핑을 쓴다. 두 벌이 되면 갈라진다(40절) — 73절.
import { homeRegionFilter, regionSearchTerm } from "../gallery/region-data";
import { startPhotoSlides } from "../landing/photo-slides";
import type { HomeAuthDetail, HomeBrowsePhoto, HomeFaq, HomeFormat, WorkflowStep } from "./types";

/**
 * 히어로와 캐러셀에 쓰는 사진.
 * heroCardNews는 관광공사 사진(고창 병바위)을 소재로 PromHub에서 만든 카드뉴스라 실제 자산이다.
 * shortStreet는 아직 Unsplash 임시 이미지이며, 실제 생성된 홍보물이 쌓이면
 * 캐러셀 목록을 그 게시물 API 응답으로 교체한다.
 */
const shortStreet = "https://images.unsplash.com/photo-1533050487297-09b450131914?auto=format&fit=crop&w=900&q=80";

/**
 * 제작 흐름 01~04. 시안 D 의 문구를 그대로 쓴다(`home.reference.html:162-264`).
 *
 * ⚠️ 02·03 의 `shot` 이 비어 있다 — 실제 작업 화면 캡처가 들어올 자리다.
 *    없으면 그라데이션 면만 그린다. 캡처가 오면 **import 한 줄 + shot 한 줄**이면 끝난다(75절).
 */
const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: "brief", index: "01", name: "주제 입력", tone: "violet", visual: "form",
    description: "축제명이나 관광지 이름을 입력하고, 읽는 사람과 올릴 채널, 말투와 목표까지 함께 설정하면 그에 딱 맞는 초안이 만들어집니다",
  },
  { id: "generate", index: "02", name: "생성", tone: "sky", visual: "shot", description: "문구·카드뉴스·숏폼이 동시에 만들어집니다" },
  { id: "review", index: "03", name: "검수", tone: "rose", visual: "shot", description: "담당자가 수정하고 승인합니다" },
  { id: "publish", index: "04", name: "배포", tone: "violet", visual: "deploy", description: "여러 채널로 한 번에 내보냅니다" },
];

/**
 * 04 배포 다이어그램의 채널 넷.
 * ⚠️ 시안은 브랜드 마크를 근사한 SVG 를 쓰라고 하면서 스스로 「공식 애셋으로 교체」라 적었다.
 *    우리에겐 공식 애셋이 없고, 저장소는 이미 네 곳에서 **글자 표식**(IG·YT·FB·X)을 쓴다
 *    (`leaderboard-metrics.ts:29` `PLATFORM_MARKS`). 그것을 그대로 따른다 — 75절 「시안을 안 따른 자리」.
 * ⚠️ 위치는 시안이 준 퍼센트에서 원 반지름을 뺀 값이다(README:206). CSS 가 맡는다.
 */
const DEPLOY_NODES = [
  { platform: "instagram", mark: "IG", label: "인스타그램" },
  { platform: "youtube", mark: "YT", label: "유튜브" },
  { platform: "facebook", mark: "FB", label: "페이스북" },
  { platform: "x", mark: "X", label: "X" },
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
    description: "실제 한국관광공사 사진을 기반으로 1080×1080 정사각형 카드뉴스 이미지를 즉시 생성합니다.",
  },
  {
    id: "short-form",
    tone: "mint",
    icon: "play",
    title: "완성도 높은<br>9:16 숏폼 영상",
    // ⚠️ 「15초」가 아니다 — 5초/장 · 최소 3장 · 최대 5장이라 15~25초다(69절 19).
    //    v2E 시안은 아직 「15초」로 남아 있다 — 시안이 틀린 자리다(75절).
    description: "카드뉴스와 AI 대본을 이어 15~25초 분량의 9:16 숏폼 영상까지 자동으로 완성합니다.",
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
    answer: "검수 단계에서 문구, 해시태그, 카드뉴스 문안을 모두 수정할 수 있습니다. 담당자가 승인하기 전에는 어떤 채널로도 배포되지 않습니다.",
  },
  {
    id: "channel",
    question: "어떤 채널로 바로 배포되나요?",
    answer: "인스타그램, 유튜브, 페이스북, X를 지원하며 계정을 한 번 연결하면 이후에는 채널을 선택해 한 번에 내보낼 수 있습니다.",
  },
  {
    id: "video",
    question: "숏폼 영상은 얼마나 걸리나요?",
    answer: "카드뉴스 생성 후 대본과 자막, 음성을 이어 붙여 15~25초 분량 영상을 평균 2분 안에 완성합니다.",
  },
];

const BROWSE_PHOTOS: HomeBrowsePhoto[] = [
  { id: "feed", src: heroCardNews, alt: "고창 병바위와 그 아래 한옥 정자", title: "고창의 숨겨진 보물, 병바위", tag: "카드뉴스" },
  { id: "short", src: shortStreet, alt: "해 질 무렵의 거리", title: "해 지는 순간의 야시장", tag: "숏폼" },
];

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

/**
 * 섹션 배지. 시안은 세 섹션(WORKFLOW · GALLERY · ANALYTICS)이 같은 알약에 아이콘만 갈아 낀다.
 * ⚠️ 지금은 D 것 하나만 만든다 — E·F 를 지을 때 여기에 아이콘을 더한다.
 * 아이콘은 「하나가 둘로 갈라지는 선」이다(README:197).
 */
function workflowBadge(): string {
  return `
          <p class="home-badge">
            <svg class="home-badge__icon" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
              <path d="M5.2 7 8.8 3.4M5.2 7l3.6 3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <circle cx="2.6" cy="7" r="2.6" fill="currentColor"/>
              <circle cx="11.4" cy="3.4" r="2.6" fill="currentColor"/>
              <circle cx="11.4" cy="10.6" r="2.6" fill="currentColor"/>
            </svg>WORKFLOW
          </p>`;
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

  if (step.visual === "deploy") {
    const nodes = DEPLOY_NODES.map((node) => `
              <span class="home-deploy__node" data-platform="${node.platform}">${node.mark}</span>`).join("");
    return `
            <div class="home-step__visual home-step__deploy" aria-hidden="true">
              <span class="home-deploy__core">${brandMark("home-deploy__mark")}
                <span class="home-deploy__name">Prom<span class="home-deploy__name-hub">Hub</span></span>
              </span>${nodes}
            </div>`;
  }

  // 02·03 — 실제 작업 화면 캡처가 들어올 자리.
  // ⚠️ 시안의 「실제 화면으로 교체 예정」 라벨은 안 넣는다 — 그대로 나가면 미완성으로 읽힌다(75절).
  if (step.shot) {
    return `
            <div class="home-step__visual home-step__shot home-step__shot--${escapeHtml(step.id)}">
              <img class="home-step__image" src="${escapeHtml(step.shot.src)}" alt="${escapeHtml(step.shot.alt)}" loading="lazy" decoding="async" />
            </div>`;
  }
  return `
            <div class="home-step__visual home-step__shot home-step__shot--${escapeHtml(step.id)}" aria-hidden="true"></div>`;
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

const STORY_DURATION_MS = 3_000;

/** 상단 세그먼트 바. react-native-story-carousel의 진행바를 그대로 본떴다 — 스토리마다 칸 하나. */
function storySegments(): string {
  return BROWSE_PHOTOS.map(() => `
          <span class="home-story__segment"><span class="home-story__fill" data-story-fill></span></span>`).join("");
}

/** 스토리 아래 캡슐형 페이지 인디케이터. 활성 점만 길쭉한 알약 모양으로 늘어난다. */
function storyDots(): string {
  return BROWSE_PHOTOS.map((_, index) => `
          <span class="home-story-dots__dot" data-story-dot="${index}"></span>`).join("");
}

/**
 * react-native-story-carousel과 같은 동작을 순수 DOM으로 구현한다:
 * 한 번에 스토리 하나만 보여 주고, 그 스토리의 진행바가 다 채워지면 다음으로 넘어간다.
 * duration이 지나면 자동 재생, 마지막 다음은 첫 스토리로 돌아간다.
 */
function startBrowseStory(root: HTMLElement): void {
  const story = root.querySelector<HTMLElement>("[data-story]");
  const image = root.querySelector<HTMLImageElement>("[data-story-image]");
  const title = root.querySelector<HTMLElement>("[data-story-title]");
  const tag = root.querySelector<HTMLElement>("[data-story-tag]");
  const fills = Array.from(root.querySelectorAll<HTMLElement>("[data-story-fill]"));
  const dots = Array.from(root.querySelectorAll<HTMLElement>("[data-story-dot]"));
  if (!story || !image || !title || !tag || fills.length !== BROWSE_PHOTOS.length || fills.length === 0) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onHome = (): boolean => document.documentElement.dataset.screen === "home";
  let timer: number | undefined;
  let current = 0;

  const setFill = (index: number, width: "0%" | "100%", animated: boolean): void => {
    const fill = fills[index];
    fill.style.transition = animated ? `width ${STORY_DURATION_MS}ms linear` : "none";
    fill.style.width = width;
  };

  const activate = (index: number): void => {
    current = index;
    const photo = BROWSE_PHOTOS[index];
    image.src = photo.src;
    image.alt = photo.alt;
    title.textContent = photo.title;
    tag.textContent = photo.tag;

    fills.forEach((_, segmentIndex) => {
      if (segmentIndex < index) setFill(segmentIndex, "100%", false);
      else setFill(segmentIndex, "0%", false);
    });
    dots.forEach((dot, dotIndex) => { dot.classList.toggle("home-story-dots__dot--active", dotIndex === index); });

    if (reduceMotion) {
      setFill(index, "100%", false);
    } else {
      // 리플로우를 강제해 "0%"가 실제로 적용된 뒤에 "100%"로 트랜지션을 건다.
      void fills[index].offsetWidth;
      setFill(index, "100%", true);
    }

    window.clearTimeout(timer);
    // 홈을 떠난 뒤에는 예약하지 않는다 — 아래 navigate 리스너와 짝이다.
    if (onHome()) timer = window.setTimeout(() => activate((index + 1) % BROWSE_PHOTOS.length), STORY_DURATION_MS);
  };

  activate(0);

  /**
   * ⚠️ 원래 이 정리가 없어 홈을 떠난 뒤에도 3초마다 영원히 돌았다 — 73절.
   * 히어로 슬라이드는 「떠나면 멈춘다」를 통과 기준으로 세웠는데(72절) 같은 화면에
   * 안 멈추는 타이머가 남아 있으면 그 기준이 어긋난다. 그래서 여기서 함께 고친다.
   *
   * ⚠️ 이 섹션 자체(스토리 캐러셀)는 시안 E(형식 탭 + 캐러셀)가 들어올 자리라 그때 갈린다.
   *    지금은 **타이머 누수만** 막는다 — E 의 범위를 앞당기지 않는다.
   *
   * navigate 는 요청일 뿐이고 main.ts 가 다른 화면으로 돌릴 수 있어 한 박자 뒤에 확인한다.
   */
  window.addEventListener("promhub:navigate", () => {
    queueMicrotask(() => {
      if (onHome()) {
        if (timer === undefined) activate(current);
      } else {
        window.clearTimeout(timer);
        timer = undefined;
      }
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
          <h1 class="home-hero__title" id="home-title">하나의 주제로<br>모든 채널을 채우다</h1>
          <p class="home-hero__lead">한국관광공사 관광 데이터를 기반으로 축제와 관광지 홍보물을 자동으로 만듭니다. 문구부터 카드뉴스, 숏폼까지 한 번에.</p>
          <div class="home-hero__actions">
            <button class="home-hero__cta home-hero__cta--primary" type="button" data-screen="studio">홍보물 만들기</button>
            <button class="home-hero__cta home-hero__cta--secondary" type="button" data-screen="deck">워크스페이스 열기</button>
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
        <div class="home-generate__intro">${workflowBadge()}
          <h2 class="home-generate__title" id="home-generate-title">홍보물 제작하기</h2>
          <p class="home-generate__lead">축제나 관광지 이름만 입력하면 채널별 규격에 맞춘 문구·카드뉴스·숏폼 초안이 한 번에 완성됩니다. 검수 후 바로 배포하세요.</p>
        </div>
        <ol class="home-steps">${steps()}
        </ol>
        <!-- 카드 셋은 시안에서 이 구역 안에 있다. 제 이름을 잃지 않게 안쪽 section 으로 둔다. -->
        <section class="home-formats" aria-label="한 번에 만들어지는 세 가지 형식">
          <div class="home-formats__grid">${FORMATS.map((format, index) => formatCard(format, index)).join("")}
          </div>
        </section>
      </section>

      <section class="home-browse home__band" aria-labelledby="home-browse-title">
        <h2 class="home-browse__title" id="home-browse-title">홍보물 둘러보기</h2>
        <button class="home-story" type="button" data-screen="feed" data-story aria-label="피드에서 모두 보기">
          <span class="home-story__progress">${storySegments()}
          </span>
          <img class="home-story__image" data-story-image src="" alt="" />
          <span class="home-story__scrim" aria-hidden="true"></span>
          <span class="home-story__caption">
            <span class="home-story__caption-title" data-story-title></span>
            <span class="home-story__caption-tag" data-story-tag></span>
          </span>
        </button>
        <span class="home-story-dots" data-story-dots role="presentation">${storyDots()}
        </span>
        <button class="home-browse__more" type="button" data-screen="feed">피드에서 모두 보기</button>
      </section>

      <section class="home-performance home__band" data-performance-section hidden>
        <button class="feature-card feature-card--mint home-performance__card" type="button" data-screen="dashboard">
          <span class="feature-card__head">
            <span class="feature-card__index">성과 대시보드</span>
            <span class="feature-card__arrow" aria-hidden="true">→</span>
          </span>
          <span class="feature-card__title">채널별 성과를 한눈에</span>
          <span class="feature-card__description">연결한 채널의 노출·좋아요·팔로워 추이를 날짜별로 모아 봅니다.</span>
          <span class="feature-card__foot">
            <span class="feature-card__chart" aria-hidden="true">
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
              <span class="feature-card__bar"></span>
            </span>
            <span class="home-performance__more">더보기 →</span>
          </span>
        </button>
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
  startBrowseStory(root);
  startFaq(root);
}
