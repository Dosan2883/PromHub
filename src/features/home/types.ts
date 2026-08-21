export type HomeCardIcon = "plus" | "grid" | "bars" | "ring";

/** 카드 파스텔 톤. 배경·아이콘 원·번호 색이 한 세트로 묶인다. */
export type HomeCardTone = "violet" | "pink" | "mint" | "amber";

export type HomeCardStatus = "ready" | "preparing";

/** 홈에서 이동할 수 있는 화면. feature 간 직접 import를 피하기 위해 여기에 다시 선언한다. */
export type HomeTarget = "studio" | "feed" | "gallery" | "dashboard";

/** 대시보드 feature의 값을 다시 선언한 요약본. promhub:dashboard-stats 이벤트로만 전달받는다. */
export type HomeDashboardSummary = {
  totalViews: number;
  averageEngagementRate: number;
  trend: { label: string; views: number }[];
};

/** 피드 게시물의 홈 미리보기용 최소 필드. post-feed/types.ts의 Post를 다시 선언한다. */
export type HomePost = {
  id: string;
  title: string;
  author: string;
  createdAt: string;
  cardNewsImageUrl?: string;
};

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
  /** true면 로그인 여부에 따라 status가 실행 중에 ready ⇄ preparing으로 바뀐다. */
  authGated?: boolean;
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

/** 사진을 쓰는 목업. 관광공사 관광사진 API로 교체할 대상이다. */
export type HomePhotoId = "feed" | "short";

export type HomeMockupId = HomePhotoId | "text";

type HomeMockupBase = {
  id: HomeMockupId;
  /** 좌상단 모노 라벨. 지금은 목업용 더미이고 나중에 실제 데이터로 교체한다. */
  label: string;
  captionName: string;
  ratio: string;
};

export type HomePhotoMockup = HomeMockupBase & {
  kind: "photo";
  id: HomePhotoId;
  imageUrl: string;
  imageAlt: string;
  /** 우상단 규격 배지. 인스타그램 목업만 사용한다. */
  spec?: string;
  headline: string[];
  sub?: string;
  /** 캡션 우측 출처 표기. */
  source?: string;
  /** 숏폼 상단 진행 바 개수. */
  progress?: number;
};

/** 생성된 문구를 그대로 보여 주는 카드. 사진이 아니라 텍스트로 구성된다. */
export type HomeTextMockup = HomeMockupBase & {
  kind: "text";
  id: "text";
  /** 우상단 언어 배지. */
  badge: string;
  /** 본문. 라벨 뒤의 글자 수는 이 값의 길이에서 자동으로 계산된다. */
  body: string;
  tags: { label: string; tone: HomeCardTone }[];
};

export type HomeMockup = HomePhotoMockup | HomeTextMockup;
