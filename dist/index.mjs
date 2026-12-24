import {
  AnalyticsModule,
  getAnalytics
} from "./chunk-D7QMFPCW.mjs";
import {
  ConfigModule,
  getConfig
} from "./chunk-E6XGHWWK.mjs";
import {
  UploadModule,
  getUpload
} from "./chunk-BD35TPOM.mjs";
import {
  AuthModule,
  getAuth
} from "./chunk-2QQFE5HR.mjs";
import {
  VntezApp
} from "./chunk-B2C6SPRZ.mjs";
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
