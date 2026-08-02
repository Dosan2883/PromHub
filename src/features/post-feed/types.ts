export type Post = {
  id: string;
  title: string;
  content: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
};

export type PostPage = {
  posts: Post[];
  page: number;
  totalPages: number;
  totalItems: number;
};
