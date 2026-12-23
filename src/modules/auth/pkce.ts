// 64 random bytes produce an 86-character PKCE verifier.
export function generateCodeVerifier(provider: Crypto = globalThis.crypto): string {
  const randomBytes = new Uint8Array(64);
  provider.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}

export async function generateCodeChallenge(codeVerifier: string, provider: Crypto = globalThis.crypto): Promise<string> {
  const data = new TextEncoder().encode(codeVerifier);
  const hash = await provider.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(hash));
}

// Generate state from 32 random bytes.
export function generateState(provider: Crypto = globalThis.crypto): string {
  const randomBytes = new Uint8Array(32);
  provider.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}

function base64UrlEncode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
