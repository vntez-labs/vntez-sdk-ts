import { VntezClient, type VntezUser, exchangeCode } from '../../dist/index.mjs';
import { exchangeCode as serverExchange, type ServerOAuthConfig } from '../../dist/server.mjs';
const config: ServerOAuthConfig = { clientType: 'confidential', clientId: 'app', iamUrl: 'https://issuer.test', clientSecret: 'fixture' };
serverExchange(config, { code: 'code', codeVerifier: 'a'.repeat(43), redirectUri: 'https://app.test/callback' });
// @ts-expect-error Confidential clients cannot use browser exchange.
exchangeCode(config, { code: 'code', codeVerifier: 'a'.repeat(43), redirectUri: 'https://app.test/callback' });
const client = new VntezClient({ appId: 'ani-vfx' });
const legacy: Promise<{ accessToken: string; user: VntezUser }> = client.auth.handleCallback('https://app.test/callback');
void legacy;
