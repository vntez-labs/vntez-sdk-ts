import { generateCodeVerifier, generateCodeChallenge, generateState } from './utils/crypto';
import type { TokenResponse, VntezUser } from './types';

export { generateCodeVerifier, generateCodeChallenge, generateState };
export interface OAuthConfig { clientId: string; iamUrl: string }
export interface PublicOAuthConfig extends OAuthConfig { clientType?: 'public' }
export interface OAuthUserInfo {
  sub: string; email?: string; email_verified?: boolean; name?: string;
  avatar?: string | null; picture?: string | null; app_id?: string | null;
  roles?: string[]; permissions?: string[]; role?: string;
}
export class OAuthError extends Error {
  constructor(public readonly error: string, public readonly status = 400) {
    super(`OAuth operation failed: ${error}`);
  }
}
export function validateRedirectUri(value: string): void {
  const url = new URL(value);
  if (value.includes('#') || url.username || url.password || /[\s\\]/.test(value) ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('An explicit HTTPS redirect URI (or HTTP loopback URI) is required');
  }
}
function endpoint(config: OAuthConfig, path: string): URL {
  if (!config.clientId) throw new Error('clientId is required');
  validateRedirectUri(config.iamUrl);
  return new URL(path, config.iamUrl);
}
export async function createPkce(): Promise<{ verifier: string; challenge: string; state: string }> {
  const verifier = generateCodeVerifier();
  return { verifier, challenge: await generateCodeChallenge(verifier), state: generateState() };
}
export type OAuthPrompt = 'login' | 'select_account' | 'consent';
export function createAuthorizationUrl(config: OAuthConfig, options: {
  redirectUri: string; state: string; codeChallenge: string; prompt?: OAuthPrompt;
}): string {
  validateRedirectUri(options.redirectUri);
  if (!options.state || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(options.codeChallenge)) throw new Error('State and S256 challenge are required');
  const url = endpoint(config, '/oauth/authorize');
  const params = new URLSearchParams({ response_type: 'code', client_id: config.clientId,
    redirect_uri: options.redirectUri, state: options.state, code_challenge: options.codeChallenge,
    code_challenge_method: 'S256', scope: 'openid profile email' });
  if (options.prompt) params.set('prompt', options.prompt);
  url.search = params.toString();
  return url.href;
}
export interface CodeExchange { code: string; codeVerifier: string; redirectUri: string }
export function tokenRequest(config: OAuthConfig, options: CodeExchange): { url: URL; body: URLSearchParams } {
  validateRedirectUri(options.redirectUri);
  if (!options.code || !/^[A-Za-z0-9._~-]{43,128}$/.test(options.codeVerifier)) throw new Error('Code and valid PKCE verifier are required');
  return { url: endpoint(config, '/oauth/token'), body: new URLSearchParams({ grant_type: 'authorization_code',
    client_id: config.clientId, code: options.code, code_verifier: options.codeVerifier, redirect_uri: options.redirectUri }) };
}
export async function readOAuthResponse(response: Response): Promise<unknown> {
  if (!response.ok) {
    // Never include issuer descriptions/body: they may echo credentials.
    let error = 'request_failed';
    try { const data = await response.json(); if (typeof data.error === 'string' && /^[a-z_]{1,64}$/.test(data.error)) error = data.error; } catch {}
    throw new OAuthError(error, response.status);
  }
  return response.json();
}
export async function sendTokenRequest(config: OAuthConfig, options: CodeExchange, authorization?: string): Promise<TokenResponse & { expires_in: number }> {
  const { url, body } = tokenRequest(config, options);
  const data = await readOAuthResponse(await fetch(url, { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
    body: body.toString(), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) })) as TokenResponse;
  if (!data || typeof data.access_token !== 'string' || !data.access_token ||
      typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer' ||
      typeof data.expires_in !== 'number' || !Number.isFinite(data.expires_in) || data.expires_in <= 0) throw new Error('Invalid token response');
  return data as TokenResponse & { expires_in: number };
}
export function exchangeCode(config: PublicOAuthConfig, options: CodeExchange) {
  if (config.clientType && config.clientType !== 'public' || 'clientSecret' in config) throw new Error('Confidential clients require @vntez/sdk/server');
  return sendTokenRequest(config, options);
}
export async function sendRefreshTokenRequest(
  config: OAuthConfig,
  refreshToken: string,
  authorization?: string,
): Promise<TokenResponse & { expires_in: number }> {
  if (!refreshToken) throw new Error('refreshToken is required');
  const url = endpoint(config, '/oauth/token');
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: config.clientId,
    refresh_token: refreshToken,
  });
  const data = await readOAuthResponse(await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
    body: body.toString(),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })) as TokenResponse;
  if (!data || typeof data.access_token !== 'string' || !data.access_token ||
      typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer' ||
      typeof data.expires_in !== 'number' || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
    throw new Error('Invalid token response');
  }
  return data as TokenResponse & { expires_in: number };
}
export function refreshAccessToken(config: PublicOAuthConfig, refreshToken: string) {
  if (config.clientType && config.clientType !== 'public' || 'clientSecret' in config) {
    throw new Error('Confidential clients require @vntez/sdk/server');
  }
  return sendRefreshTokenRequest(config, refreshToken);
}
export async function sendRevokeRequest(
  config: OAuthConfig,
  token: string,
  authorization?: string,
): Promise<void> {
  if (!token) return;
  const url = endpoint(config, '/oauth/revoke');
  const body = new URLSearchParams({ client_id: config.clientId, token });
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
    body: body.toString(),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}
export function revokeToken(config: PublicOAuthConfig, token: string) {
  if (config.clientType && config.clientType !== 'public' || 'clientSecret' in config) {
    throw new Error('Confidential clients require @vntez/sdk/server');
  }
  return sendRevokeRequest(config, token);
}
export async function getUserInfo(config: OAuthConfig, accessToken: string): Promise<OAuthUserInfo> {
  const url = endpoint(config, '/oauth/userinfo');
  url.searchParams.set('app_id', config.clientId);
  const data = await readOAuthResponse(await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) })) as OAuthUserInfo;
  if (!data || typeof data.sub !== 'string' || !data.sub) throw new Error('Invalid UserInfo response');
  return data;
}
export function normalizeUserInfo(user: OAuthUserInfo): VntezUser {
  return { ...user, id: user.sub, email: user.email ?? '', avatar: user.avatar ?? user.picture ?? undefined,
    roles: Array.isArray(user.roles) ? user.roles : [], permissions: Array.isArray(user.permissions) ? user.permissions : [] };
}
export function createLogoutUrl(config: OAuthConfig, options: {
  endpoint: '/oauth/logout' | '/auth/logout'; redirectUri?: string;
}): string {
  const url = endpoint(config, options.endpoint);
  if (options.redirectUri) { validateRedirectUri(options.redirectUri); url.searchParams.set('post_logout_redirect_uri', options.redirectUri); }
  return url.href;
}
