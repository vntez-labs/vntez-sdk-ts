# SDK handover

## Current state

- Npm currently serves `@vntez/sdk@0.5.0`, including modular Remote Config and Upload entry points and the follow-up security fixes in this checkout.
- The modular imports are `@vntez/sdk/app`, `/auth`, `/analytics`, `/config`, and `/upload`. The root `@vntez/sdk` API and `VntezClient` alias remain for compatibility.
- `initializeApp` owns the named app registry. Capability entry points create and cache modules lazily per app.
- Public package entry points stay in `src/`; implementations live in `src/core/` and `src/modules/<capability>/`.
- `ARCHITECTURE.md` documents import boundaries, naming, and the process for adding a capability.
- `README.md` is the install and documentation landing page; VNTEZ Docs owns user-facing guides and API explanations. Verify package API claims against `src/`, `package.json`, and generated `dist/` declarations.

## Continue safely

1. Read `ARCHITECTURE.md`, this handover, and the target capability's files before editing.
2. Check `git status --short` first. Preserve local changes, especially the v0.5.0 package metadata, source, README, tests, and generated `dist/` artifacts.
3. Keep `src/app.ts` free of feature imports. App-only imports should not bundle feature implementations; each modular entry should include only its capability and shared core.
4. Keep `clientId` as the name in new API and docs. Retain `appId` only as the compatibility input.
5. Update package exports, build inputs, type fixtures, and VNTEZ Docs together when changing a public entry point. Keep the README focused on installation and Docs links.
6. Run `bun run typecheck` and `bun run build` for source changes. Run `bun run test` when test coverage or runtime behavior needs verification.

## Cross-repository docs

Developer Docs live in `~/Workspace/frontend/vntez/apps/docs`. Its four localized `vntez-iam/sdk` pages are prepared for the `0.5.0` modular imports and own SDK usage/security guidance; the four `vntez-analytics/sdk-ingestion` pages own browser collection guidance. Keep local source changes distinct from published package behavior, and do not imply local report routes are deployed.

## Release boundary

Local work does not authorize a push or npm publish. Before release, confirm package version, generated CJS/ESM/types, export paths, README examples, and the public compatibility surface. Publishing and pushing require the owner's explicit request.
