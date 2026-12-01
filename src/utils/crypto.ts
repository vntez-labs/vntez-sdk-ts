// 64 random bytes produce an 86-character PKCE verifier.
export function generateCodeVerifier(provider: Crypto = globalThis.crypto): string {
  const randomBytes = new Uint8Array(64);
  provider.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}

// Generate Code Challenge from Code Verifier
export async function generateCodeChallenge(codeVerifier: string, provider: Crypto = globalThis.crypto): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(codeVerifier);
  const hashBuffer = await provider.subtle.digest('SHA-256', data);
  const hashBytes = new Uint8Array(hashBuffer);
  return base64UrlEncode(hashBytes);
}

// Generate state from 32 random bytes.
export function generateState(provider: Crypto = globalThis.crypto): string {
  const randomBytes = new Uint8Array(32);
  provider.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}

// Base64 URL encode helper
function base64UrlEncode(buffer: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...buffer));
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

// Storage helpers for browser environments
export class BrowserStorage {
  private readonly storage: Storage;

  constructor(type: 'session' | 'local' = 'session') {
    if (typeof window === 'undefined') {
      throw new Error('Browser storage is only available in browser environments');
    }
    this.storage = type === 'session' ? window.sessionStorage : window.localStorage;
  }

  getItem(key: string): string | null {
    return this.storage.getItem(key);
  }

  setItem(key: string, value: string): void {
    this.storage.setItem(key, value);
  }

  removeItem(key: string): void {
    this.storage.removeItem(key);
  }

  keys(): string[] {
    return Array.from({ length: this.storage.length }, (_, i) => this.storage.key(i)).filter((key): key is string => key !== null);
  }

  clear(): void {
    this.storage.clear();
  }
}

// Safe JSON parse with fallback
export function safeJsonParse<T>(json: string | null): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}