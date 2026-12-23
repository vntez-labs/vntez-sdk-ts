import { afterAll, expect, test } from 'bun:test';
import { initializeApp } from '../src/app';
import { getConfig } from '../src/config';
import { getUpload } from '../src/upload';
import { Vntez } from '../src/core/client';

const originalFetch = globalThis.fetch;

afterAll(() => {
  globalThis.fetch = originalFetch;
});

test('Remote Config uses the app options and returns one cached module', async () => {
  let requestedUrl = '';
  globalThis.fetch = async (input) => {
    requestedUrl = String(input);
    return Response.json({ enabled: true, config: { banner: 'hello' } });
  };

  const app = initializeApp({ clientId: 'my-app', iamUrl: 'https://iam.test' }, 'config-module-test');
  const config = getConfig(app);

  expect(getConfig(app)).toBe(config);
  expect(await config.get<{ banner: string }>()).toEqual({ enabled: true, config: { banner: 'hello' } });
  expect(requestedUrl).toBe('https://iam.test/api/v1/apps/my-app/config');
});

test('Upload module is lazy and the root facade shares modular instances', () => {
  const app = initializeApp({ clientId: 'my-app', uploadUrl: 'https://upload.test' }, 'upload-module-test');
  const upload = getUpload(app);

  expect(getUpload(app)).toBe(upload);

  const legacy = new Vntez({ clientId: 'legacy-app', uploadUrl: 'https://upload.test' });
  expect(legacy.config).toBe(getConfig(legacy));
  expect(legacy.upload).toBe(getUpload(legacy));
});

test('Upload reads the current access token from its own app', () => {
  const values = new Map<string, string>();
  const storage = {
    get length() { return values.size; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
    removeItem(key: string) { values.delete(key); },
    clear() { values.clear(); },
  };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage, sessionStorage: storage },
  });

  try {
    const appId = 'upload-token-test';
    storage.setItem(`vntez:${appId}:session`, JSON.stringify({
      accessToken: 'current-token',
      expiresAt: Date.now() + 60_000,
    }));
    const app = initializeApp({ clientId: appId, uploadUrl: 'https://upload.test' }, 'upload-token-test');
    expect(getUpload(app).getUppyCompanion()).toEqual({
      companionUrl: 'https://upload.test',
      headers: { Accept: 'application/json', Authorization: 'Bearer current-token' },
    });
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete (globalThis as { window?: unknown }).window;
  }
});
