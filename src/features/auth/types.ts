export type UserRole = "creator" | "viewer";

export type User = {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  province?: string;
  district?: string;
  createdAt: string;
};

export type Region = {
  province: string;
  districts: string[];
};
