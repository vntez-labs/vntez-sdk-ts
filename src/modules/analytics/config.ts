import type { VntezAnalyticsConfig } from '../../types';

export interface ResolvedAnalyticsConfig {
  projectKey: string;
  endpoint: string;
  flushAt: number;
  flushIntervalMs: number;
  maxQueueSize: number;
  maxBatchBytes: number;
}

const DEFAULTS = {
  flushAt: 20,
  flushIntervalMs: 5000,
  maxQueueSize: 500,
  maxBatchBytes: 48_000,
};

function finiteNumber(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

export function resolveAnalyticsConfig(options: VntezAnalyticsConfig): ResolvedAnalyticsConfig {
  const projectKey = options.projectKey?.trim();
  const endpoint = options.endpoint?.trim();
  if (!projectKey) throw new Error('Analytics requires projectKey');
  if (!endpoint) throw new Error('Analytics requires endpoint');

  return {
    projectKey,
    endpoint: endpoint.replace(/\/+$/, ''),
    flushAt: Math.max(1, Math.floor(finiteNumber(options.flushAt, DEFAULTS.flushAt))),
    flushIntervalMs: Math.max(1000, finiteNumber(options.flushIntervalMs, DEFAULTS.flushIntervalMs)),
    maxQueueSize: Math.max(1, Math.floor(finiteNumber(options.maxQueueSize, DEFAULTS.maxQueueSize))),
    maxBatchBytes: Math.max(1024, finiteNumber(options.maxBatchBytes, DEFAULTS.maxBatchBytes)),
  };
}
