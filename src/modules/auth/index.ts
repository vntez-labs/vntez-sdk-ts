import { BrowserStorage } from '../../core/browser-storage';
import { safeJsonParse } from '../../core/safe-json';
import {
  createPkce,
  createAuthorizationUrl,
  exchangeCode,
  refreshAccessToken,
  revokeToken,
  getUserInfo,
  normalizeUserInfo,
  createLogoutUrl,
  OAuthError,
  type OAuthPrompt,
} from './oauth';
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  isGlobalAdmin,
} from './permissions';
import type { VntezUser } from '../../types';

type Transaction = { verifier: string; redirectUri: string; expiresAt: number };
type Session = { accessToken: string; refreshToken?: string; user: VntezUser; expiresAt: number };
const TRANSACTION_LIFETIME = 300000;

export class AuthModule {
  private readonly config: { clientId: string; iamUrl: string };
  private readonly sessionStorage: BrowserStorage;
  private readonly localStorage: BrowserStorage;
  private readonly prefix: string;

  constructor(config: { appId: string; iamUrl?: string }) {
    this.config = { clientId: config.appId, iamUrl: config.iamUrl || 'https://vntez-iam.vercel.app' };
    this.prefix = `vntez:${encodeURIComponent(config.appId)}:`;
    this.sessionStorage = new BrowserStorage('session');
    this.localStorage = new BrowserStorage('local');
  }

  async signIn(options?: { redirectUri?: string; prompt?: OAuthPrompt }): Promise<void> {
    if (typeof window === 'undefined') throw new Error('signIn can only be called in a browser environment');
    const requested = options?.redirectUri || window.location.origin;
    const redirectUri = requested.startsWith('/') ? new URL(requested, window.location.origin).href : requested;
    const { verifier, challenge, state } = await createPkce();
    const url = createAuthorizationUrl(this.config, { redirectUri, state, codeChallenge: challenge, prompt: options?.prompt });
    this.pruneTransactions();
    this.sessionStorage.setItem(this.transactionKey(state), JSON.stringify({ verifier, redirectUri, expiresAt: Date.now() + TRANSACTION_LIFETIME }));
    window.location.href = url;
  }

  async handleCallback(redirectUri?: string): Promise<{ accessToken: string; refreshToken?: string; user: VntezUser }> {
    if (typeof window === 'undefined') throw new Error('handleCallback can only be called in a browser environment');
    const params = new URLSearchParams(window.location.search);
    if (['state', 'code', 'error'].some(key => params.getAll(key).length > 1)) throw new Error('Duplicate OAuth callback parameters');
    const state = params.get('state');
    if (!state) throw new Error('CSRF state mismatch');
    const key = this.transactionKey(state);
    const tx = safeJsonParse<Transaction>(this.sessionStorage.getItem(key));
    this.sessionStorage.removeItem(key);
    if (!tx || !Number.isFinite(tx.expiresAt) || tx.expiresAt <= Date.now() || tx.expiresAt > Date.now() + TRANSACTION_LIFETIME) throw new Error('Invalid or expired OAuth transaction');
    if (redirectUri && (redirectUri.startsWith('/') ? new URL(redirectUri, window.location.origin).href : redirectUri) !== tx.redirectUri) throw new Error('Redirect URI mismatch');
    if (params.has('error')) throw new OAuthError(/^[a-z_]{1,64}$/.test(params.get('error')!) ? params.get('error')! : 'authorization_failed');
    const code = params.get('code');
    if (!code) throw new Error('Missing authorization code in URL');
    const startedAt = Date.now();
    const token = await exchangeCode(this.config, { code, codeVerifier: tx.verifier, redirectUri: tx.redirectUri });
    const user = normalizeUserInfo(await getUserInfo(this.config, token.access_token));
    const expiresAt = startedAt + token.expires_in * 1000;
    if (expiresAt <= Date.now()) throw new Error('Token expired during authentication');
    this.localStorage.setItem(this.prefix + 'session', JSON.stringify({
      accessToken: token.access_token,
      ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
      user,
      expiresAt,
    }));
    return {
      accessToken: token.access_token,
      ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
      user,
    };
  }

  async refresh(): Promise<{ accessToken: string; refreshToken?: string; user: VntezUser }> {
    const raw = safeJsonParse<Session>(this.localStorage.getItem(this.prefix + 'session'));
    if (!raw?.refreshToken) throw new Error('No refresh token available');
    const startedAt = Date.now();
    const token = await refreshAccessToken(this.config, raw.refreshToken);
    const user = normalizeUserInfo(await getUserInfo(this.config, token.access_token));
    const expiresAt = startedAt + token.expires_in * 1000;
    const nextRefresh = token.refresh_token || raw.refreshToken;
    this.localStorage.setItem(this.prefix + 'session', JSON.stringify({
      accessToken: token.access_token,
      refreshToken: nextRefresh,
      user,
      expiresAt,
    }));
    return { accessToken: token.access_token, refreshToken: nextRefresh, user };
  }

  async signOut(redirectUrl?: string): Promise<void> {
    const raw = safeJsonParse<Session>(this.localStorage.getItem(this.prefix + 'session'));
    this.localStorage.removeItem(this.prefix + 'session');
    for (const key of this.sessionStorage.keys()) if (key.startsWith(this.prefix + 'transaction:')) this.sessionStorage.removeItem(key);
    if (raw?.refreshToken) {
      try {
        await revokeToken(this.config, raw.refreshToken);
      } catch {
        // Local sign-out must still finish if IAM cannot confirm revocation.
      }
    }
    if (typeof window !== 'undefined') window.location.href = createLogoutUrl(this.config, {
      endpoint: '/oauth/logout', redirectUri: new URL(redirectUrl || window.location.origin, window.location.origin).href,
    });
  }

  getToken(): string | null { return this.readSession()?.accessToken ?? null; }
  getRefreshToken(): string | null { return this.readSession()?.refreshToken ?? null; }
  getUser(): VntezUser | null { return this.readSession()?.user ?? null; }
  isAuthenticated(): boolean { return this.getToken() !== null; }

  can(permission: string): boolean { return hasPermission(this.getUser(), permission); }
  canAny(permissions: readonly string[]): boolean { return hasAnyPermission(this.getUser(), permissions); }
  canAll(permissions: readonly string[]): boolean { return hasAllPermissions(this.getUser(), permissions); }
  hasRole(role: string): boolean { return hasRole(this.getUser(), role); }
  isAdmin(): boolean { return isGlobalAdmin(this.getUser()); }

  private readSession(): Session | null {
    try {
      const key = this.prefix + 'session';
      const session = safeJsonParse<Session>(this.localStorage.getItem(key));
      if (!session || typeof session.accessToken !== 'string' || !session.accessToken || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) {
        this.localStorage.removeItem(key);
        return null;
      }
      return session;
    } catch { return null; }
  }
  private transactionKey(state: string): string { return this.prefix + 'transaction:' + state; }
  private pruneTransactions(): void {
    for (const key of this.sessionStorage.keys()) {
      if (!key.startsWith(this.prefix + 'transaction:')) continue;
      const tx = safeJsonParse<Transaction>(this.sessionStorage.getItem(key));
      if (!tx || !Number.isFinite(tx.expiresAt) || tx.expiresAt <= Date.now()) this.sessionStorage.removeItem(key);
    }
  }
}
