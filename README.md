# @vntez/sdk

Zero-dependency TypeScript SDK for **VNTEZ Platform** — OAuth 2.0 PKCE + Refresh Token Rotation + RBAC + Zero-Boilerplate Next.js/Web Auth Handler + R2 Upload + Remote Config.

Built for modern Browsers, Next.js App Router, Node.js 18+, Cloudflare Workers, and Bun.

---

## Installation

```bash
bun add @vntez/sdk
# or
npm install @vntez/sdk
```

---

## 1. Zero-Boilerplate Next.js / Web-Standard Auth (`@vntez/sdk/next`)

Mount **one** catch-all route (`app/api/auth/[...vntez]/route.ts`) to replace all manual login, callback, session, refresh, and logout boilerplate. When VNTEZ IAM evolves, simply upgrade `@vntez/sdk` — no client route rewrites required.

```ts
// app/api/auth/[...vntez]/route.ts
import { createVntezAuthHandler } from '@vntez/sdk/next';

export const auth = createVntezAuthHandler({
  clientId: process.env.VNTEZ_CLIENT_ID!,
  clientSecret: process.env.VNTEZ_CLIENT_SECRET, // omit for public clients
  iamUrl: process.env.VNTEZ_IAM_URL,             // default: 'https://vntez-iam.vercel.app'
  sessionSecret: process.env.VNTEZ_SESSION_SECRET!, // >= 16 chars (AES-256-GCM)
  basePath: '/api/auth',                         // default: '/api/auth'
  defaultRedirect: '/',                          // default: '/'
  postLogoutPath: '/login',                      // default: '/login'
  cookiePrefix: 'vntez',                         // default: 'vntez'
});

export const { GET, POST } = auth;
```

### Routes served automatically

| Method & Path | Behavior |
|---|---|
| `GET /api/auth/login` | Creates S256 PKCE transaction, stores encrypted HttpOnly cookie (`vntez_oauth_tx`), redirects to `/oauth/authorize`. Supports `?redirect=/path` and `?prompt=login\|select_account\|consent`. |
| `GET /api/auth/callback` | Validates timing-safe `state`, exchanges `code` for `access_token` + `refresh_token`, fetches `/oauth/userinfo`, seals AES-256-GCM HttpOnly session cookie (`vntez_session`), redirects to target. |
| `GET /api/auth/me` | Reads session cookie, **automatically rotates `refresh_token`** when `< 60s` remains, updates `Set-Cookie`, returns `{ authenticated: boolean, user: VntezUser \| null }`. |
| `POST /api/auth/refresh` | Explicitly rotates tokens and updates the session cookie. |
| `POST /api/auth/logout` | Enforces same-origin CSRF check, **revokes `refresh_token`** via `POST /oauth/revoke`, clears session cookie, returns `{ success: true, logoutUrl }` for RP-Initiated SSO logout. |

### Server Guards (`auth.getSession`, `requireAuth`, `requirePermission`, `requireRole`)

```ts
import { auth } from '@/app/api/auth/[...vntez]/route';

export async function POST(req: Request) {
  const guard = await auth.requirePermission(req, 'apps:write');
  if (!guard.authorized) {
    return Response.json({ error: guard.error }, { status: guard.status });
  }
  // guard.user, guard.accessToken, guard.refreshed, guard.setCookieHeader
  return Response.json({ ok: true, actor: guard.user.id });
}
```

---

## 2. Universal RBAC Permission Utilities (`@vntez/sdk` & `@vntez/sdk/server`)

Available in both browser and server bundles:

```ts
import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  hasRole,
  hasAnyRole,
  isGlobalAdmin,
} from '@vntez/sdk';

hasPermission(user, 'apps:write');          // supports exact, '*:*', 'apps:*', '*:read', 'appId:*:*'
hasAnyPermission(user, ['apps:read', 'apps:write']);
hasAllPermissions(user, ['apps:read', 'users:read']);
hasRole(user, 'admin');
hasAnyRole(user, ['admin', 'developer']);
isGlobalAdmin(user);                        // true when app_id == null and role includes 'admin'
```

---

## 3. Browser SPA Client (`@vntez/sdk`)

```ts
import { VntezClient } from '@vntez/sdk';

const vntez = new VntezClient({
  appId: 'your-app-id',
  iamUrl: 'https://vntez-iam.vercel.app', // optional
  uploadUrl: 'https://upload.vntez.com',  // optional
});

// Sign in (supports optional OIDC prompt)
await vntez.auth.signIn({
  redirectUri: 'https://yourapp.com/callback',
  prompt: 'select_account', // optional: 'login' | 'select_account' | 'consent'
});

// Handle OAuth callback
const { accessToken, refreshToken, user } = await vntez.auth.handleCallback();

// Rotate tokens using stored refreshToken
const refreshed = await vntez.auth.refresh();

// RBAC checks
vntez.auth.can('apps:write');
vntez.auth.canAny(['apps:read', 'apps:write']);
vntez.auth.canAll(['apps:read', 'users:read']);
vntez.auth.hasRole('developer');
vntez.auth.isAdmin();

// Sign out (revokes refresh_token + redirects to IAM /oauth/logout)
vntez.auth.signOut('https://yourapp.com/login');
```

### Remote Config & R2 Upload

```ts
// Remote Config
const rc = await vntez.config.get<{ maintenance_mode: boolean }>();

// R2 Upload
const uploaded = await vntez.upload.single(file, 'avatar.png');
const mp = await vntez.upload.createMultipart('video.mp4', 'video/mp4', file.size);
const part = await vntez.upload.uploadPart(mp.uploadId, mp.key, 1, chunk);
await vntez.upload.completeMultipart(mp.uploadId, mp.key, [{ partNumber: 1, etag: part.etag }]);
```

---

## 4. Low-Level Stateless Server API (`@vntez/sdk/server`)

Server-only entrypoint (blocked from browser bundles by `package.json` exports):

```ts
import {
  createPkce,
  createAuthorizationUrl,
  exchangeCode,
  refreshToken,
  revokeToken,
  getUserInfo,
  normalizeUserInfo,
  createLogoutUrl,
  sealSession,
  unsealSession,
  parseCookies,
  serializeCookie,
} from '@vntez/sdk/server';
```

- Confidential clients pass `{ clientType: 'confidential', clientId, clientSecret, iamUrl }` (uses HTTP Basic Auth).
- Public clients pass `{ clientType: 'public', clientId, iamUrl }` (no secret).

---

## Development & Verification

```bash
bun run typecheck
bun run test   # builds CJS, ESM, DTS, IIFE + strict type tests + bun test
```

## License

MIT © Hoàng Nam (@hnamhocit)
