import { TokenResponse } from './index.mjs';
import { P as PublicOAuthConfig, C as CodeExchange } from './permissions-BXfEENCO.mjs';
export { O as OAuthConfig, a as OAuthError, b as OAuthPrompt, c as OAuthUserInfo, d as PermissionSubject, e as createAuthorizationUrl, f as createLogoutUrl, g as getUserInfo, h as hasAllPermissions, i as hasAnyPermission, j as hasAnyRole, k as hasPermission, l as hasRole, m as isGlobalAdmin, n as normalizeUserInfo } from './permissions-BXfEENCO.mjs';
export { VntezAccessTokenClaims, VntezJwks, VntezJwtVerifierConfig, VntezTokenVerificationError, createVntezJwtVerifier } from './verify.mjs';

declare function sealSession(payload: unknown, secret: string, purpose: string): string;
declare function unsealSession<T>(sealed: string, secret: string, purpose: string): T | null;
declare function parseCookies(cookieHeader: string | null): Record<string, string>;
declare function serializeCookie(name: string, value: string, options?: {
    maxAge?: number;
    path?: string;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: 'Lax' | 'Strict' | 'None';
}): string;

interface ConfidentialOAuthConfig {
    clientType: 'confidential';
    clientId: string;
    iamUrl: string;
    clientSecret: string;
}
type ServerOAuthConfig = PublicOAuthConfig | ConfidentialOAuthConfig;
declare function exchangeCode(config: ServerOAuthConfig, options: CodeExchange): Promise<TokenResponse & {
    expires_in: number;
}>;
declare function refreshToken(config: ServerOAuthConfig, token: string): Promise<TokenResponse & {
    expires_in: number;
}>;
declare function revokeToken(config: ServerOAuthConfig, token: string): Promise<void>;
declare function createPkce(): Promise<{
    verifier: string;
    challenge: string;
    state: string;
}>;

export { CodeExchange, PublicOAuthConfig, createPkce, exchangeCode, parseCookies, refreshToken, revokeToken, sealSession, serializeCookie, unsealSession };
export type { ConfidentialOAuthConfig, ServerOAuthConfig };
