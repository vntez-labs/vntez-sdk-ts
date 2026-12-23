/**
 * Zero-boilerplate Web-standard Auth Route Handler & Server Guards for Next.js / Edge / Node.
 *
 * Mount ONE catch-all route at `app/api/auth/[...vntez]/route.ts`:
 *   export const { GET, POST } = createAuthHandler({ ... });
 *
 * Automatically handles:
 *   GET  /api/auth/login     (PKCE S256 + optional ?prompt=select_account|login|consent)
 *   GET  /api/auth/callback  (code exchange + encrypted HTTP-only session cookie)
 *   GET  /api/auth/me        (reads session, auto-refreshes expired token via refresh_token)
 *   POST /api/auth/refresh   (manual token rotation)
 *   POST /api/auth/logout    (same-origin CSRF check + revokes refresh_token + SSO logoutUrl)
 */
import { timingSafeEqual } from 'node:crypto';
import {
  createAuthorizationUrl,
  createLogoutUrl,
  createPkce,
  exchangeCode,
  getUserInfo,
  hasPermission,
  hasRole,
  normalizeUserInfo,
  parseCookies,
  refreshToken as refreshServerToken,
  revokeToken as revokeServerToken,
  sealSession,
  serializeCookie,
  unsealSession,
  type OAuthPrompt,
  type ServerOAuthConfig,
} from './index';
import type { VntezUser } from '../../types';
import {
  REFRESH_BUFFER_MS,
  NO_STORE,
  SESSION_COOKIE_MAX_AGE,
  TX_MAX_AGE,
  isSameOrigin,
  jsonResponse,
  redirectResponse,
  resolveAction,
  safeLocalPath,
  type ResolvedSession,
  type StoredSession,
  type StoredTransaction,
  type VntezAuthHandlerConfig,
} from './next-shared';

export function createAuthHandler(config: VntezAuthHandlerConfig) {
  const iamUrl = config.iamUrl || 'https://vntez-iam.vercel.app';
  const basePath = (config.basePath || '/api/auth').replace(/\/+$/, '');
  const defaultRedirect = config.defaultRedirect || '/';
  const postLogoutPath = config.postLogoutPath || '/login';
  const prefix = config.cookiePrefix || 'vntez';
  const sessionCookieName = `${prefix}_session`;
  const txCookieName = `${prefix}_oauth_tx`;

  const oauthConfig: ServerOAuthConfig = config.clientSecret
    ? { clientType: 'confidential', clientId: config.clientId, iamUrl, clientSecret: config.clientSecret }
    : { clientType: 'public', clientId: config.clientId, iamUrl };

  const isSecure = (req: Request) => new URL(req.url).protocol === 'https:';

  function buildSessionCookie(session: StoredSession, secure: boolean): string {
    const sealed = sealSession(session, config.sessionSecret, 'session');
    return serializeCookie(sessionCookieName, sealed, {
      maxAge: SESSION_COOKIE_MAX_AGE,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    });
  }

  function clearCookie(name: string, secure: boolean): string {
    return serializeCookie(name, '', { maxAge: 0, httpOnly: true, secure, sameSite: 'Lax' });
  }

  async function getSession(request: Request): Promise<ResolvedSession | null> {
    const cookies = parseCookies(request.headers.get('cookie'));
    const sealed = cookies[sessionCookieName];
    if (!sealed) return null;

    const stored = unsealSession<StoredSession>(sealed, config.sessionSecret, 'session');
    if (!stored || !stored.accessToken) return null;

    const now = Date.now();
    // Keep a still-valid session available if IAM is temporarily unreachable.
    if (stored.expiresAt > now + REFRESH_BUFFER_MS) {
      return { user: stored.user, accessToken: stored.accessToken, refreshed: false };
    }

    // Expired or expiring soon: transparently rotate via refresh_token
    if (!stored.refreshToken) {
      return stored.expiresAt > now
        ? { user: stored.user, accessToken: stored.accessToken, refreshed: false }
        : null;
    }
    try {
      const startedAt = Date.now();
      const next = await refreshServerToken(oauthConfig, stored.refreshToken);
      const user = normalizeUserInfo(await getUserInfo(oauthConfig, next.access_token));
      const updated: StoredSession = {
        accessToken: next.access_token,
        refreshToken: next.refresh_token || stored.refreshToken,
        expiresAt: startedAt + next.expires_in * 1000,
        user,
      };
      return {
        user,
        accessToken: updated.accessToken,
        refreshed: true,
        setCookieHeader: buildSessionCookie(updated, isSecure(request)),
      };
    } catch {
      return stored.expiresAt > Date.now()
        ? { user: stored.user, accessToken: stored.accessToken, refreshed: false }
        : null;
    }
  }

  async function handleLogin(request: Request): Promise<Response> {
    const reqUrl = new URL(request.url);
    const { state, verifier, challenge } = await createPkce();
    const redirectUri = new URL(`${basePath}/callback`, reqUrl.origin).href;
    const rawPrompt = reqUrl.searchParams.get('prompt');
    const prompt: OAuthPrompt | undefined =
      rawPrompt === 'login' || rawPrompt === 'select_account' || rawPrompt === 'consent'
        ? rawPrompt
        : undefined;

    const tx: StoredTransaction = {
      state,
      verifier,
      redirectUri,
      target: safeLocalPath(reqUrl.searchParams.get('redirect'), defaultRedirect),
      expiresAt: Date.now() + TX_MAX_AGE * 1000,
    };

    const authUrl = createAuthorizationUrl(
      { clientId: config.clientId, iamUrl },
      { redirectUri, state, codeChallenge: challenge, prompt },
    );

    const txCookie = serializeCookie(
      txCookieName,
      sealSession(tx, config.sessionSecret, 'oauth-tx'),
      { maxAge: TX_MAX_AGE, httpOnly: true, secure: isSecure(request), sameSite: 'Lax' },
    );

    return redirectResponse(authUrl, txCookie);
  }

  async function handleCallback(request: Request): Promise<Response> {
    const reqUrl = new URL(request.url);
    const secure = isSecure(request);
    const cookies = parseCookies(request.headers.get('cookie'));
    const sealedTx = cookies[txCookieName];

    if (reqUrl.searchParams.has('error')) {
      return jsonResponse({ error: 'OAuth authorization denied' }, 401, {
        'Set-Cookie': clearCookie(txCookieName, secure),
      });
    }

    const tx = sealedTx ? unsealSession<StoredTransaction>(sealedTx, config.sessionSecret, 'oauth-tx') : null;
    const state = reqUrl.searchParams.get('state');
    const code = reqUrl.searchParams.get('code');
    const expectedRedirectUri = new URL(`${basePath}/callback`, reqUrl.origin).href;

    if (
      !tx || !state || !code ||
      tx.expiresAt <= Date.now() ||
      tx.redirectUri !== expectedRedirectUri ||
      Buffer.byteLength(state) !== Buffer.byteLength(tx.state) ||
      !timingSafeEqual(Buffer.from(state), Buffer.from(tx.state))
    ) {
      return jsonResponse({ error: 'Invalid or expired OAuth transaction' }, 401, {
        'Set-Cookie': clearCookie(txCookieName, secure),
      });
    }

    try {
      const startedAt = Date.now();
      const token = await exchangeCode(oauthConfig, {
        code,
        codeVerifier: tx.verifier,
        redirectUri: tx.redirectUri,
      });
      const user = normalizeUserInfo(await getUserInfo(oauthConfig, token.access_token));
      const session: StoredSession = {
        accessToken: token.access_token,
        ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
        expiresAt: startedAt + token.expires_in * 1000,
        user,
      };

      const headers = new Headers({ Location: new URL(safeLocalPath(tx.target, defaultRedirect), reqUrl.origin).href, ...NO_STORE });
      headers.append('Set-Cookie', clearCookie(txCookieName, secure));
      headers.append('Set-Cookie', buildSessionCookie(session, secure));
      return new Response(null, { status: 302, headers });
    } catch {
      return jsonResponse({ error: 'Login failed. Please sign in again.' }, 401, {
        'Set-Cookie': clearCookie(txCookieName, secure),
      });
    }
  }

  async function handleMe(request: Request): Promise<Response> {
    const session = await getSession(request);
    if (!session) {
      return jsonResponse({ authenticated: false, user: null }, 200);
    }
    return jsonResponse(
      { authenticated: true, user: session.user },
      200,
      session.setCookieHeader ? { 'Set-Cookie': session.setCookieHeader } : undefined,
    );
  }

  async function handleLogout(request: Request): Promise<Response> {
    if (!isSameOrigin(request)) {
      return jsonResponse({ error: 'Forbidden origin' }, 403);
    }
    const secure = isSecure(request);
    const cookies = parseCookies(request.headers.get('cookie'));
    const sealed = cookies[sessionCookieName];
    const stored = sealed ? unsealSession<StoredSession>(sealed, config.sessionSecret, 'session') : null;

    let revoked = !stored?.refreshToken;
    if (stored?.refreshToken) {
      try {
        await revokeServerToken(oauthConfig, stored.refreshToken);
        revoked = true;
      } catch {
        // Always clear the local session even when IAM is unavailable.
      }
    }

    const postLogoutUri = new URL(postLogoutPath, new URL(request.url).origin).href;
    const logoutUrl = createLogoutUrl(
      { clientId: config.clientId, iamUrl },
      { endpoint: '/oauth/logout', redirectUri: postLogoutUri },
    );

    return jsonResponse(
      { success: true, revoked, logoutUrl },
      200,
      { 'Set-Cookie': clearCookie(sessionCookieName, secure) },
    );
  }

  async function GET(request: Request): Promise<Response> {
    const action = resolveAction(request, basePath);
    if (action === 'login') return handleLogin(request);
    if (action === 'callback') return handleCallback(request);
    if (action === 'me') return handleMe(request);
    return jsonResponse({ error: 'Not found' }, 404);
  }

  async function POST(request: Request): Promise<Response> {
    const action = resolveAction(request, basePath);
    if (action === 'logout') return handleLogout(request);
    if (action === 'refresh') {
      if (!isSameOrigin(request)) return jsonResponse({ error: 'Forbidden origin' }, 403);
      return handleMe(request);
    }
    return jsonResponse({ error: 'Not found' }, 404);
  }

  async function requireAuth(request: Request) {
    const session = await getSession(request);
    if (!session) return { authorized: false as const, status: 401 as const, error: 'Unauthorized' };
    return { authorized: true as const, ...session };
  }

  async function requirePermission(request: Request, permission: string) {
    const auth = await requireAuth(request);
    if (!auth.authorized) return auth;
    if (!hasPermission(auth.user, permission)) {
      return { authorized: false as const, status: 403 as const, error: `Missing permission: ${permission}` };
    }
    return auth;
  }

  async function requireRole(request: Request, role: string) {
    const auth = await requireAuth(request);
    if (!auth.authorized) return auth;
    if (!hasRole(auth.user, role)) {
      return { authorized: false as const, status: 403 as const, error: `Missing role: ${role}` };
    }
    return auth;
  }

  return { GET, POST, getSession, requireAuth, requirePermission, requireRole };
}

/** @deprecated Use createAuthHandler. Kept as a compatibility alias. */
export const createVntezAuthHandler = createAuthHandler;
