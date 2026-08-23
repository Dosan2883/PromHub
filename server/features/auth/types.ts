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
};

export type PublicUser = Omit<StoredUser, "passwordHash">;

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash, ...publicUser } = user;
  return publicUser;
}
