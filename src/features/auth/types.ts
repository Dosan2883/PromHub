export type UserRole = "creator" | "viewer";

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
