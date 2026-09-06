/** 계정은 홍보물을 만드는 사람뿐이다. 서버 types.ts와 같은 값을 각자 선언한다. */
export type UserRole = "creator";

export type User = {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  province?: string;
  district?: string;
  createdAt: string;
  /** 관심에 담은 홍보물 id. 본인 것만 내려온다. */
  bookmarks?: string[];
};

export type Region = {
  province: string;
  districts: string[];
};
