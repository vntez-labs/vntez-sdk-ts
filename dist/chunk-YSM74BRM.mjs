// src/utils/crypto.ts
function generateCodeVerifier(provider = globalThis.crypto) {
  const randomBytes = new Uint8Array(64);
  provider.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}
async function generateCodeChallenge(codeVerifier, provider = globalThis.crypto) {
  const encoder = new TextEncoder();
  const data = encoder.encode(codeVerifier);
  const hashBuffer = await provider.subtle.digest("SHA-256", data);
  const hashBytes = new Uint8Array(hashBuffer);
  return base64UrlEncode(hashBytes);
}
function generateState(provider = globalThis.crypto) {
  const randomBytes = new Uint8Array(32);
  provider.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}
function base64UrlEncode(buffer) {
  const base64 = btoa(String.fromCharCode(...buffer));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
var BrowserStorage = class {
  storage;
  constructor(type = "session") {
    if (typeof window === "undefined") {
      throw new Error("Browser storage is only available in browser environments");
    }
    this.storage = type === "session" ? window.sessionStorage : window.localStorage;
  }
  getItem(key) {
    return this.storage.getItem(key);
  }
  setItem(key, value) {
    this.storage.setItem(key, value);
  }
  removeItem(key) {
    this.storage.removeItem(key);
  }
  keys() {
    return Array.from({ length: this.storage.length }, (_, i) => this.storage.key(i)).filter((key) => key !== null);
  }
  clear() {
    this.storage.clear();
  }
};
function safeJsonParse(json) {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// src/oauth.ts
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
async function createPkce() {
  const verifier = generateCodeVerifier();
  return { verifier, challenge: await generateCodeChallenge(verifier), state: generateState() };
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
function exchangeCode(config, options) {
  if (config.clientType && config.clientType !== "public" || "clientSecret" in config) throw new Error("Confidential clients require @vntez/sdk/server");
  return sendTokenRequest(config, options);
}
async function sendRefreshTokenRequest(config, refreshToken, authorization) {
  if (!refreshToken) throw new Error("refreshToken is required");
  const url = endpoint(config, "/oauth/token");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: config.clientId,
    refresh_token: refreshToken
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
function refreshAccessToken(config, refreshToken) {
  if (config.clientType && config.clientType !== "public" || "clientSecret" in config) {
    throw new Error("Confidential clients require @vntez/sdk/server");
  }
  return sendRefreshTokenRequest(config, refreshToken);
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
function revokeToken(config, token) {
  if (config.clientType && config.clientType !== "public" || "clientSecret" in config) {
    throw new Error("Confidential clients require @vntez/sdk/server");
  }
  return sendRevokeRequest(config, token);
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

// src/permissions.ts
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

export {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  BrowserStorage,
  safeJsonParse,
  OAuthError,
  createPkce,
  createAuthorizationUrl,
  sendTokenRequest,
  exchangeCode,
  sendRefreshTokenRequest,
  refreshAccessToken,
  sendRevokeRequest,
  revokeToken,
  getUserInfo,
  normalizeUserInfo,
  createLogoutUrl,
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  hasRole,
  hasAnyRole,
  isGlobalAdmin
};
