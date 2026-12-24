import { getApp, type VntezApp } from './app';
import { ConfigModule } from './modules/config';

/** Get the Remote Config module for an app, defaulting to the initialized default app. */
export function getConfig(app: VntezApp = getApp()): ConfigModule {
  const config = app._getConfig();
  return app._getModule('config', () => new ConfigModule({
    appId: app._requireClientId('config'),
    remoteConfigUrl: config.remoteConfigUrl ?? config.iamUrl,
    environment: config.remoteConfigEnvironment,
  }));
}

export { ConfigModule } from './modules/config';
export type { RemoteConfigResponse } from './types';
