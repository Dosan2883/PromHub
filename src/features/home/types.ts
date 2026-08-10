export type HomeCardIcon = "plus" | "grid" | "bars" | "ring";

/** 카드 파스텔 톤. 배경·아이콘 원·번호 색이 한 세트로 묶인다. */
export type HomeCardTone = "violet" | "pink" | "mint" | "amber";

export type HomeCardStatus = "ready" | "preparing";

/** 홈에서 이동할 수 있는 화면. feature 간 직접 import를 피하기 위해 여기에 다시 선언한다. */
export type HomeTarget = "studio" | "feed";

/** 카드 하단에 붙는 시각 요소. 카드마다 형태가 달라 유니온으로 구분한다. */
export type HomeCardFoot =
  | { kind: "tags"; tags: string[] }
  | { kind: "swatches" }
  | { kind: "chart" }
  | { kind: "label"; text: string };

export type HomeCard = {
  id: string;
  /** 카드 좌측 상단 번호. 주력 카드는 "01 · 주력"처럼 라벨이 붙는다. */
  index: string;
  title: string;
  description: string;
  status: HomeCardStatus;
  icon: HomeCardIcon;
  tone: HomeCardTone;
  /** 주력 기능이면 배경을 채우고 번호를 포인트 색으로 표시한다. */
  primary: boolean;
  /** status가 "ready"인 카드만 이동 대상을 가진다. */
  screen?: HomeTarget;
  foot: HomeCardFoot;
};

/**
 * 제작 흐름 단계. 지금은 히어로의 워크플로 박스가 쓰지만,
 * 이후 히어로 아래에 단계별 데모 영상 섹션을 붙일 때 같은 데이터를 그대로 재사용한다.
 */
export type WorkflowStep = {
  id: string;
  /** 표시용 번호. "01" 형태. */
  index: string;
  name: string;
  description: string;
  /** 확장 섹션에서 쓸 데모 영상. 아직 준비되지 않아 비워 둔다. */
  demoUrl?: string;
  demoAlt?: string;
};

export type HomeMockupId = "feed" | "short" | "blog";

/**
 * 히어로에 놓이는 생성 결과 목업.
 * 지금은 전부 더미 값이며, 한국관광공사 관광사진 API를 붙이면 이 객체만 실제 데이터로 교체한다.
 */
export type HomeMockup = {
  id: HomeMockupId;
  imageUrl: string;
  imageAlt: string;
  /** 좌상단 모노 라벨. 예: "GANGNEUNG · 1/6", "BLOG COVER · 1200×630" */
  label: string;
  /** 우상단 규격 배지. 인스타그램 목업만 사용한다. */
  spec?: string;
  /** 줄바꿈 단위로 나눈 제목. */
  headline: string[];
  /** 제목 아래(피드) 또는 우측(블로그)에 붙는 보조 문구. */
  sub?: string;
  captionName: string;
  ratio: string;
  /** 캡션 우측 출처 표기. */
  source?: string;
  /** 숏폼 상단 진행 바 개수. */
  progress?: number;
};
