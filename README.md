# @vntez/sdk

Zero-dependency TypeScript SDK for **VNTEZ Platform** — modular auth, RBAC, batched analytics, Next.js auth routes, R2 Upload, Remote Config, and offline JWT verification.

Built for modern Browsers, Next.js App Router, Node.js 18+, Cloudflare Workers, and Bun.

---

## Installation

```bash
bun add github:vntez-labs/vntez-sdk-ts#v0.3.1
# or
npm install github:vntez-labs/vntez-sdk-ts#v0.3.1
```

The `v0.3.1` release is available from GitHub with its built package files included.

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

### What each option controls

| Option | Required | Default | Purpose |
|---|---:|---|---|
| `clientId` | Yes | — | OAuth app ID registered with VNTEZ IAM. Identifies this client during authorize, token exchange, and userinfo requests. |
| `clientSecret` | No | omitted | Set only for a **confidential** client. The server sends it with HTTP Basic. Omit for **public** clients; never put it in browser code. |
| `iamUrl` | No | `https://vntez-iam.vercel.app` | Base URL of the IAM issuer; override for staging or a self-hosted deployment. |
| `sessionSecret` | Yes | — | Server-only encryption secret for session and OAuth transaction cookies. Minimum 16 characters; use a random value and share it across app instances. |
| `basePath` | No | `/api/auth` | Prefix where the catch-all route is mounted. Register `${origin}${basePath}/callback` in IAM. |
| `defaultRedirect` | No | `/` | Local fallback after login when no safe `?redirect=/...` target was provided. |
| `postLogoutPath` | No | `/login` | Local page used as the return destination after IAM logout. |
| `cookiePrefix` | No | `vntez` | Prefix for `${prefix}_session` and `${prefix}_oauth_tx`; customize it to avoid cookie-name collisions. |

For public clients, `clientId` and `sessionSecret` are still required; only `clientSecret` is omitted. The `!` after `process.env.X` is a TypeScript assertion, not a runtime check that the variable exists.

### Routes served automatically

| Method & Path | Behavior |
|---|---|
| `GET /api/auth/login` | Creates S256 PKCE transaction, stores encrypted HttpOnly cookie (`vntez_oauth_tx`), redirects to `/oauth/authorize`. Supports `?redirect=/path` and `?prompt=login\|select_account\|consent`. |
| `GET /api/auth/callback` | Validates timing-safe `state`, exchanges `code` for `access_token` + `refresh_token`, fetches `/oauth/userinfo`, seals AES-256-GCM HttpOnly session cookie (`vntez_session`), redirects to target. |
| `GET /api/auth/me` | Reads session cookie, **automatically rotates `refresh_token`** when `< 60s` remains, updates `Set-Cookie`, returns `{ authenticated: boolean, user: VntezUser \| null }`. |
| `POST /api/auth/refresh` | Explicitly rotates tokens and updates the session cookie. |
| `POST /api/auth/logout` | Enforces same-origin CSRF, attempts to revoke `refresh_token`, always clears the local cookie, and returns `{ success: true, revoked, logoutUrl }`. If IAM is unavailable, `revoked` is `false` but local logout still completes. |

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

## 3. Modular SDK Client (`@vntez/sdk`)

```ts
import { Vntez } from '@vntez/sdk';

const vntez = new Vntez({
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

`Vntez` is the SDK root; `auth`, `config`, `upload`, and `analytics` are modules. A zero-argument instance can be configured before the first module is accessed:

```ts
const vntez = new Vntez();
vntez.configure({ appId: 'your-app-id' });
await vntez.auth.signIn();
```

The root can be constructed at module scope during server rendering because modules are lazy. Access browser `vntez.auth` only in browser code; Next.js server routes should use `@vntez/sdk/next`.

`VntezClient` remains exported as a compatibility alias.

### Analytics: explicit events and bounded batches

The SDK does not capture clicks, form values, or arbitrary browser activity. Call `page()` for a page view and `track()` for product events:

```ts
vntez.analytics.page('/pricing');
vntez.analytics.track('checkout_completed', { plan: 'pro' });
await vntez.analytics.flush();
```

```mermaid
flowchart LR
  A[page or track call] --> Q[bounded in-memory queue]
  Q -->|20 events or 5 seconds| B[POST collect/batch]
  Q -->|pagehide| S[best-effort sendBeacon]
  B --> D[deduplicate by event ID]
  S --> D
```

Configure the module with the Analytics Worker origin and public project key:

```ts
const vntez = new Vntez({
  appId: 'your-iam-client-id',
  analytics: {
    endpoint: 'https://analytics.example.com',
    projectKey: 'vntez_pk_public_project_key',
  },
});
```

Defaults: send at 20 events or every 5 seconds, cap the request body at 48 KB, and keep up to 500 events in memory. Failed `fetch` batches retry with bounded backoff and reuse event IDs. The queue is not persisted across reloads; `sendBeacon` is best-effort and has no acknowledgement. The public key identifies a project and does not grant management access. `optOut()` stops collection and discards queued events; call `optIn()` only after the host app has consent. Paths omit query strings and fragments. Do not send credentials, contact details, raw IPs, or form contents.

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

## 5. Offline access-token verification (`@vntez/sdk/verify`)

VNTEZ API services can verify signed tokens locally instead of calling IAM for every request. The verifier accepts RS256 tokens only. It caches JWKS and bounds remote JWKS requests with a three-second timeout by default; pass a public JWKS snapshot for cold Workers that must verify tokens while IAM is unavailable.

```ts
import { createVntezJwtVerifier } from '@vntez/sdk/verify';

// Construct once at module scope, not once per request.
const verifier = createVntezJwtVerifier({
  issuer: 'https://vntez-iam.example.com',
  audience: 'your-api-client-id',
  jwksUrl: 'https://vntez-iam.example.com/.well-known/jwks.json',
  // jwks: JSON.parse(env.VNTEZ_IAM_JWKS), // optional pinned public keys
});

const claims = await verifier.verifyRequest(request);
```

```mermaid
sequenceDiagram
  participant Client
  participant IAM
  participant API as VNTEZ API
  participant Cache as JWKS cache
  Client->>IAM: Login or refresh
  IAM-->>Client: RS256 access token
  Client->>API: Request with Bearer token
  API->>Cache: Read local public key
  API->>API: Verify signature, issuer, audience, and expiry
  Note over API,IAM: No IAM call per API request
```

During an IAM outage, unexpired tokens remain verifiable while the service has a cached or pinned key. New login and refresh still need IAM. Permission changes can remain stale until token expiry. Browser `auth.can()` is for UI decisions only; enforce authorization on the server too.

---

## Development & Verification

```bash
bun run typecheck
bun run test   # builds CJS, ESM, DTS, IIFE + strict type tests + bun test
```

## License

MIT © Hoàng Nam (@hnamhocit)
