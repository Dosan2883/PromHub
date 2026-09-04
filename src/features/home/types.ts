/** 파스텔 톤. 배경·아이콘·강조색이 한 세트로 묶인다. */
export type HomeCardTone = "violet" | "pink" | "mint" | "amber";

/** 홈에서 이동할 수 있는 화면. feature 간 직접 import를 피하기 위해 여기에 다시 선언한다. */
export type HomeTarget = "studio" | "feed" | "gallery" | "dashboard";

/**
 * promhub:auth-changed가 실어 보내는 값. auth feature의 User를 직접 import하지 않고
 * 홈이 실제로 보는 것(역할 하나)만 다시 선언한다.
 * null이면 로그인하지 않은 상태다.
 */
export type HomeAuthDetail = { user?: { role?: string } | null };

/**
 * 제작 흐름 단계. "홍보물 제작하기" 섹션의 4단계 목록에 쓰인다.
 */
export type WorkflowStep = {
  id: string;
  /** 표시용 번호. "01" 형태. */
  index: string;
  name: string;
  description: string;
};

/** "1개 주제 → 3개 형식" 섹션의 카드 한 장. */
export type HomeFormat = {
  id: string;
  tone: HomeCardTone;
  icon: "text" | "image" | "play";
  title: string;
  description: string;
};

/** "홍보물 둘러보기" 캐러셀에 흐르는 사진 한 장. */
export type HomeBrowsePhoto = {
  id: string;
  src: string;
  alt: string;
  title: string;
  tag: string;
};
