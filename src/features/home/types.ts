/** 파스텔 톤. 배경·아이콘·강조색이 한 세트로 묶인다. */
export type HomeCardTone = "violet" | "pink" | "mint" | "amber";

/** 홈에서 이동할 수 있는 화면. feature 간 직접 import를 피하기 위해 여기에 다시 선언한다. */
export type HomeTarget = "studio" | "feed" | "gallery" | "dashboard";

/**
 * promhub:auth-changed가 실어 보내는 값. auth feature의 User를 직접 import하지 않고
 * 홈이 실제로 보는 것만 다시 선언한다 — 역할과 소속 지자체다.
 * null이면 로그인하지 않은 상태다.
 *
 * ⚠️ province·district 는 히어로 사진을 소속 지자체로 걸기 위해 73절에서 늘렸다.
 *    사진첩(GalleryAuthDetail)이 같은 셋을 보는 것과 같은 이유다.
 */
export type HomeAuthDetail = { user?: { role?: string; province?: string; district?: string } | null };

/**
 * 제작 흐름 단계. "홍보물 제작하기" 섹션의 01~04 블록 하나.
 *
 * ⚠️ tone 은 HomeCardTone 을 안 쓴다 — 그쪽은 파스텔 카드 넷(violet·pink·mint·amber)이고
 *    여기는 시안이 정한 번호·라인 색 셋(보라·하늘·분홍)이다. 뜻이 달라 묶지 않는다.
 */
export type WorkflowStep = {
  id: string;
  /** 표시용 번호. "01" 형태. */
  index: string;
  /** 짧은 이름. 제목으로 쓴다. */
  name: string;
  description: string;
  tone: "violet" | "sky" | "rose";
  /**
   * 오른쪽(또는 왼쪽) 시각의 종류.
   *
   * ⚠️ 02·03 이 `"shot"` 하나였는데 **셋으로 갈렸다** — 자리표시자 면 하나를 나눠 쓰던 때의 이름이고,
   *    이제는 02·03·04 가 **각자 다른 다이어그램**이다(82절).
   * ⚠️ `shot?: { src; alt }` 를 뺐다 — **캡처를 안 쓴다.** 조각이 SVG·CSS 로만 그린다.
   */
  visual: "form" | "generate" | "review" | "deploy";
};

/** "1개 주제 → 3개 형식" 섹션의 카드 한 장. */
export type HomeFormat = {
  id: string;
  tone: HomeCardTone;
  icon: "text" | "image" | "play";
  title: string;
  description: string;
};

/**
 * FAQ 한 문항.
 * ⚠️ **문구가 임시다** — 시안 것을 그대로 옮겼고 특히 「평균 2분 안에」는 근거를 못 찾았다.
 *    76절 「나중에 고칠 것」.
 */
export type HomeFaq = { id: string; question: string; answer: string };

/**
 * "홍보물 둘러보기" 형식 탭 셋. 비율·해상도 문자열이 여기서 갈린다.
 * ⚠️ 시안이 정한 셋이며 기본 선택은 card-news 다(README:222).
 */
export type HomeGalleryFormat = "text" | "card-news" | "short-form";

/**
 * "홍보물 둘러보기" 캐러셀의 카드 한 장. `/api/posts` 응답에서 뽑아 만든다.
 *
 * ⚠️ **더미가 아니다** — 전부 실제 저장된 홍보물이다. 모자라면 모자란 대로 둔다(79절).
 */
export type HomeGalleryCard = {
  id: string;
  title: string;
  /**
   * 썸네일.
   * ⚠️ **문구 형식은 언제나 undefined 다** — 그 글은 사진을 가진 적이 없고,
   *    관광 사진을 빌려 얹으면 「그 글의 사진」으로 읽힌다. 그것이 거짓말이다(79절 2).
   *    숏폼은 반대다 — `cardNewsImageUrls[0]` 은 **그 글 자신이 만든 컷**이라 빌린 것이 아니다.
   */
  thumbnailUrl?: string;
  /** 그림 없는 카드에 적을 본문 발췌. */
  excerpt: string;
  /** 캡션 왼쪽. 작성자 → 지역 → 둘 다 없으면 undefined(자리를 비운다). */
  byline?: string;
  /**
   * 피드에서 이 글을 찾을 때 쓰는 시각.
   * ⚠️ 「서버가 createdAt 내림차순으로 준다」는 가정 위에 있다 — `post-feed.ts` 의 쪽 계산과 짝이다.
   */
  createdAt: string;
};
