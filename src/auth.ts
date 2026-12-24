import { getApp, type VntezApp } from './app';
import { AuthModule } from './modules/auth';

/** Get the Auth module for an app, defaulting to the initialized default app. */
export function getAuth(app: VntezApp = getApp()): AuthModule {
  const config = app._getConfig();
  return app._getModule('auth', () => new AuthModule({
    appId: app._requireClientId('auth'),
    iamUrl: config.iamUrl,
  }));
}

export { AuthModule } from './modules/auth';
