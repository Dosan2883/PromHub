export type UserRole = "creator" | "viewer";

export type StoredUser = {
  id: string;
  username: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  province?: string;
  district?: string;
  createdAt: string;
  /**
   * 관심에 담은 홍보물 id. 계정에 딸린 값이라 사용자 파일에 함께 둔다.
   * 공개 정보에도 실려 나가는데, 본인 것만 돌려주므로 남의 관심 목록은 보이지 않는다.
   */
  bookmarks?: string[];
};

export type PublicUser = Omit<StoredUser, "passwordHash">;

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash, ...publicUser } = user;
  return publicUser;
}
