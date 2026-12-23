import type { VntezUser } from '../../types';

export interface VntezAuthHandlerConfig {
  clientId: string;
  clientSecret?: string;
  iamUrl?: string;
  sessionSecret: string;
  /** Base path where the catch-all route is mounted. Default: '/api/auth' */
  basePath?: string;
  /** Default path to redirect after login. Default: '/' */
  defaultRedirect?: string;
  /** Default path to redirect after IAM SSO logout. Default: '/login' */
  postLogoutPath?: string;
  /** Cookie name prefix. Default: 'vntez' */
  cookiePrefix?: string;
}

export interface ResolvedSession {
  user: VntezUser;
  accessToken: string;
  refreshed: boolean;
  setCookieHeader?: string;
}

export interface StoredTransaction {
  state: string;
  verifier: string;
  redirectUri: string;
  target: string;
  expiresAt: number;
}

export interface StoredSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  user: VntezUser;
}

export const TX_MAX_AGE = 300;
export const SESSION_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;
export const REFRESH_BUFFER_MS = 60 * 1000;
export const NO_STORE = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

export function safeLocalPath(raw: string | null, fallback = '/'): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\') ? raw : fallback;
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function resolveAction(request: Request, basePath: string): string {
  const pathname = new URL(request.url).pathname.replace(/\/+$/, '');
  if (pathname.startsWith(`${basePath}/`)) return pathname.slice(basePath.length + 1);
  return pathname.split('/').pop() || '';
}

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_STORE, ...extraHeaders },
  });
}

export function redirectResponse(location: string, setCookie?: string): Response {
  const headers = new Headers({ Location: location, ...NO_STORE });
  if (setCookie) headers.append('Set-Cookie', setCookie);
  return new Response(null, { status: 302, headers });
}
