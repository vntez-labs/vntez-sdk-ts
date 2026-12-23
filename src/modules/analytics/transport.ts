import type { ResolvedAnalyticsConfig } from './config';
import type { VntezAnalyticsEvent } from './event';

export function createBatchBody(config: ResolvedAnalyticsConfig, events: VntezAnalyticsEvent[]): string {
  return JSON.stringify({ project_key: config.projectKey, events });
}

export async function sendBatch(config: ResolvedAnalyticsConfig, events: VntezAnalyticsEvent[]): Promise<void> {
  const response = await fetch(`${config.endpoint}/v1/collect/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: createBatchBody(config, events),
    credentials: 'omit',
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Analytics batch rejected');
}

export function sendBeacon(config: ResolvedAnalyticsConfig, events: VntezAnalyticsEvent[]): boolean {
  if (typeof navigator === 'undefined' || !navigator.sendBeacon) return false;
  const body = new Blob([createBatchBody(config, events)], { type: 'application/json' });
  return navigator.sendBeacon(`${config.endpoint}/v1/collect/batch`, body);
}
