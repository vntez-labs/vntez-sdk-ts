// Core Client
export { VntezClient } from './client';

// Modules
export { AuthModule } from './modules/auth';
export { ConfigModule } from './modules/config';
export { UploadModule } from './modules/upload';

// Types
export * from './types';

// OAuth Helpers
export {
  createPkce,
  createAuthorizationUrl,
  createLogoutUrl,
  exchangeCode,
  refreshAccessToken,
  revokeToken,
  getUserInfo,
  normalizeUserInfo,
  OAuthError,
} from './oauth';
export type {
  OAuthConfig,
  PublicOAuthConfig,
  CodeExchange,
  OAuthUserInfo,
  OAuthPrompt,
} from './oauth';

// Universal RBAC Permission Utilities
export {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  hasRole,
  hasAnyRole,
  isGlobalAdmin,
} from './permissions';
export type { PermissionSubject } from './permissions';
