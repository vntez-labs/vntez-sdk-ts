import { VntezApp } from './app.js';
import { A as AnalyticsModule } from './index-bO9y5io8.js';
export { V as VntezAnalyticsEvent } from './index-bO9y5io8.js';
import { A as AuthModule } from './index-M7nCqA2A.js';
import { ConfigModule } from './config.js';
export { getConfig } from './config.js';
import { UploadModule } from './upload.js';
export { getUpload } from './upload.js';
export { C as CompleteMultipartResponse, D as DeleteResponse, F as FileInfo, H as HttpRequestOptions, M as MultipartCreateResponse, a as MultipartPart, R as RemoteConfigEnvironment, b as RemoteConfigResponse, S as SingleUploadResponse, T as TokenResponse, U as UploadPartResponse, c as UppyCompanionOptions, V as VntezAnalyticsConfig, d as VntezClientConfig, e as VntezConfig, f as VntezUser } from './common-C9oUuJxu.js';
export { C as CodeExchange, O as OAuthConfig, a as OAuthError, b as OAuthPrompt, c as OAuthUserInfo, P as PublicOAuthConfig, d as createAuthorizationUrl, e as createLogoutUrl, f as createPkce, g as exchangeCode, h as getUserInfo, n as normalizeUserInfo, r as refreshAccessToken, i as revokeToken } from './oauth-sSmVfgzG.js';
export { P as PermissionSubject, h as hasAllPermissions, a as hasAnyPermission, b as hasAnyRole, c as hasPermission, d as hasRole, i as isGlobalAdmin } from './permissions-ZM_QUjqe.js';

/** Backwards-compatible root client. New integrations can use modular capability entry points. */
declare class Vntez extends VntezApp {
    get auth(): AuthModule;
    get analytics(): AnalyticsModule;
    get config(): ConfigModule;
    get upload(): UploadModule;
}

export { AnalyticsModule, AuthModule, ConfigModule, UploadModule, Vntez, Vntez as VntezClient };
