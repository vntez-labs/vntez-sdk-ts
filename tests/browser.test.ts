import { test, expect, beforeEach, afterAll } from 'bun:test';
import { AuthModule } from '../src/modules/auth';
class StorageMock {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}
const originalFetch = globalThis.fetch;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const localStorage = new StorageMock(), sessionStorage = new StorageMock();
const location = { origin: 'https://app.test', href: '', search: '' };
beforeEach(() => {
  localStorage.data.clear(); sessionStorage.data.clear(); location.href = ''; location.search = '';
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location, localStorage, sessionStorage } });
  globalThis.fetch = async (url) => new URL(url).pathname === '/oauth/token'
    ? Response.json({ access_token: 'token', token_type: 'Bearer', expires_in: 60 })
    : Response.json({ sub: 'user', email: 'u@test', avatar: null });
});
afterAll(() => { globalThis.fetch = originalFetch; if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow); else delete (globalThis as any).window; });
async function begin(auth: AuthModule, redirectUri = 'https://app.test/callback?exact=%2f') {
  await auth.signIn({ redirectUri });
  const state = new URL(location.href).searchParams.get('state')!;
  location.search = `?code=code&state=${state}`;
  return state;
}
test('callback retains exact redirect URI and legacy result shape', async () => {
  const auth = new AuthModule({ appId: 'a' });
  const state = await begin(auth);
  const fetchMock = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (new URL(url).pathname === '/oauth/token') expect(new URLSearchParams(init!.body as string).get('redirect_uri')).toBe('https://app.test/callback?exact=%2f');
    return fetchMock(url, init);
  };
  expect(await auth.handleCallback()).toMatchObject({ accessToken: 'token', user: { id: 'user', email: 'u@test' } });
  expect(auth.isAuthenticated()).toBe(true); expect(auth.getUser()?.id).toBe('user');
  location.search = `?code=code&state=${state}`;
  await expect(auth.handleCallback()).rejects.toThrow('transaction');
});
test('applications and concurrent state transactions are isolated; logout clears only own data', async () => {
  const a = new AuthModule({ appId: 'a' }), b = new AuthModule({ appId: 'b' });
  const first = await begin(a); await begin(a); await begin(b);
  location.search = `?code=code&state=${first}`; await a.handleCallback();
  expect(b.getToken()).toBeNull(); expect(sessionStorage.length).toBe(2);
  await a.signOut(); expect(a.getToken()).toBeNull(); expect(sessionStorage.length).toBe(1);
  expect(new URL(location.href).pathname).toBe('/oauth/logout');
});
test('browser sign-out waits for refresh-token revocation before redirecting', async () => {
  const auth = new AuthModule({ appId: 'a' });
  await begin(auth);
  let releaseRevoke!: () => void;
  const revokeGate = new Promise<void>((resolve) => { releaseRevoke = resolve; });
  let revokeStarted = false;
  globalThis.fetch = async (input) => {
    const path = new URL(input as string).pathname;
    if (path === '/oauth/token') return Response.json({ access_token: 'token', refresh_token: 'refresh', token_type: 'Bearer', expires_in: 60 });
    if (path === '/oauth/userinfo') return Response.json({ sub: 'user', email: 'u@test' });
    if (path === '/oauth/revoke') {
      revokeStarted = true;
      await revokeGate;
      return Response.json({ ok: true });
    }
    throw new Error(`Unexpected request: ${path}`);
  };
  await auth.handleCallback();
  location.href = '';
  const signOut = auth.signOut();
  await Promise.resolve();
  expect(revokeStarted).toBe(true);
  expect(location.href).toBe('');
  releaseRevoke();
  await signOut;
  expect(new URL(location.href).pathname).toBe('/oauth/logout');
});
test('unknown state, expired transaction and redirect mismatch fail closed', async () => {
  const auth = new AuthModule({ appId: 'a' });
  location.search = '?code=code&state=wrong'; await expect(auth.handleCallback()).rejects.toThrow();
  await begin(auth); const key = [...sessionStorage.data.keys()][0];
  const tx = JSON.parse(sessionStorage.getItem(key)!); tx.expiresAt = Date.now() - 1; sessionStorage.setItem(key, JSON.stringify(tx));
  await expect(auth.handleCallback()).rejects.toThrow('expired');
  await begin(auth); await expect(auth.handleCallback('https://app.test/different')).rejects.toThrow('Redirect URI mismatch');
});
test('validated OAuth error consumes transaction and never exchanges', async () => {
  const auth = new AuthModule({ appId: 'a' }); const state = await begin(auth);
  globalThis.fetch = async () => { throw new Error('must not fetch'); };
  location.search = `?error=access_denied&error_description=SECRET&state=${state}`;
  await expect(auth.handleCallback()).rejects.toThrow('access_denied'); expect(sessionStorage.length).toBe(0);
});
test('expired token clears profile and authentication status', async () => {
  const auth = new AuthModule({ appId: 'a' }); await begin(auth); await auth.handleCallback();
  const key = [...localStorage.data.keys()][0]; const session = JSON.parse(localStorage.getItem(key)!);
  session.expiresAt = Date.now() - 1; localStorage.setItem(key, JSON.stringify(session));
  expect(auth.getToken()).toBeNull(); expect(auth.getUser()).toBeNull(); expect(auth.isAuthenticated()).toBe(false);
});
