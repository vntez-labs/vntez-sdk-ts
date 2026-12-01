# @vntez/sdk

Zero-dependency TypeScript SDK for VNTEZ Platform. Built for modern Web Browsers, Node.js 18+, Cloudflare Workers, and Bun.

**Features:**
- 🚀 **Zero Runtime Dependencies** - Uses native Web Crypto API & fetch
- 🔐 **OAuth 2.0 PKCE Authentication** - Secure browser-based authentication
- 📦 **Unified Client API** - Simple, consistent interface across all services
- ⚡ **R2 Multipart Upload** - Single & multipart upload with auto-retry
- ⚙️ **Remote Config** - Dynamic configuration management
- 📝 **Full TypeScript Support** - Complete type definitions

---

## Installation

```bash
# Using bun
bun add @vntez/sdk

# Using npm
npm install @vntez/sdk

# Using pnpm
pnpm add @vntez/sdk
```

---

## Quick Start

```typescript
import { VntezClient } from '@vntez/sdk';

// Initialize the client
const vntez = new VntezClient({
  appId: 'your-app-id',
  iamUrl: 'https://vntez-iam.vercel.app',      // optional
  uploadUrl: 'https://upload.vntez.com',       // optional
});

// Use the SDK
console.log(vntez.auth.isAuthenticated()); // Check auth status
```

---

## Core Modules

### 1. Authentication (`vntez.auth`)

Secure OAuth 2.0 PKCE authentication for browser environments.

```typescript
// 1. Sign in (redirects to IAM)
await vntez.auth.signIn({
  redirectUri: 'https://yourapp.com/callback'
});

// 2. Handle callback (on your callback page)
const { accessToken, user } = await vntez.auth.handleCallback();
console.log('User:', user.name, 'Roles:', user.roles);

// 3. Check authentication status
const token = vntez.auth.getToken(); // returns access token or null
const currentUser = vntez.auth.getUser(); // returns user object or null
const isAuth = vntez.auth.isAuthenticated(); // boolean

// 4. Sign out
vntez.auth.signOut('https://yourapp.com'); // redirect after logout
```

### 2. Remote Config (`vntez.config`)

Dynamic configuration management.

```typescript
// Get application configuration
const config = await vntez.config.get<{
  theme: string;
  features: string[];
}>();

if (config.enabled) {
  console.log('Config:', config.config.theme);
  console.log('Features:', config.config.features);
}
```

### 3. File Upload (`vntez.upload`)

Single and multipart file upload with R2 storage.

#### Single File Upload
```typescript
const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
const file = fileInput?.files?.[0];

if (file) {
  const result = await vntez.upload.single(file, 'my-file.jpg');
  console.log('Uploaded:', result.key, result.url);
}
```

#### Multipart Upload (Large Files)
```typescript
// 1. Create multipart upload session
const multipart = await vntez.upload.createMultipart(
  'large-video.mp4',
  'video/mp4',
  1024 * 1024 * 100 // 100MB
);

// 2. Upload parts (in parallel)
const partResults = await Promise.all([
  vntez.upload.uploadPart(multipart.uploadId, multipart.key, 1, chunk1),
  vntez.upload.uploadPart(multipart.uploadId, multipart.key, 2, chunk2),
  // ... more parts
]);

// 3. Complete multipart upload
const completeResult = await vntez.upload.completeMultipart(
  multipart.uploadId,
  multipart.key,
  partResults.map(p => ({ partNumber: p.partNumber, etag: p.etag }))
);

console.log('Completed:', completeResult.url);
```

#### File Operations
```typescript
// Get file info
const info = await vntez.upload.getInfo('uploads/avatar.jpg');
console.log('File size:', info.size, 'Content type:', info.contentType);

// Delete file
const deleteResult = await vntez.upload.delete('uploads/avatar.jpg');
if (deleteResult.success) {
  console.log('File deleted');
}

// Abort multipart upload (if needed)
await vntez.upload.abortMultipart(uploadId, key);
```

#### Uppy Companion Integration
```typescript
const uppyOptions = vntez.upload.getUppyCompanion();
// Use with @uppy/aws-s3 or @uppy/xhr-upload
```

---

## API Reference

### `VntezClient` Configuration
```typescript
interface VntezClientConfig {
  appId: string;                // Your application ID (required)
  iamUrl?: string;             // IAM endpoint (default: 'https://vntez-iam.vercel.app')
  uploadUrl?: string;          // Upload endpoint (default: 'https://upload.vntez.com')
}
```

### Authentication Types
```typescript
interface VntezUser {
  id: string;
  email: string;
  name?: string;
  avatar?: string;
  roles: string[];
  permissions: string[];
  metadata?: Record<string, unknown>;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
}
```

### Upload Types
```typescript
interface SingleUploadResponse {
  success: boolean;
  key: string;
  url: string;
}

interface FileInfo {
  key: string;
  size: number;
  contentType: string;
  lastModified: string;
  etag: string;
  metadata?: Record<string, unknown>;
}
```

---

## Zero-Dependency Architecture

This SDK uses only native browser/Node.js APIs:
- **Crypto**: `crypto.subtle`, `crypto.getRandomValues`
- **HTTP**: `fetch`, `FormData`
- **Storage**: `sessionStorage`, `localStorage` (browser only)

No external dependencies required!

---

## Browser Compatibility

- **Modern Browsers**: Chrome 61+, Firefox 60+, Safari 11+, Edge 79+
- **Node.js**: 18+ (with fetch API support)
- **Cloudflare Workers**: Fully compatible
- **Bun**: Fully compatible

---

## Development

```bash
# Install dependencies
npm install

# Type checking
npm run typecheck

# Build for production
npm run build

# Development watch mode
npm run dev
```

---

## License

MIT © Hoàng Nam (@hnamhocit)

## Stateless OAuth and server clients

Use `@vntez/sdk/server` from server code only. Package exports disable that
entrypoint for browser bundlers; the root entrypoint supports public clients only.
All OAuth operations use native Web APIs, require S256 PKCE, reject HTTP issuer and
redirect URLs except loopback, disable fetch caching and redirects, and bound requests.

```ts
import { createPkce, createAuthorizationUrl, exchangeCode, getUserInfo,
  createLogoutUrl } from '@vntez/sdk/server';

const config = {
  clientType: 'confidential' as const,
  clientId: process.env.VNTEZ_CLIENT_ID!,
  clientSecret: process.env.VNTEZ_CLIENT_SECRET!,
  iamUrl: process.env.VNTEZ_IAM_URL!,
};
const { verifier, challenge, state } = await createPkce();
const redirectUri = 'https://yourapp.com/auth/callback';
const authorizationUrl = createAuthorizationUrl(
  { clientId: config.clientId, iamUrl: config.iamUrl },
  { redirectUri, state, codeChallenge: challenge },
);
// Store state, verifier, redirectUri and a short expiry in an encrypted HttpOnly
// transaction cookie. Redirect to authorizationUrl. On callback, consume the
// transaction and validate state and expiry BEFORE exchanging the code.
const token = await exchangeCode(config, { code: 'callback-code', codeVerifier: verifier, redirectUri });
const user = await getUserInfo({ clientId: config.clientId, iamUrl: config.iamUrl }, token.access_token);
const logoutUrl = createLogoutUrl(
  { clientId: config.clientId, iamUrl: config.iamUrl },
  { endpoint: '/oauth/logout', redirectUri: 'https://yourapp.com' },
);
```

Confidential exchange uses `client_secret_basic` (form-encoded credentials before
Base64 encoding). Public clients omit `clientType` or use `public` and never supply
a secret. The stateless API does not store tokens, validate callback transactions,
manage application sessions, or implement refresh tokens. Those remain caller duties.
`getUserInfo` returns IAM's `sub`-based profile; `normalizeUserInfo` supplies the legacy
`id`, email and roles/permissions defaults for browser consumers.

The existing browser API signatures are unchanged. Storage is now namespaced by
application ID; unscoped legacy sessions are intentionally not migrated because
ownership and expiry cannot be established. Existing users must sign in again.
Transactions are indexed by random state, expire after five minutes, retain the
exact authorization redirect URI, and are consumed once. Callback errors consume
the matching transaction. `getToken`, `getUser` and `isAuthenticated` expire together;
token presence is still not a server-side authorization check. Logout clears all
pending transactions for that app and explicitly uses `/oauth/logout` (supported
by IAM Worker and IAM Web); stateless callers can select `/auth/logout` for Web.

For VNTEZ Web/Console, configure server-only `VNTEZ_CLIENT_TYPE=confidential`,
`VNTEZ_CLIENT_ID`, `VNTEZ_CLIENT_SECRET`, and `VNTEZ_IAM_URL`. Public is the default;
a secret with public mode or a missing secret with confidential mode fails closed.
Retain `SESSION_ENCRYPTION_KEY` for encrypted sessions. Never prefix secrets with
`NEXT_PUBLIC_`, pass them to client components, or serialize them into props.
The local monorepo dependency uses `file:` paths to this unpublished SDK checkout;
it requires this sibling checkout and its built `dist` directory.

Validation: `bun run typecheck` and `bun run test` (builds CJS, ESM, declarations,
and IIFE before running unit, Node smoke, and browser-bundle isolation tests).
