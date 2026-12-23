export interface VntezAccessTokenClaims {
  iss: string;
  sub: string;
  aud: string;
  app_id: string;
  iat: number;
  exp: number;
  nbf?: number;
  email?: string;
  name?: string;
  avatar?: string | null;
  [claim: string]: unknown;
}

export interface VntezJwks {
  keys: JsonWebKey[];
}

export interface VntezJwtVerifierConfig {
  issuer: string;
  audience: string;
  /** Defaults to `${issuer}/.well-known/jwks.json`. */
  jwksUrl?: string;
  /** Optional public-key snapshot for cold starts while IAM is unavailable. */
  jwks?: VntezJwks;
  /** Maximum age before refreshing remote keys. Defaults to 5 minutes. */
  cacheTtlMs?: number;
  /** Maximum stale remote-key age after fetch failures. Defaults to 15 minutes. */
  maxStaleMs?: number;
  /** Timeout for fetching remote JWKS. Defaults to 3 seconds. */
  jwksTimeoutMs?: number;
  /** Tolerated clock skew for `iat`, `nbf`, and `exp`. Defaults to 0 seconds. */
  clockToleranceSeconds?: number;
  fetcher?: typeof fetch;
  now?: () => number;
}

type RsaJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
type JwksCache = { keys: RsaJwk[]; fetchedAt: number; expiresAt: number; retryAfter: number };

export class VntezTokenVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VntezTokenVerificationError';
  }
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function decodeJson<T>(part: string): T {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(part))) as T;
  } catch {
    throw new VntezTokenVerificationError('Malformed JWT');
  }
}

function validRsaKeys(value: unknown): RsaJwk[] {
  if (!value || typeof value !== 'object' || !Array.isArray((value as VntezJwks).keys)) return [];
  return (value as VntezJwks).keys.filter((key): key is RsaJwk =>
    Boolean(key && key.kty === 'RSA' && typeof key.n === 'string' && typeof key.e === 'string' &&
      (key.use === undefined || key.use === 'sig') && (key.alg === undefined || key.alg === 'RS256')),
  );
}

function selectKey(keys: RsaJwk[], kid?: string): RsaJwk {
  const matches = kid ? keys.filter((key) => key.kid === kid) : keys;
  if (matches.length !== 1) throw new VntezTokenVerificationError('No unambiguous RS256 signing key');
  return matches[0]!;
}

export function createVntezJwtVerifier(config: VntezJwtVerifierConfig) {
  if (!config.issuer?.trim()) throw new Error('JWT verifier requires issuer');
  if (!config.audience?.trim()) throw new Error('JWT verifier requires audience');
  const issuer = config.issuer.replace(/\/+$/, '');
  const jwksUrl = config.jwksUrl || new URL('/.well-known/jwks.json', issuer).href;
  const ttlMs = Math.max(1000, config.cacheTtlMs ?? 5 * 60 * 1000);
  const maxStaleMs = Math.max(0, config.maxStaleMs ?? 15 * 60 * 1000);
  const jwksTimeoutMs = Math.max(250, config.jwksTimeoutMs ?? 3_000);
  const tolerance = Math.max(0, config.clockToleranceSeconds ?? 0);
  const now = config.now ?? Date.now;
  const fetcher = config.fetcher ?? fetch;
  const pinnedKeys = validRsaKeys(config.jwks);
  let cache: JwksCache | null = pinnedKeys.length
    ? { keys: pinnedKeys, fetchedAt: now(), expiresAt: now() + ttlMs, retryAfter: 0 }
    : null;

  async function loadKeys(force = false): Promise<RsaJwk[]> {
    const current = now();
    if (!force && cache && current < cache.expiresAt) return cache.keys;
    if (cache && current < cache.retryAfter && current - cache.fetchedAt <= maxStaleMs) return cache.keys;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), jwksTimeoutMs);
      let response: Response;
      try {
        response = await fetcher(jwksUrl, {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          redirect: 'error',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) throw new Error('JWKS request failed');
      const keys = validRsaKeys(await response.json());
      if (!keys.length) throw new Error('JWKS has no supported RS256 keys');
      cache = { keys, fetchedAt: current, expiresAt: current + ttlMs, retryAfter: 0 };
      return keys;
    } catch {
      if (cache && current - cache.fetchedAt <= maxStaleMs) {
        cache.retryAfter = current + 30_000;
        return cache.keys;
      }
      if (pinnedKeys.length) return pinnedKeys;
      throw new VntezTokenVerificationError('Signing keys are unavailable');
    }
  }

  async function verify(token: string): Promise<VntezAccessTokenClaims> {
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => !part)) throw new VntezTokenVerificationError('Malformed JWT');
    const header = decodeJson<{ alg?: string; kid?: string }>(parts[0]!);
    if (header.alg !== 'RS256') throw new VntezTokenVerificationError('Unsupported JWT algorithm');

    let jwk: RsaJwk;
    try {
      jwk = selectKey(await loadKeys(), header.kid);
    } catch {
      if (!header.kid) throw new VntezTokenVerificationError('No unambiguous RS256 signing key');
      jwk = selectKey(await loadKeys(true), header.kid);
    }
    let cryptoKey: CryptoKey;
    try {
      cryptoKey = await globalThis.crypto.subtle.importKey(
        'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
      );
    } catch {
      throw new VntezTokenVerificationError('Invalid signing key');
    }
    const signatureValid = await globalThis.crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5', cryptoKey, decodeBase64Url(parts[2]!),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!signatureValid) throw new VntezTokenVerificationError('Invalid JWT signature');

    const claims = decodeJson<VntezAccessTokenClaims>(parts[1]!);
    const seconds = Math.floor(now() / 1000);
    if (claims.iss !== issuer || claims.aud !== config.audience || claims.app_id !== claims.aud) {
      throw new VntezTokenVerificationError('JWT issuer or audience mismatch');
    }
    if (typeof claims.sub !== 'string' || !claims.sub || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)) {
      throw new VntezTokenVerificationError('JWT required claims are invalid');
    }
    if (claims.exp <= seconds - tolerance || claims.iat > seconds + tolerance ||
      (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > seconds + tolerance))) {
      throw new VntezTokenVerificationError('JWT is not currently valid');
    }
    return claims;
  }

  async function verifyRequest(request: Request): Promise<VntezAccessTokenClaims> {
    const authorization = request.headers.get('authorization') ?? '';
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!match) throw new VntezTokenVerificationError('Bearer token is required');
    return verify(match[1]!);
  }

  return { verify, verifyRequest };
}
