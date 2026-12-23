import { VntezApp } from './app.mjs';
import { A as AnalyticsModule } from './index-DLjkFinI.mjs';
export { V as VntezAnalyticsEvent } from './index-DLjkFinI.mjs';
import { A as AuthModule } from './index-CJl4fM9Z.mjs';
import { ConfigModule } from './config.mjs';
export { getConfig } from './config.mjs';
import { UploadModule } from './upload.mjs';
export { getUpload } from './upload.mjs';
export { C as CompleteMultipartResponse, D as DeleteResponse, F as FileInfo, H as HttpRequestOptions, M as MultipartCreateResponse, a as MultipartPart, R as RemoteConfigResponse, S as SingleUploadResponse, T as TokenResponse, U as UploadPartResponse, b as UppyCompanionOptions, V as VntezAnalyticsConfig, c as VntezClientConfig, d as VntezConfig, e as VntezUser } from './common-BNYp1NGC.mjs';
export { C as CodeExchange, O as OAuthConfig, a as OAuthError, b as OAuthPrompt, c as OAuthUserInfo, P as PublicOAuthConfig, d as createAuthorizationUrl, e as createLogoutUrl, f as createPkce, g as exchangeCode, h as getUserInfo, n as normalizeUserInfo, r as refreshAccessToken, i as revokeToken } from './oauth-DrmNYGQo.mjs';
export { P as PermissionSubject, h as hasAllPermissions, a as hasAnyPermission, b as hasAnyRole, c as hasPermission, d as hasRole, i as isGlobalAdmin } from './permissions-BR6702xx.mjs';

/** Backwards-compatible root client. New integrations can use modular capability entry points. */
declare class Vntez extends VntezApp {
    get auth(): AuthModule;
    get analytics(): AnalyticsModule;
    get config(): ConfigModule;
    get upload(): UploadModule;
}

export { AnalyticsModule, AuthModule, ConfigModule, UploadModule, Vntez, Vntez as VntezClient };
