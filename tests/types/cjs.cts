import sdk = require('../../dist/index.js');
import server = require('../../dist/server.js');
const client: sdk.VntezClient = new sdk.VntezClient({ appId: 'app' });
const config: server.ServerOAuthConfig = { clientType: 'confidential', clientId: 'app', iamUrl: 'https://issuer.test', clientSecret: 'fixture' };
server.exchangeCode(config, { code: 'code', codeVerifier: 'a'.repeat(43), redirectUri: 'https://app.test/cb' });
void client;
