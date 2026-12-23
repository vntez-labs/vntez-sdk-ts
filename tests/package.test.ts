import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
const cwd = process.cwd();
test('Node CJS and ESM server entrypoints run PKCE without browser globals', () => {
  for (const esm of [false, true]) {
    const code = esm
      ? "import { createPkce } from '@vntez/sdk/server'; Object.defineProperty(globalThis, 'crypto', { value: undefined }); console.log((await createPkce()).challenge.length)"
      : "Object.defineProperty(globalThis, 'crypto', { value: undefined }); require('@vntez/sdk/server').createPkce().then(p => console.log(p.challenge.length))";
    const result = spawnSync('node', [...(esm ? ['--input-type=module'] : []), '-e', code], { cwd, encoding: 'utf8' });
    expect(result.status).toBe(0); expect(result.stdout.trim()).toBe('43');
  }
});
test('Remote Config and Upload modular subpaths load and cache by app', () => {
  const code = `import { initializeApp } from '@vntez/sdk/app';
import { getConfig } from '@vntez/sdk/config';
import { getUpload } from '@vntez/sdk/upload';
const app = initializeApp({ clientId: 'subpath-test' }, 'subpath-test');
console.log(getConfig(app) === getConfig(app), getUpload(app) === getUpload(app));`;
  const result = spawnSync('node', ['--input-type=module', '-e', code], { cwd, encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(result.stdout.trim()).toBe('true true');
});
test('public browser bundles have no confidential authentication code', async () => {
  const result = await build({ stdin: { contents: "export { createPkce, VntezClient } from '@vntez/sdk'", resolveDir: cwd }, bundle: true, platform: 'browser', write: false });
  const text = result.outputFiles[0].text;
  expect(text).not.toContain('client_secret_basic');
  expect(text).not.toContain('Basic ');
  expect(text).not.toContain('VNTEZ_CLIENT_SECRET');
  expect(readFileSync('dist/index.global.js', 'utf8')).not.toContain('Basic ');
});
test('server named imports cannot resolve in browser bundles', async () => {
  await expect(build({ stdin: { contents: "import { exchangeCode } from '@vntez/sdk/server'; exchangeCode({ clientSecret: 'SENTINEL_SECRET' }, {})", resolveDir: cwd },
    bundle: true, platform: 'browser', write: false, logLevel: 'silent' })).rejects.toThrow();
});
test('IIFE and SDK client construct without browser storage until a module is accessed', () => {
  const sandbox: Record<string, any> = {};
  runInNewContext(readFileSync('dist/index.global.js', 'utf8'), sandbox);
  expect(typeof sandbox.Vntez.VntezClient).toBe('function');
  expect(typeof sandbox.Vntez.createPkce).toBe('function');
  const client = new sandbox.Vntez.VntezClient({ appId: 'a' });
  expect(client).toBeDefined();
  expect(() => client.auth).toThrow('Browser storage');
});
