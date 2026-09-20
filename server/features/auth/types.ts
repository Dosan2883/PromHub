/**
 * 계정은 홍보물을 만드는 사람뿐이다.
 * 구경만 하는 「일반 계정」이 있었지만, 로그인 없이도 피드를 볼 수 있어 쓸 일이 없었다.
 * 값을 하나만 두고 필드는 남긴다 — 저장된 자료의 모양이 그대로고, 나중에 갈래가 생기면 여기만 늘리면 된다.
 */
export type UserRole = "creator";

export type StoredUser = {
  id: string;
  username: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  province?: string;
  district?: string;
  createdAt: string;
  /** 서버가 보관한 AI 제공자 키 사용 권한. 회원가입 계정에는 부여하지 않는다. */
  serverAiAccess?: boolean;
  /** 비밀번호 변경·로그아웃 때 올린다. 이전 버전으로 발급된 세션은 즉시 무효가 된다. */
  sessionVersion?: number;
  /**
   * 관심에 담은 홍보물 id. 계정에 딸린 값이라 사용자 파일에 함께 둔다.
   * 공개 정보에도 실려 나가는데, 본인 것만 돌려주므로 남의 관심 목록은 보이지 않는다.
   */
};

export type PublicUser = Omit<StoredUser, "passwordHash" | "sessionVersion" | "serverAiAccess">;

export function toPublicUser(user: StoredUser): PublicUser {
  const {
    passwordHash,
    sessionVersion: _sessionVersion,
    serverAiAccess: _serverAiAccess,
    ...publicUser
  } = user;
  return publicUser;
}
