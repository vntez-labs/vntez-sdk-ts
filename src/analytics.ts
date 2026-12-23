import { getApp, type VntezApp } from './app';
import { AnalyticsModule, type VntezAnalyticsEvent } from './modules/analytics';

/** Get the Analytics module for an app, defaulting to the initialized default app. */
export function getAnalytics(app: VntezApp = getApp()): AnalyticsModule {
  return app._getModule('analytics', () => {
    const config = app._getConfig().analytics;
    if (!config) throw new Error('Vntez analytics is not configured');
    return new AnalyticsModule(config);
  });
}

export { AnalyticsModule } from './modules/analytics';
export type { VntezAnalyticsEvent } from './modules/analytics';
export type { VntezAnalyticsConfig } from './types';
