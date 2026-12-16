// Package exports disable this entry entirely for browser resolution.
import { webcrypto } from 'node:crypto';
import { generateCodeVerifier, generateCodeChallenge, generateState } from './utils/crypto';
import { sendTokenRequest, type PublicOAuthConfig, type CodeExchange } from './oauth';
export { createAuthorizationUrl, createLogoutUrl, getUserInfo, normalizeUserInfo, OAuthError } from './oauth';
export type { OAuthConfig, PublicOAuthConfig, CodeExchange, OAuthUserInfo, OAuthPrompt } from './oauth';
export interface ConfidentialOAuthConfig {
  clientType: 'confidential'; clientId: string; iamUrl: string; clientSecret: string;
}
export type ServerOAuthConfig = PublicOAuthConfig | ConfidentialOAuthConfig;
export function exchangeCode(config: ServerOAuthConfig, options: CodeExchange) {
  if (typeof window !== 'undefined') throw new Error('Server OAuth is unavailable in browsers');
  if (config.clientType !== 'confidential') {
    if ('clientSecret' in config) throw new Error('Public clients cannot authenticate with a secret');
    return sendTokenRequest(config, options);
  }
  if (!config.clientSecret) throw new Error('Confidential client secret is required');
  const encode = (value: string) => new URLSearchParams({ v: value }).toString().slice(2);
  const authorization = `Basic ${btoa(`${encode(config.clientId)}:${encode(config.clientSecret)}`)}`;
  return sendTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, options, authorization);
}

// Node 18 does not expose global Web Crypto in every invocation mode.
export async function createPkce() {
  const provider = webcrypto as unknown as Crypto;
  const verifier = generateCodeVerifier(provider);
  return { verifier, challenge: await generateCodeChallenge(verifier, provider), state: generateState(provider) };
}
