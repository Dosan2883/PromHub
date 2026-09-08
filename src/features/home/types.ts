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
  /** 오른쪽(또는 왼쪽) 시각의 종류. */
  visual: "form" | "shot" | "deploy";
  /**
   * 02·03 의 실제 화면 캡처.
   * ⚠️ 없으면 그라데이션 면만 그린다 — 캡처가 나중에 들어와도 이 파일 두 줄로 끝난다.
   *    없는 파일을 미리 import 해 두면 빌드가 깨지므로 자리표시자가 기본값이다(75절).
   */
  shot?: { src: string; alt: string };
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

/** "홍보물 둘러보기" 캐러셀에 흐르는 사진 한 장. */
export type HomeBrowsePhoto = {
  id: string;
  src: string;
  alt: string;
  title: string;
  tag: string;
};
