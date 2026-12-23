import {
  AnalyticsModule,
  getAnalytics
} from "./chunk-GZ5653YW.mjs";
import {
  ConfigModule,
  getConfig
} from "./chunk-FMS3JGLN.mjs";
import {
  UploadModule,
  getUpload
} from "./chunk-5S4VBFQQ.mjs";
import {
  AuthModule,
  getAuth
} from "./chunk-D5DWOAK3.mjs";
import {
  VntezApp
} from "./chunk-GERMXR3P.mjs";
import {
  OAuthError,
  createAuthorizationUrl,
  createLogoutUrl,
  createPkce,
  exchangeCode,
  getUserInfo,
  hasAllPermissions,
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  isGlobalAdmin,
  normalizeUserInfo,
  refreshAccessToken,
  revokeToken
} from "./chunk-FMIWDCSN.mjs";

// src/core/client.ts
var Vntez = class extends VntezApp {
  get auth() {
    return getAuth(this);
  }
  get analytics() {
    return getAnalytics(this);
  }
  get config() {
    return getConfig(this);
  }
  get upload() {
    return getUpload(this);
  }
};
export {
  AnalyticsModule,
  AuthModule,
  ConfigModule,
  OAuthError,
  UploadModule,
  Vntez,
  Vntez as VntezClient,
  createAuthorizationUrl,
  createLogoutUrl,
  createPkce,
  exchangeCode,
  getConfig,
  getUpload,
  getUserInfo,
  hasAllPermissions,
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  isGlobalAdmin,
  normalizeUserInfo,
  refreshAccessToken,
  revokeToken
};
