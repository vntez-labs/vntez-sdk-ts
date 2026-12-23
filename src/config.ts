import { getApp, type VntezApp } from './app';
import { ConfigModule } from './modules/config';

/** Get the Remote Config module for an app, defaulting to the initialized default app. */
export function getConfig(app: VntezApp = getApp()): ConfigModule {
  return app._getModule('config', () => new ConfigModule({
    appId: app._requireClientId('config'),
    iamUrl: app._getConfig().iamUrl,
  }));
}

export { ConfigModule } from './modules/config';
export type { RemoteConfigResponse } from './types';
