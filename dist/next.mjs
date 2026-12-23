import {
  createPkce,
  exchangeCode,
  parseCookies,
  refreshToken,
  revokeToken,
  sealSession,
  serializeCookie,
  unsealSession
} from "./chunk-D6CMZINM.mjs";
import "./chunk-3D4LX4RC.mjs";
import {
  createAuthorizationUrl,
  createLogoutUrl,
  getUserInfo,
  hasPermission,
  hasRole,
  normalizeUserInfo
} from "./chunk-FMIWDCSN.mjs";

// src/modules/server/next-handler.ts
import { timingSafeEqual } from "crypto";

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
    if (!tx || !state || !code || tx.expiresAt <= Date.now() || tx.redirectUri !== expectedRedirectUri || Buffer.byteLength(state) !== Buffer.byteLength(tx.state) || !timingSafeEqual(Buffer.from(state), Buffer.from(tx.state))) {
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
export {
  createAuthHandler,
  createVntezAuthHandler
};
