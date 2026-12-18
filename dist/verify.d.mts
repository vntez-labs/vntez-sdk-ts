interface VntezAccessTokenClaims {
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
interface VntezJwks {
    keys: JsonWebKey[];
}
interface VntezJwtVerifierConfig {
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
declare class VntezTokenVerificationError extends Error {
    constructor(message: string);
}
declare function createVntezJwtVerifier(config: VntezJwtVerifierConfig): {
    verify: (token: string) => Promise<VntezAccessTokenClaims>;
    verifyRequest: (request: Request) => Promise<VntezAccessTokenClaims>;
};

export { VntezTokenVerificationError, createVntezJwtVerifier };
export type { VntezAccessTokenClaims, VntezJwks, VntezJwtVerifierConfig };
