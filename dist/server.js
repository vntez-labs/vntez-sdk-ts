"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/server.ts
var server_exports = {};
__export(server_exports, {
  OAuthError: () => OAuthError,
  VntezTokenVerificationError: () => VntezTokenVerificationError,
  createAuthorizationUrl: () => createAuthorizationUrl,
  createLogoutUrl: () => createLogoutUrl,
  createPkce: () => createPkce,
  createVntezJwtVerifier: () => createVntezJwtVerifier,
  exchangeCode: () => exchangeCode,
  getUserInfo: () => getUserInfo,
  hasAllPermissions: () => hasAllPermissions,
  hasAnyPermission: () => hasAnyPermission,
  hasAnyRole: () => hasAnyRole,
  hasPermission: () => hasPermission,
  hasRole: () => hasRole,
  isGlobalAdmin: () => isGlobalAdmin,
  normalizeUserInfo: () => normalizeUserInfo,
  parseCookies: () => parseCookies,
  refreshToken: () => refreshToken,
  revokeToken: () => revokeToken,
  sealSession: () => sealSession,
  serializeCookie: () => serializeCookie,
  unsealSession: () => unsealSession
});
module.exports = __toCommonJS(server_exports);

// src/modules/server/index.ts
var import_node_crypto2 = require("crypto");

// src/modules/auth/pkce.ts
function generateCodeVerifier(provider = globalThis.crypto) {
  const randomBytes2 = new Uint8Array(64);
  provider.getRandomValues(randomBytes2);
  return base64UrlEncode(randomBytes2);
}
async function generateCodeChallenge(codeVerifier, provider = globalThis.crypto) {
  const data = new TextEncoder().encode(codeVerifier);
  const hash = await provider.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(hash));
}
function generateState(provider = globalThis.crypto) {
  const randomBytes2 = new Uint8Array(32);
  provider.getRandomValues(randomBytes2);
  return base64UrlEncode(randomBytes2);
}
function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// src/modules/auth/oauth.ts
var OAuthError = class extends Error {
  constructor(error, status = 400) {
    super(`OAuth operation failed: ${error}`);
    this.error = error;
    this.status = status;
  }
  error;
  status;
};
function validateRedirectUri(value) {
  const url = new URL(value);
  if (value.includes("#") || url.username || url.password || /[\s\\]/.test(value) || !(url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
    throw new Error("An explicit HTTPS redirect URI (or HTTP loopback URI) is required");
  }
}
function endpoint(config, path) {
  if (!config.clientId) throw new Error("clientId is required");
  validateRedirectUri(config.iamUrl);
  return new URL(path, config.iamUrl);
}
function createAuthorizationUrl(config, options) {
  validateRedirectUri(options.redirectUri);
  if (!options.state || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(options.codeChallenge)) throw new Error("State and S256 challenge are required");
  const url = endpoint(config, "/oauth/authorize");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: options.redirectUri,
    state: options.state,
    code_challenge: options.codeChallenge,
    code_challenge_method: "S256",
    scope: "openid profile email"
  });
  if (options.prompt) params.set("prompt", options.prompt);
  url.search = params.toString();
  return url.href;
}
function tokenRequest(config, options) {
  validateRedirectUri(options.redirectUri);
  if (!options.code || !/^[A-Za-z0-9._~-]{43,128}$/.test(options.codeVerifier)) throw new Error("Code and valid PKCE verifier are required");
  return { url: endpoint(config, "/oauth/token"), body: new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    code: options.code,
    code_verifier: options.codeVerifier,
    redirect_uri: options.redirectUri
  }) };
}
async function readOAuthResponse(response) {
  if (!response.ok) {
    let error = "request_failed";
    try {
      const data = await response.json();
      if (typeof data.error === "string" && /^[a-z_]{1,64}$/.test(data.error)) error = data.error;
    } catch {
    }
    throw new OAuthError(error, response.status);
  }
  return response.json();
}
async function sendTokenRequest(config, options, authorization) {
  const { url, body } = tokenRequest(config, options);
  const data = await readOAuthResponse(await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...authorization ? { Authorization: authorization } : {} },
    body: body.toString(),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(1e4)
  }));
  if (!data || typeof data.access_token !== "string" || !data.access_token || typeof data.token_type !== "string" || data.token_type.toLowerCase() !== "bearer" || typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0) throw new Error("Invalid token response");
  return data;
}
async function sendRefreshTokenRequest(config, refreshToken2, authorization) {
  if (!refreshToken2) throw new Error("refreshToken is required");
  const url = endpoint(config, "/oauth/token");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: config.clientId,
    refresh_token: refreshToken2
  });
  const data = await readOAuthResponse(await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...authorization ? { Authorization: authorization } : {} },
    body: body.toString(),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(1e4)
  }));
  if (!data || typeof data.access_token !== "string" || !data.access_token || typeof data.token_type !== "string" || data.token_type.toLowerCase() !== "bearer" || typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
    throw new Error("Invalid token response");
  }
  return data;
}
async function sendRevokeRequest(config, token, authorization) {
  if (!token) return;
  const url = endpoint(config, "/oauth/revoke");
  const body = new URLSearchParams({ client_id: config.clientId, token });
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...authorization ? { Authorization: authorization } : {} },
    body: body.toString(),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5e3)
  }).catch(() => {
  });
}
async function getUserInfo(config, accessToken) {
  const url = endpoint(config, "/oauth/userinfo");
  url.searchParams.set("app_id", config.clientId);
  const data = await readOAuthResponse(await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5e3)
  }));
  if (!data || typeof data.sub !== "string" || !data.sub) throw new Error("Invalid UserInfo response");
  return data;
}
function normalizeUserInfo(user) {
  return {
    ...user,
    id: user.sub,
    email: user.email ?? "",
    avatar: user.avatar ?? user.picture ?? void 0,
    roles: Array.isArray(user.roles) ? user.roles : [],
    permissions: Array.isArray(user.permissions) ? user.permissions : []
  };
}
function createLogoutUrl(config, options) {
  const url = endpoint(config, options.endpoint);
  if (options.redirectUri) {
    validateRedirectUri(options.redirectUri);
    url.searchParams.set("post_logout_redirect_uri", options.redirectUri);
  }
  return url.href;
}

// src/modules/auth/permissions.ts
function matchesSinglePermission(granted, required) {
  if (granted === required || granted === "*:*" || granted === "*") return true;
  const gParts = granted.split(":");
  const rParts = required.split(":");
  if (gParts.length === 3 && rParts.length === 3) {
    return (gParts[0] === "*" || gParts[0] === rParts[0]) && (gParts[1] === "*" || gParts[1] === rParts[1]) && (gParts[2] === "*" || gParts[2] === rParts[2]);
  }
  if (gParts.length === 2 && rParts.length === 2) {
    return (gParts[0] === "*" || gParts[0] === rParts[0]) && (gParts[1] === "*" || gParts[1] === rParts[1]);
  }
  if (gParts[gParts.length - 1] === "*") {
    const prefix = granted.slice(0, -1);
    return required.startsWith(prefix);
  }
  return false;
}
function hasPermission(user, permission) {
  if (!user || !permission) return false;
  const granted = Array.isArray(user.permissions) ? user.permissions : [];
  return granted.some((g) => matchesSinglePermission(g, permission));
}
function hasAnyPermission(user, permissions) {
  if (!user || permissions.length === 0) return false;
  return permissions.some((p) => hasPermission(user, p));
}
function hasAllPermissions(user, permissions) {
  if (!user || permissions.length === 0) return false;
  return permissions.every((p) => hasPermission(user, p));
}
function hasRole(user, role) {
  if (!user || !role) return false;
  if (user.role === role) return true;
  return Array.isArray(user.roles) && user.roles.includes(role);
}
function hasAnyRole(user, roles) {
  if (!user || roles.length === 0) return false;
  return roles.some((r) => hasRole(user, r));
}
function isGlobalAdmin(user) {
  if (!user) return false;
  return (user.app_id === null || user.app_id === void 0) && hasRole(user, "admin");
}

// src/modules/server/session-crypto.ts
var import_node_crypto = require("crypto");
function deriveKey(secret, purpose) {
  if (!secret || secret.length < 16) {
    throw new Error("sessionSecret must be at least 16 characters");
  }
  return (0, import_node_crypto.createHash)("sha256").update(`vntez-sdk:${purpose}:${secret}`).digest();
}
function sealSession(payload, secret, purpose) {
  const key = deriveKey(secret, purpose);
  const iv = (0, import_node_crypto.randomBytes)(12);
  const cipher = (0, import_node_crypto.createCipheriv)("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}
function unsealSession(sealed, secret, purpose) {
  try {
    const parts = sealed.split(".");
    if (parts.length !== 3) return null;
    const [ivStr, tagStr, encStr] = parts;
    const key = deriveKey(secret, purpose);
    const iv = Buffer.from(ivStr, "base64url");
    const tag = Buffer.from(tagStr, "base64url");
    const encrypted = Buffer.from(encStr, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = (0, import_node_crypto.createDecipheriv)("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8"));
  } catch {
    return null;
  }
}
function parseCookies(cookieHeader) {
  const result = /* @__PURE__ */ Object.create(null);
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) {
      try {
        result[name] = decodeURIComponent(val);
      } catch {
        result[name] = val;
      }
    }
  }
  return result;
}
function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path ?? "/"}`);
  if (options.maxAge !== void 0) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  parts.push(`SameSite=${options.sameSite ?? "Lax"}`);
  return parts.join("; ");
}

// src/modules/verify/jwt-verifier.ts
var VntezTokenVerificationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "VntezTokenVerificationError";
  }
};
function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
function decodeJson(part) {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(part)));
  } catch {
    throw new VntezTokenVerificationError("Malformed JWT");
  }
}
function validRsaKeys(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.keys)) return [];
  return value.keys.filter(
    (key) => Boolean(key && key.kty === "RSA" && typeof key.n === "string" && typeof key.e === "string" && (key.use === void 0 || key.use === "sig") && (key.alg === void 0 || key.alg === "RS256"))
  );
}
function selectKey(keys, kid) {
  const matches = kid ? keys.filter((key) => key.kid === kid) : keys;
  if (matches.length !== 1) throw new VntezTokenVerificationError("No unambiguous RS256 signing key");
  return matches[0];
}
function createVntezJwtVerifier(config) {
  if (!config.issuer?.trim()) throw new Error("JWT verifier requires issuer");
  if (!config.audience?.trim()) throw new Error("JWT verifier requires audience");
  const issuer = config.issuer.replace(/\/+$/, "");
  const jwksUrl = config.jwksUrl || new URL("/.well-known/jwks.json", issuer).href;
  const ttlMs = Math.max(1e3, config.cacheTtlMs ?? 5 * 60 * 1e3);
  const maxStaleMs = Math.max(0, config.maxStaleMs ?? 15 * 60 * 1e3);
  const jwksTimeoutMs = Math.max(250, config.jwksTimeoutMs ?? 3e3);
  const tolerance = Math.max(0, config.clockToleranceSeconds ?? 0);
  const now = config.now ?? Date.now;
  const fetcher = config.fetcher ?? fetch;
  const pinnedKeys = validRsaKeys(config.jwks);
  let cache = pinnedKeys.length ? { keys: pinnedKeys, fetchedAt: now(), expiresAt: now() + ttlMs, retryAfter: 0 } : null;
  async function loadKeys(force = false) {
    const current = now();
    if (!force && cache && current < cache.expiresAt) return cache.keys;
    if (cache && current < cache.retryAfter && current - cache.fetchedAt <= maxStaleMs) return cache.keys;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), jwksTimeoutMs);
      let response;
      try {
        response = await fetcher(jwksUrl, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          redirect: "error",
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) throw new Error("JWKS request failed");
      const keys = validRsaKeys(await response.json());
      if (!keys.length) throw new Error("JWKS has no supported RS256 keys");
      cache = { keys, fetchedAt: current, expiresAt: current + ttlMs, retryAfter: 0 };
      return keys;
    } catch {
      if (cache && current - cache.fetchedAt <= maxStaleMs) {
        cache.retryAfter = current + 3e4;
        return cache.keys;
      }
      if (pinnedKeys.length) return pinnedKeys;
      throw new VntezTokenVerificationError("Signing keys are unavailable");
    }
  }
  async function verify(token) {
    const parts = token.split(".");
    if (parts.length !== 3 || parts.some((part) => !part)) throw new VntezTokenVerificationError("Malformed JWT");
    const header = decodeJson(parts[0]);
    if (header.alg !== "RS256") throw new VntezTokenVerificationError("Unsupported JWT algorithm");
    let jwk;
    try {
      jwk = selectKey(await loadKeys(), header.kid);
    } catch {
      if (!header.kid) throw new VntezTokenVerificationError("No unambiguous RS256 signing key");
      jwk = selectKey(await loadKeys(true), header.kid);
    }
    let cryptoKey;
    try {
      cryptoKey = await globalThis.crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );
    } catch {
      throw new VntezTokenVerificationError("Invalid signing key");
    }
    const signatureValid = await globalThis.crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!signatureValid) throw new VntezTokenVerificationError("Invalid JWT signature");
    const claims = decodeJson(parts[1]);
    const seconds = Math.floor(now() / 1e3);
    if (claims.iss !== issuer || claims.aud !== config.audience || claims.app_id !== claims.aud) {
      throw new VntezTokenVerificationError("JWT issuer or audience mismatch");
    }
    if (typeof claims.sub !== "string" || !claims.sub || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)) {
      throw new VntezTokenVerificationError("JWT required claims are invalid");
    }
    if (claims.exp <= seconds - tolerance || claims.iat > seconds + tolerance || claims.nbf !== void 0 && (!Number.isFinite(claims.nbf) || claims.nbf > seconds + tolerance)) {
      throw new VntezTokenVerificationError("JWT is not currently valid");
    }
    return claims;
  }
  async function verifyRequest(request) {
    const authorization = request.headers.get("authorization") ?? "";
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!match) throw new VntezTokenVerificationError("Bearer token is required");
    return verify(match[1]);
  }
  return { verify, verifyRequest };
}

// src/modules/server/index.ts
function buildServerAuthHeader(config) {
  if (typeof window !== "undefined") throw new Error("Server OAuth is unavailable in browsers");
  if (config.clientType !== "confidential") {
    if ("clientSecret" in config) throw new Error("Public clients cannot authenticate with a secret");
    return void 0;
  }
  if (!config.clientSecret) throw new Error("Confidential client secret is required");
  const encode = (value) => new URLSearchParams({ v: value }).toString().slice(2);
  return `Basic ${btoa(`${encode(config.clientId)}:${encode(config.clientSecret)}`)}`;
}
function exchangeCode(config, options) {
  const authorization = buildServerAuthHeader(config);
  return sendTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, options, authorization);
}
function refreshToken(config, token) {
  const authorization = buildServerAuthHeader(config);
  return sendRefreshTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, token, authorization);
}
function revokeToken(config, token) {
  const authorization = buildServerAuthHeader(config);
  return sendRevokeRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, token, authorization);
}
async function createPkce() {
  const provider = import_node_crypto2.webcrypto;
  const verifier = generateCodeVerifier(provider);
  return { verifier, challenge: await generateCodeChallenge(verifier, provider), state: generateState(provider) };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  OAuthError,
  VntezTokenVerificationError,
  createAuthorizationUrl,
  createLogoutUrl,
  createPkce,
  createVntezJwtVerifier,
  exchangeCode,
  getUserInfo,
  hasAllPermissions,
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  isGlobalAdmin,
  normalizeUserInfo,
  parseCookies,
  refreshToken,
  revokeToken,
  sealSession,
  serializeCookie,
  unsealSession
});
