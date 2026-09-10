export type TourismPhoto = {
  id: string;
  title: string;
  region: string;
  imageUrl: string;
  photographer?: string;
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

export type TourismDataPage<T> = {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
};
