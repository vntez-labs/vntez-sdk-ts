# SDK architecture

This document describes the source layout and package boundaries for `@vntez/sdk`.

## Source layout

```text
src/
  index.ts                 # public root export for backwards compatibility
  app.ts                   # app registry and app configuration entry point
  auth.ts                  # Auth capability entry point
  analytics.ts             # Analytics capability entry point
  config.ts                # Remote Config capability entry point
  upload.ts                # Upload capability entry point
  next.ts                  # Next.js server entry point
  server.ts                # low-level server entry point
  verify.ts                # JWT verification entry point
  core/
    client.ts              # legacy Vntez facade over capabilities
    browser-storage.ts     # browser storage adapter
    safe-json.ts           # defensive JSON parsing
  modules/
    auth/
      index.ts             # browser Auth module
      oauth.ts             # shared OAuth operations
      permissions.ts       # RBAC matcher
      pkce.ts              # PKCE verifier/challenge/state generation
    analytics/             # explicit event capture and batch delivery
    config/                # Remote Config client
    upload/                # R2 upload client
    server/
      index.ts             # low-level server entry implementation
      next-handler.ts      # catch-all auth handler and route guards
      next-shared.ts       # handler options, session types, HTTP helpers
      session-crypto.ts    # encrypted cookie payload helpers
    verify/                # offline RS256 verifier
  types/                   # public shared SDK types
```

The files at `src/` are package entry points. Implementation belongs under `core/` or `modules/<capability>/`, where each folder has one clear owner. Avoid catch-all folders and files. Shared code should have a domain name and a second real caller before it moves out of its capability.

## Import and runtime boundaries

| Package import | Source entry | Boundary |
|---|---|---|
| `@vntez/sdk` | `src/index.ts` | Compatibility API; exposes all browser capabilities and common helpers. |
| `@vntez/sdk/app` | `src/app.ts` | App config and registry; does not import Auth, Analytics, Upload, or Remote Config implementations. |
| `@vntez/sdk/auth` | `src/auth.ts` | Browser Auth capability. |
| `@vntez/sdk/analytics` | `src/analytics.ts` | Analytics capability. |
| `@vntez/sdk/config` | `src/config.ts` | Remote Config capability. |
| `@vntez/sdk/upload` | `src/upload.ts` | Upload capability; reads the current app Auth token on demand. |
| `@vntez/sdk/next` | `src/next.ts` | Server-only request handler and guards. |
| `@vntez/sdk/server` | `src/server.ts` | Server-only OAuth, session, permission, and verifier helpers. |
| `@vntez/sdk/verify` | `src/verify.ts` | Server-only RS256 verifier. |

The modular API follows an app registry pattern. `initializeApp` creates an app container; `getAuth`, `getAnalytics`, `getConfig`, and `getUpload` create and cache their own capability the first time each is requested. Keep those entry points narrow. The legacy root `Vntez` facade in `core/client.ts` delegates to the same cached modules.

Server entry points use Node crypto and are blocked from browser resolution in `package.json`. Do not import `server`, `next`, or `verify` implementations from browser capability modules.

## Configuration and naming

- Use `clientId` for new IAM configuration. `appId` is a compatibility alias and should not be used in new examples.
- Use `Vntez` as the root class and `VntezClient` only as the deprecated alias.
- Prefix public SDK types with `Vntez` when that avoids collisions (`VntezConfig`, `VntezUser`, `VntezAnalyticsEvent`). Keep function and field names in lower camel case.
- Prefer Web Platform APIs already available in supported runtimes. The package currently has no runtime dependencies; do not add a library for behavior the platform provides.
- Keep public types and runtime behavior in the same capability. Export through the relevant entry point and the root only when compatibility requires it.

## Adding or changing a capability

1. Put implementation and its local types under `src/modules/<capability>/`.
2. Add a small public entry point at `src/<capability>.ts` if consumers need a subpath import.
3. Wire the app registry through `VntezApp._getModule` so each app gets one cached instance.
4. Keep the registry file independent of capability implementations. This preserves small app-only bundles.
5. Add or update `package.json` exports and the `build` entry list for each public subpath.
6. Update the relevant VNTEZ Docs pages when the public contract changes. Keep `README.md` as the short install/navigation page, and update `ARCHITECTURE.md` or `HANDOVER.md` when source boundaries or repository state change.
7. Keep CJS, ESM, and declaration output aligned. Add type coverage to the existing ESM/CJS fixtures when an export changes.

## Build outputs and verification

`tsup` builds CJS, ESM, and declaration files into `dist/`. It also builds the root IIFE bundle as `dist/index.global.js`. Package exports in `package.json` are the contract for installed consumers; source-only imports are not public API.

```bash
bun run typecheck
bun run build
bun run test
```

`bun run test` rebuilds `dist/`, checks the ESM and CJS type fixtures, then runs Bun tests. Since `dist/` is included in the package, rebuild it after source changes and review the generated diff before release.
