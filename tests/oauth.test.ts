import { test, expect, afterEach } from 'bun:test';
import { createPkce, createAuthorizationUrl, exchangeCode, getUserInfo, normalizeUserInfo, createLogoutUrl, VntezClient } from '../src';
import { exchangeCode as serverExchange } from '../src/server';
const config = { clientId: 'app: +ü', iamUrl: 'https://issuer.test' };
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
test('S256 PKCE and explicit authorization redirect', async () => {
  const pkce = await createPkce();
  expect(pkce.verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
  const url = new URL(createAuthorizationUrl(config, { redirectUri: 'https://app.test/callback?x=1', state: pkce.state, codeChallenge: pkce.challenge }));
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  expect(url.searchParams.get('redirect_uri')).toBe('https://app.test/callback?x=1');
  expect(url.searchParams.has('app_id')).toBe(false);
  expect(() => createAuthorizationUrl(config, { redirectUri: '/callback', state: pkce.state, codeChallenge: pkce.challenge })).toThrow();
});
test('public exchange exact redirect, no secret, bounded requests', async () => {
  const pkce = await createPkce();
  globalThis.fetch = async (url, init) => {
    expect(new URL(url).pathname).toBe('/oauth/token');
    const body = new URLSearchParams(init!.body as string);
    expect(body.get('redirect_uri')).toBe('https://app.test/cb?x=%2f');
    expect(body.get('code_verifier')).toBe(pkce.verifier);
    expect(new Headers(init!.headers).has('Authorization')).toBe(false);
    expect(init!.cache).toBe('no-store'); expect(init!.redirect).toBe('error');
    return Response.json({ access_token: 'token', token_type: 'Bearer', expires_in: 60 });
  };
  expect((await exchangeCode(config, { code: 'code', codeVerifier: pkce.verifier, redirectUri: 'https://app.test/cb?x=%2f' })).access_token).toBe('token');
});
test('confidential Basic uses form-encoded credentials and mandatory PKCE', async () => {
  const pkce = await createPkce();
  globalThis.fetch = async (_, init) => {
    const basic = new Headers(init!.headers).get('Authorization')!;
    const encoded = atob(basic.slice(6)).split(':');
    const decode = (s: string) => decodeURIComponent(s.replace(/\+/g, ' '));
    expect(encoded.map(decode)).toEqual([config.clientId, 's: +ü']);
    expect(new URLSearchParams(init!.body as string).has('client_secret')).toBe(false);
    return Response.json({ access_token: 'token', token_type: 'Bearer', expires_in: 60 });
  };
  const client = { ...config, clientType: 'confidential' as const, clientSecret: 's: +ü' };
  await serverExchange(client, { code: 'code', codeVerifier: pkce.verifier, redirectUri: 'https://app.test/cb' });
  expect(() => serverExchange(client, { code: 'code', codeVerifier: '', redirectUri: 'https://app.test/cb' })).toThrow();
  expect(() => exchangeCode(client as any, { code: 'code', codeVerifier: pkce.verifier, redirectUri: 'https://app.test/cb' })).toThrow();
});
test('UserInfo uses only one audience selector and normalizes legacy user', async () => {
  globalThis.fetch = async (url, init) => {
    expect(new URL(url).searchParams.get('app_id')).toBe(config.clientId);
    expect(new Headers(init!.headers).has('X-App-Id')).toBe(false);
    return Response.json({ sub: 'user', avatar: null, picture: 'pic' });
  };
  expect(normalizeUserInfo(await getUserInfo(config, 'token'))).toMatchObject({ id: 'user', email: '', avatar: 'pic', roles: [], permissions: [] });
});
test('invalid token responses and protocol errors fail without leaking response text', async () => {
  const options = { code: 'code', codeVerifier: 'a'.repeat(43), redirectUri: 'https://app.test/cb' };
  globalThis.fetch = async () => Response.json({ access_token: 'token', token_type: 'Bearer', expires_in: 0 });
  await expect(exchangeCode(config, options)).rejects.toThrow('Invalid token response');
  globalThis.fetch = async () => Response.json({ error: 'invalid_client', error_description: 'SECRET' }, { status: 401 });
  try { await exchangeCode(config, options); throw new Error('expected failure'); } catch (e) { expect(String(e)).toContain('invalid_client'); expect(String(e)).not.toContain('SECRET'); }
});
test('server import and lazy client construction are storage-free', () => {
  const client = new VntezClient({ appId: 'app' });
  expect(client).toBeDefined();
  expect(() => client.auth).toThrow('Browser storage');
  expect(new URL(createLogoutUrl(config, { endpoint: '/oauth/logout', redirectUri: 'https://app.test' })).pathname).toBe('/oauth/logout');
  expect(new URL(createLogoutUrl(config, { endpoint: '/auth/logout' })).pathname).toBe('/auth/logout');
});
