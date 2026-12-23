import { VntezApp } from './app.js';
import { A as AnalyticsModule } from './index-l1L3JxTT.js';
export { V as VntezAnalyticsEvent } from './index-l1L3JxTT.js';
import { A as AuthModule } from './index-B6PMoEhI.js';
import { ConfigModule } from './config.js';
export { getConfig } from './config.js';
import { UploadModule } from './upload.js';
export { getUpload } from './upload.js';
export { C as CompleteMultipartResponse, D as DeleteResponse, F as FileInfo, H as HttpRequestOptions, M as MultipartCreateResponse, a as MultipartPart, R as RemoteConfigResponse, S as SingleUploadResponse, T as TokenResponse, U as UploadPartResponse, b as UppyCompanionOptions, V as VntezAnalyticsConfig, c as VntezClientConfig, d as VntezConfig, e as VntezUser } from './common-BNYp1NGC.js';
export { C as CodeExchange, O as OAuthConfig, a as OAuthError, b as OAuthPrompt, c as OAuthUserInfo, P as PublicOAuthConfig, d as createAuthorizationUrl, e as createLogoutUrl, f as createPkce, g as exchangeCode, h as getUserInfo, n as normalizeUserInfo, r as refreshAccessToken, i as revokeToken } from './oauth-ed0wZDun.js';
export { P as PermissionSubject, h as hasAllPermissions, a as hasAnyPermission, b as hasAnyRole, c as hasPermission, d as hasRole, i as isGlobalAdmin } from './permissions-DA2ZKoNJ.js';

/** Backwards-compatible root client. New integrations can use modular capability entry points. */
declare class Vntez extends VntezApp {
    get auth(): AuthModule;
    get analytics(): AnalyticsModule;
    get config(): ConfigModule;
    get upload(): UploadModule;
}

export { AnalyticsModule, AuthModule, ConfigModule, UploadModule, Vntez, Vntez as VntezClient };
