export type AuthenticatedUser = {
  email: string;
  name?: string;
};

export type ModelAccessState = {
  oauthConfigured: boolean;
  authenticated: boolean;
  user?: AuthenticatedUser;
  model: string;
  allowedModels: string[];
};
