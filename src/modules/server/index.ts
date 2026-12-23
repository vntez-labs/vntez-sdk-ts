// Package exports disable this entry entirely for browser resolution.
import { webcrypto } from 'node:crypto';
import { generateCodeVerifier, generateCodeChallenge, generateState } from '../auth/pkce';
import {
  sendTokenRequest,
  sendRefreshTokenRequest,
  sendRevokeRequest,
  type PublicOAuthConfig,
  type CodeExchange,
} from '../auth/oauth';

export { createAuthorizationUrl, createLogoutUrl, getUserInfo, normalizeUserInfo, OAuthError } from '../auth/oauth';
export type { OAuthConfig, PublicOAuthConfig, CodeExchange, OAuthUserInfo, OAuthPrompt } from '../auth/oauth';
export {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  hasRole,
  hasAnyRole,
  isGlobalAdmin,
} from '../auth/permissions';
export type { PermissionSubject } from '../auth/permissions';
export { sealSession, unsealSession, parseCookies, serializeCookie } from './session-crypto';
export { createVntezJwtVerifier, VntezTokenVerificationError } from '../verify/jwt-verifier';
export type { VntezAccessTokenClaims, VntezJwks, VntezJwtVerifierConfig } from '../verify/jwt-verifier';

export interface ConfidentialOAuthConfig {
  clientType: 'confidential';
  clientId: string;
  iamUrl: string;
  clientSecret: string;
}
export type ServerOAuthConfig = PublicOAuthConfig | ConfidentialOAuthConfig;

function buildServerAuthHeader(config: ServerOAuthConfig): string | undefined {
  if (typeof window !== 'undefined') throw new Error('Server OAuth is unavailable in browsers');
  if (config.clientType !== 'confidential') {
    if ('clientSecret' in config) throw new Error('Public clients cannot authenticate with a secret');
    return undefined;
  }
  if (!config.clientSecret) throw new Error('Confidential client secret is required');
  const encode = (value: string) => new URLSearchParams({ v: value }).toString().slice(2);
  return `Basic ${btoa(`${encode(config.clientId)}:${encode(config.clientSecret)}`)}`;
}

export function exchangeCode(config: ServerOAuthConfig, options: CodeExchange) {
  const authorization = buildServerAuthHeader(config);
  return sendTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, options, authorization);
}

export function refreshToken(config: ServerOAuthConfig, token: string) {
  const authorization = buildServerAuthHeader(config);
  return sendRefreshTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, token, authorization);
}

export function revokeToken(config: ServerOAuthConfig, token: string) {
  const authorization = buildServerAuthHeader(config);
  return sendRevokeRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, token, authorization);
}

// Node 18 does not expose global Web Crypto in every invocation mode.
export async function createPkce() {
  const provider = webcrypto as unknown as Crypto;
  const verifier = generateCodeVerifier(provider);
  return { verifier, challenge: await generateCodeChallenge(verifier, provider), state: generateState(provider) };
}
