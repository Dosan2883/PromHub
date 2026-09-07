export type Photo = {
  id: string;
  title: string;
  /** 표시용 지역 문자열. "강원 인제"처럼 시도와 시군구가 함께 온다. */
  region: string;
  imageUrl: string;
  /**
   * 원본 픽셀 크기. 정렬된 행 배치는 가로세로비가 있어야 계산할 수 있다.
   * 관광공사 API가 크기를 주지 않을 가능성이 있어 옵셔널로 두고,
   * 없으면 이미지를 먼저 읽어 naturalWidth / naturalHeight로 채운다.
   */
  width?: number;
  height?: number;
  photographer?: string;
};

/**
 * promhub:auth-changed가 실어 보내는 값. auth feature의 User를 직접 import하지 않고
 * 사진첩이 실제로 보는 것(역할과 소속 지자체)만 다시 선언한다. null이면 로그인하지 않은 상태다.
 */
export type GalleryAuthDetail = {
  user?: { id?: string; role?: string; province?: string; district?: string } | null;
};

export type StudioPhotoSelection = {
  title: string;
  region: string;
  imageUrl: string;
  provider: string;
};

export type PhotoPage = {
  photos: Photo[];
  page: number;
  totalPages: number;
  totalItems: number;
};

export type AudioGuide = {
  id: string;
  attractionId: string;
  title: string;
  audioTitle: string;
  script: string;
  playTime?: string;
  audioUrl: string;
  imageUrl?: string;
  language: string;
};

export type AudioGuidePage = {
  audioGuides: AudioGuide[];
  page: number;
  totalPages: number;
  totalItems: number;
};

export type TourismPlaceDetail = {
  contentId: string;
  contentTypeId: string;
  title: string;
  address: string;
  overview: string;
  latitude?: number;
  longitude?: number;
  telephone?: string;
  homepageUrl?: string;
  facts: Array<{ label: string; value: string }>;
};

export type TourismPlaceResponse = { place: TourismPlaceDetail | null };

export type TourismPhotoStatus = {
  status: "available" | "missing" | "error";
  statusCode?: number;
};

export type TourismDataConfig = {
  photo: { provider: string; ready: boolean };
  audio: { provider: string; ready: boolean };
  place?: { provider: string; ready: boolean };
  map?: { provider: string; ready: boolean; ncpKeyId?: string };
};
