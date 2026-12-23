// Core SDK and backwards-compatible class name
export { Vntez, VntezClient } from './core/client';

// Modules
export { AuthModule } from './modules/auth';
export { ConfigModule } from './modules/config';
export { UploadModule } from './modules/upload';
export { AnalyticsModule } from './modules/analytics';
export { getConfig } from './config';
export { getUpload } from './upload';

// Types
export * from './types';
export type { VntezAnalyticsEvent } from './modules/analytics';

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
} from './modules/auth/oauth';
export type {
  OAuthConfig,
  PublicOAuthConfig,
  CodeExchange,
  OAuthUserInfo,
  OAuthPrompt,
} from './modules/auth/oauth';

// Universal RBAC Permission Utilities
export {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  hasRole,
  hasAnyRole,
  isGlobalAdmin,
} from './modules/auth/permissions';
export type { PermissionSubject } from './modules/auth/permissions';
