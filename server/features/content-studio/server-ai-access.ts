export type ServerAiUser = { serverAiAccess?: boolean } | undefined;

/** 서버에서 관리하는 AI 키는 명시적으로 권한을 받은 계정만 쓸 수 있다. */
export function canUseServerAi(user: ServerAiUser): boolean {
  return user?.serverAiAccess === true;
}

export function serverApiKeyFor(user: ServerAiUser, apiKey: string | undefined): string | undefined {
  return canUseServerAi(user) ? apiKey : undefined;
}
