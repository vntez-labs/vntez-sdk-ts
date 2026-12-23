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

// src/next.ts
var next_exports = {};
__export(next_exports, {
  createAuthHandler: () => createAuthHandler,
  createVntezAuthHandler: () => createVntezAuthHandler
});
module.exports = __toCommonJS(next_exports);

// src/modules/server/next-handler.ts
var import_node_crypto3 = require("crypto");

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
function hasRole(user, role) {
  if (!user || !role) return false;
  if (user.role === role) return true;
  return Array.isArray(user.roles) && user.roles.includes(role);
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

// src/modules/server/next-shared.ts
var TX_MAX_AGE = 300;
var SESSION_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;
var REFRESH_BUFFER_MS = 60 * 1e3;
var NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
function safeLocalPath(raw, fallback = "/") {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") ? raw : fallback;
}
function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
function resolveAction(request, basePath) {
  const pathname = new URL(request.url).pathname.replace(/\/+$/, "");
  if (pathname.startsWith(`${basePath}/`)) return pathname.slice(basePath.length + 1);
  return pathname.split("/").pop() || "";
}
function jsonResponse(body, status = 200, extraHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...NO_STORE, ...extraHeaders }
  });
}
function redirectResponse(location, setCookie) {
  const headers = new Headers({ Location: location, ...NO_STORE });
  if (setCookie) headers.append("Set-Cookie", setCookie);
  return new Response(null, { status: 302, headers });
}

// src/modules/server/next-handler.ts
function createAuthHandler(config) {
  const iamUrl = config.iamUrl || "https://vntez-iam.vercel.app";
  const basePath = (config.basePath || "/api/auth").replace(/\/+$/, "");
  const defaultRedirect = config.defaultRedirect || "/";
  const postLogoutPath = config.postLogoutPath || "/login";
  const prefix = config.cookiePrefix || "vntez";
  const sessionCookieName = `${prefix}_session`;
  const txCookieName = `${prefix}_oauth_tx`;
  const oauthConfig = config.clientSecret ? { clientType: "confidential", clientId: config.clientId, iamUrl, clientSecret: config.clientSecret } : { clientType: "public", clientId: config.clientId, iamUrl };
  const isSecure = (req) => new URL(req.url).protocol === "https:";
  function buildSessionCookie(session, secure) {
    const sealed = sealSession(session, config.sessionSecret, "session");
    return serializeCookie(sessionCookieName, sealed, {
      maxAge: SESSION_COOKIE_MAX_AGE,
      httpOnly: true,
      secure,
      sameSite: "Lax"
    });
  }
  function clearCookie(name, secure) {
    return serializeCookie(name, "", { maxAge: 0, httpOnly: true, secure, sameSite: "Lax" });
  }
  async function getSession(request) {
    const cookies = parseCookies(request.headers.get("cookie"));
    const sealed = cookies[sessionCookieName];
    if (!sealed) return null;
    const stored = unsealSession(sealed, config.sessionSecret, "session");
    if (!stored || !stored.accessToken) return null;
    const now = Date.now();
    if (stored.expiresAt > now + REFRESH_BUFFER_MS) {
      return { user: stored.user, accessToken: stored.accessToken, refreshed: false };
    }
    if (!stored.refreshToken) {
      return stored.expiresAt > now ? { user: stored.user, accessToken: stored.accessToken, refreshed: false } : null;
    }
    try {
      const startedAt = Date.now();
      const next = await refreshToken(oauthConfig, stored.refreshToken);
      const user = normalizeUserInfo(await getUserInfo(oauthConfig, next.access_token));
      const updated = {
        accessToken: next.access_token,
        refreshToken: next.refresh_token || stored.refreshToken,
        expiresAt: startedAt + next.expires_in * 1e3,
        user
      };
      return {
        user,
        accessToken: updated.accessToken,
        refreshed: true,
        setCookieHeader: buildSessionCookie(updated, isSecure(request))
      };
    } catch {
      return stored.expiresAt > Date.now() ? { user: stored.user, accessToken: stored.accessToken, refreshed: false } : null;
    }
  }
  async function handleLogin(request) {
    const reqUrl = new URL(request.url);
    const { state, verifier, challenge } = await createPkce();
    const redirectUri = new URL(`${basePath}/callback`, reqUrl.origin).href;
    const rawPrompt = reqUrl.searchParams.get("prompt");
    const prompt = rawPrompt === "login" || rawPrompt === "select_account" || rawPrompt === "consent" ? rawPrompt : void 0;
    const tx = {
      state,
      verifier,
      redirectUri,
      target: safeLocalPath(reqUrl.searchParams.get("redirect"), defaultRedirect),
      expiresAt: Date.now() + TX_MAX_AGE * 1e3
    };
    const authUrl = createAuthorizationUrl(
      { clientId: config.clientId, iamUrl },
      { redirectUri, state, codeChallenge: challenge, prompt }
    );
    const txCookie = serializeCookie(
      txCookieName,
      sealSession(tx, config.sessionSecret, "oauth-tx"),
      { maxAge: TX_MAX_AGE, httpOnly: true, secure: isSecure(request), sameSite: "Lax" }
    );
    return redirectResponse(authUrl, txCookie);
  }
  async function handleCallback(request) {
    const reqUrl = new URL(request.url);
    const secure = isSecure(request);
    const cookies = parseCookies(request.headers.get("cookie"));
    const sealedTx = cookies[txCookieName];
    if (reqUrl.searchParams.has("error")) {
      return jsonResponse({ error: "OAuth authorization denied" }, 401, {
        "Set-Cookie": clearCookie(txCookieName, secure)
      });
    }
    const tx = sealedTx ? unsealSession(sealedTx, config.sessionSecret, "oauth-tx") : null;
    const state = reqUrl.searchParams.get("state");
    const code = reqUrl.searchParams.get("code");
    const expectedRedirectUri = new URL(`${basePath}/callback`, reqUrl.origin).href;
    if (!tx || !state || !code || tx.expiresAt <= Date.now() || tx.redirectUri !== expectedRedirectUri || Buffer.byteLength(state) !== Buffer.byteLength(tx.state) || !(0, import_node_crypto3.timingSafeEqual)(Buffer.from(state), Buffer.from(tx.state))) {
      return jsonResponse({ error: "Invalid or expired OAuth transaction" }, 401, {
        "Set-Cookie": clearCookie(txCookieName, secure)
      });
    }
    try {
      const startedAt = Date.now();
      const token = await exchangeCode(oauthConfig, {
        code,
        codeVerifier: tx.verifier,
        redirectUri: tx.redirectUri
      });
      const user = normalizeUserInfo(await getUserInfo(oauthConfig, token.access_token));
      const session = {
        accessToken: token.access_token,
        ...token.refresh_token ? { refreshToken: token.refresh_token } : {},
        expiresAt: startedAt + token.expires_in * 1e3,
        user
      };
      const headers = new Headers({ Location: new URL(safeLocalPath(tx.target, defaultRedirect), reqUrl.origin).href, ...NO_STORE });
      headers.append("Set-Cookie", clearCookie(txCookieName, secure));
      headers.append("Set-Cookie", buildSessionCookie(session, secure));
      return new Response(null, { status: 302, headers });
    } catch {
      return jsonResponse({ error: "Login failed. Please sign in again." }, 401, {
        "Set-Cookie": clearCookie(txCookieName, secure)
      });
    }
  }
  async function handleMe(request) {
    const session = await getSession(request);
    if (!session) {
      return jsonResponse({ authenticated: false, user: null }, 200);
    }
    return jsonResponse(
      { authenticated: true, user: session.user },
      200,
      session.setCookieHeader ? { "Set-Cookie": session.setCookieHeader } : void 0
    );
  }
  async function handleLogout(request) {
    if (!isSameOrigin(request)) {
      return jsonResponse({ error: "Forbidden origin" }, 403);
    }
    const secure = isSecure(request);
    const cookies = parseCookies(request.headers.get("cookie"));
    const sealed = cookies[sessionCookieName];
    const stored = sealed ? unsealSession(sealed, config.sessionSecret, "session") : null;
    let revoked = !stored?.refreshToken;
    if (stored?.refreshToken) {
      try {
        await revokeToken(oauthConfig, stored.refreshToken);
        revoked = true;
      } catch {
      }
    }
    const postLogoutUri = new URL(postLogoutPath, new URL(request.url).origin).href;
    const logoutUrl = createLogoutUrl(
      { clientId: config.clientId, iamUrl },
      { endpoint: "/oauth/logout", redirectUri: postLogoutUri }
    );
    return jsonResponse(
      { success: true, revoked, logoutUrl },
      200,
      { "Set-Cookie": clearCookie(sessionCookieName, secure) }
    );
  }
  async function GET(request) {
    const action = resolveAction(request, basePath);
    if (action === "login") return handleLogin(request);
    if (action === "callback") return handleCallback(request);
    if (action === "me") return handleMe(request);
    return jsonResponse({ error: "Not found" }, 404);
  }
  async function POST(request) {
    const action = resolveAction(request, basePath);
    if (action === "logout") return handleLogout(request);
    if (action === "refresh") {
      if (!isSameOrigin(request)) return jsonResponse({ error: "Forbidden origin" }, 403);
      return handleMe(request);
    }
    return jsonResponse({ error: "Not found" }, 404);
  }
  async function requireAuth(request) {
    const session = await getSession(request);
    if (!session) return { authorized: false, status: 401, error: "Unauthorized" };
    return { authorized: true, ...session };
  }
  async function requirePermission(request, permission) {
    const auth = await requireAuth(request);
    if (!auth.authorized) return auth;
    if (!hasPermission(auth.user, permission)) {
      return { authorized: false, status: 403, error: `Missing permission: ${permission}` };
    }
    return auth;
  }
  async function requireRole(request, role) {
    const auth = await requireAuth(request);
    if (!auth.authorized) return auth;
    if (!hasRole(auth.user, role)) {
      return { authorized: false, status: 403, error: `Missing role: ${role}` };
    }
    return auth;
  }
  return { GET, POST, getSession, requireAuth, requirePermission, requireRole };
}
var createVntezAuthHandler = createAuthHandler;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createAuthHandler,
  createVntezAuthHandler
});
