import { T as TokenResponse, V as VntezUser } from './common-DnUjWkgE.mjs';

interface OAuthConfig {
    clientId: string;
    iamUrl: string;
}
interface PublicOAuthConfig extends OAuthConfig {
    clientType?: 'public';
}
interface OAuthUserInfo {
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    avatar?: string | null;
    picture?: string | null;
    app_id?: string | null;
    roles?: string[];
    permissions?: string[];
    role?: string;
}
declare class OAuthError extends Error {
    readonly error: string;
    readonly status: number;
    constructor(error: string, status?: number);
}
declare function createPkce(): Promise<{
    verifier: string;
    challenge: string;
    state: string;
}>;
type OAuthPrompt = 'login' | 'select_account' | 'consent';
declare function createAuthorizationUrl(config: OAuthConfig, options: {
    redirectUri: string;
    state: string;
    codeChallenge: string;
    prompt?: OAuthPrompt;
}): string;
interface CodeExchange {
    code: string;
    codeVerifier: string;
    redirectUri: string;
}
declare function exchangeCode(config: PublicOAuthConfig, options: CodeExchange): Promise<TokenResponse & {
    expires_in: number;
}>;
declare function refreshAccessToken(config: PublicOAuthConfig, refreshToken: string): Promise<TokenResponse & {
    expires_in: number;
}>;
declare function revokeToken(config: PublicOAuthConfig, token: string): Promise<void>;
declare function getUserInfo(config: OAuthConfig, accessToken: string): Promise<OAuthUserInfo>;
declare function normalizeUserInfo(user: OAuthUserInfo): VntezUser;
declare function createLogoutUrl(config: OAuthConfig, options: {
    endpoint: '/oauth/logout' | '/auth/logout';
    redirectUri?: string;
}): string;

type PermissionSubject = Pick<VntezUser, 'roles' | 'permissions'> & {
    role?: string;
    app_id?: string | null;
};
declare function hasPermission(user: PermissionSubject | null | undefined, permission: string): boolean;
declare function hasAnyPermission(user: PermissionSubject | null | undefined, permissions: readonly string[]): boolean;
declare function hasAllPermissions(user: PermissionSubject | null | undefined, permissions: readonly string[]): boolean;
declare function hasRole(user: PermissionSubject | null | undefined, role: string): boolean;
declare function hasAnyRole(user: PermissionSubject | null | undefined, roles: readonly string[]): boolean;
declare function isGlobalAdmin(user: PermissionSubject | null | undefined): boolean;

export { OAuthError as a, createAuthorizationUrl as e, createLogoutUrl as f, getUserInfo as g, hasAllPermissions as h, hasAnyPermission as i, hasAnyRole as j, hasPermission as k, hasRole as l, isGlobalAdmin as m, normalizeUserInfo as n, createPkce as o, exchangeCode as p, revokeToken as q, refreshAccessToken as r };
export type { CodeExchange as C, OAuthConfig as O, PublicOAuthConfig as P, OAuthPrompt as b, OAuthUserInfo as c, PermissionSubject as d };
