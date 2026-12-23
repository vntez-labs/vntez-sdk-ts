import { afterEach, describe, expect, test } from 'bun:test';
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  isGlobalAdmin,
} from '../src/modules/auth/permissions';
import { sealSession, unsealSession } from '../src/modules/server/session-crypto';
import { createVntezAuthHandler } from '../src/next';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('Universal RBAC permission utilities', () => {
  test('matches exact, 2-part wildcard, 3-part app wildcard, and global wildcard', () => {
    const dev = {
      roles: ['developer'],
      permissions: ['apps:read', 'storage:*', 'solotype:lessons:*', 'docs:read:self'],
    };
    expect(hasPermission(dev, 'apps:read')).toBe(true);
    expect(hasPermission(dev, 'apps:delete')).toBe(false);
    expect(hasPermission(dev, 'storage:upload')).toBe(true);
    expect(hasPermission(dev, 'solotype:lessons:write')).toBe(true);
    expect(hasPermission(dev, 'solotype:billing:read')).toBe(false);
    expect(hasAnyPermission(dev, ['apps:delete', 'apps:read'])).toBe(true);
    expect(hasAllPermissions(dev, ['apps:read', 'storage:delete'])).toBe(true);
    expect(hasAllPermissions(dev, ['apps:read', 'users:delete'])).toBe(false);

    const admin = { roles: ['admin'], permissions: ['*:*'], app_id: null };
    expect(hasPermission(admin, 'anything:delete')).toBe(true);
    expect(hasRole(admin, 'admin')).toBe(true);
    expect(isGlobalAdmin(admin)).toBe(true);
    expect(isGlobalAdmin({ roles: ['admin'], permissions: [], app_id: 'solotype' })).toBe(false);
  });
});

describe('AES-256-GCM session crypto', () => {
  const secret = 'super-secret-session-key-at-least-32-chars';

  test('seals and unseals payloads and rejects tampering or wrong purpose', () => {
    const sealed = sealSession({ sub: 'u1', token: 'abc' }, secret, 'session');
    expect(unsealSession<{ sub: string }>(sealed, secret, 'session')).toEqual({ sub: 'u1', token: 'abc' });
    expect(unsealSession(sealed, secret, 'oauth-tx')).toBeNull();
    expect(unsealSession(sealed, 'different-secret-key-at-least-32-chars', 'session')).toBeNull();
    expect(unsealSession(sealed + 'tamper', secret, 'session')).toBeNull();
  });
});

describe('@vntez/sdk/next catch-all auth handler', () => {
  const secret = 'super-secret-session-key-at-least-32-chars';
  const auth = createVntezAuthHandler({
    clientId: 'vntez-console',
    clientSecret: 'vntez_sec_test123',
    iamUrl: 'https://iam.vntez.test',
    sessionSecret: secret,
  });

  test('full login -> callback -> me -> auto-refresh -> requirePermission -> logout lifecycle', async () => {
    // 1. GET /api/auth/login?prompt=select_account&redirect=/apps
    const loginRes = await auth.GET(
      new Request('https://console.vntez.test/api/auth/login?prompt=select_account&redirect=/apps'),
    );
    expect(loginRes.status).toBe(302);
    const authLocation = new URL(loginRes.headers.get('location')!);
    expect(authLocation.origin).toBe('https://iam.vntez.test');
    expect(authLocation.pathname).toBe('/oauth/authorize');
    expect(authLocation.searchParams.get('prompt')).toBe('select_account');
    expect(authLocation.searchParams.get('code_challenge_method')).toBe('S256');
    const state = authLocation.searchParams.get('state')!;
    const txCookie = loginRes.headers.get('set-cookie')!.split(';')[0]!;
    expect(txCookie.startsWith('vntez_oauth_tx=')).toBe(true);

    // 2. GET /api/auth/callback
    const fetchCalls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      fetchCalls.push(`${init?.method || 'GET'} ${url}`);
      if (url.endsWith('/oauth/token')) {
        const body = String(init?.body || '');
        if (body.includes('grant_type=refresh_token')) {
          return new Response(
            JSON.stringify({
              access_token: 'rotated_access_token',
              refresh_token: 'vntez_rt_rotated',
              token_type: 'Bearer',
              expires_in: 3600,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            access_token: 'initial_access_token',
            refresh_token: 'vntez_rt_initial',
            token_type: 'Bearer',
            expires_in: 30, // short enough (< 60s buffer) to trigger auto-refresh on next /me
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/oauth/userinfo')) {
        return new Response(
          JSON.stringify({
            sub: 'user-1',
            email: 'admin@vntez.net',
            name: 'Admin',
            roles: ['admin'],
            permissions: ['apps:read', 'apps:write'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/oauth/revoke')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const cbRes = await auth.GET(
      new Request(`https://console.vntez.test/api/auth/callback?code=code123&state=${encodeURIComponent(state)}`, {
        headers: { cookie: txCookie },
      }),
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toBe('https://console.vntez.test/apps');
    const setCookies = cbRes.headers.getSetCookie();
    const sessionCookie = setCookies.find((c) => c.startsWith('vntez_session='))!.split(';')[0]!;
    expect(sessionCookie).toBeTruthy();

    const callsBeforeCrossOriginRefresh = fetchCalls.length;
    const crossOriginRefresh = await auth.POST(
      new Request('https://console.vntez.test/api/auth/refresh', {
        method: 'POST',
        headers: { cookie: sessionCookie, origin: 'https://untrusted.console.vntez.test' },
      }),
    );
    expect(crossOriginRefresh.status).toBe(403);
    expect(fetchCalls.length).toBe(callsBeforeCrossOriginRefresh);

    // 3. GET /api/auth/me -> triggers transparent refresh because expires_in=30s < 60s buffer
    const meRes = await auth.GET(
      new Request('https://console.vntez.test/api/auth/me', {
        headers: { cookie: sessionCookie },
      }),
    );
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { authenticated: boolean; user: { email: string } };
    expect(meBody.authenticated).toBe(true);
    expect(meBody.user.email).toBe('admin@vntez.net');
    const rotatedCookie = meRes.headers.get('set-cookie')!.split(';')[0]!;
    expect(rotatedCookie.startsWith('vntez_session=')).toBe(true);

    // 4. requirePermission / requireRole
    const permOk = await auth.requirePermission(
      new Request('https://console.vntez.test/api/apps', { headers: { cookie: rotatedCookie } }),
      'apps:write',
    );
    expect(permOk.authorized).toBe(true);

    const permDenied = await auth.requirePermission(
      new Request('https://console.vntez.test/api/apps', { headers: { cookie: rotatedCookie } }),
      'billing:delete',
    );
    expect(permDenied.authorized).toBe(false);
    if (!permDenied.authorized) expect(permDenied.status).toBe(403);

    // 5. POST /api/auth/logout -> revokes refresh token & returns SSO logoutUrl
    const logoutRes = await auth.POST(
      new Request('https://console.vntez.test/api/auth/logout', {
        method: 'POST',
        headers: { cookie: rotatedCookie, origin: 'https://console.vntez.test' },
      }),
    );
    expect(logoutRes.status).toBe(200);
    const logoutBody = (await logoutRes.json()) as { success: boolean; logoutUrl: string };
    expect(logoutBody.success).toBe(true);
    expect(logoutBody.logoutUrl).toContain('https://iam.vntez.test/oauth/logout');
    expect(fetchCalls.some((c) => c.startsWith('POST https://iam.vntez.test/oauth/revoke'))).toBe(true);
  });
});
