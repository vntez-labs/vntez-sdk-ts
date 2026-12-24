import type { VntezConfig } from './types';

const DEFAULT_APP_NAME = '[DEFAULT]';

/** Shared app container used by the modular SDK entry points. */
export class VntezApp {
  private options: VntezConfig;
  private readonly modules = new Map<string, unknown>();

  constructor(config: VntezConfig = {}) {
    this.options = copyConfig(config);
  }

  /** @internal Configure a legacy zero-argument Vntez instance before use. */
  configure(config: VntezConfig): this {
    if (this.modules.size) throw new Error('Vntez must be configured before accessing a module');
    this.options = copyConfig({ ...this.options, ...config });
    return this;
  }

  /** @internal Cache each capability once per app instance. */
  _getModule<T>(name: string, create: () => T): T {
    if (this.modules.has(name)) return this.modules.get(name) as T;
    const module = create();
    this.modules.set(name, module);
    return module;
  }

  /** @internal Read app options from modular capability factories. */
  _getConfig(): Readonly<VntezConfig> {
    return this.options;
  }

  /** @internal Resolve the canonical and legacy config names in one place. */
  _requireClientId(module: string): string {
    const clientId = this.options.clientId ?? this.options.appId;
    if (!clientId?.trim()) throw new Error(`Vntez ${module} module requires clientId`);
    return clientId.trim();
  }
}

const apps = new Map<string, { instance: VntezApp; signature: string }>();

function copyConfig(config: VntezConfig): VntezConfig {
  return { ...config, ...(config.analytics ? { analytics: { ...config.analytics } } : {}) };
}

function configSignature(config: VntezConfig): string {
  return JSON.stringify({
    clientId: config.clientId ?? config.appId,
    iamUrl: config.iamUrl,
    remoteConfigUrl: config.remoteConfigUrl,
    remoteConfigEnvironment: config.remoteConfigEnvironment,
    uploadUrl: config.uploadUrl,
    analytics: config.analytics && {
      endpoint: config.analytics.endpoint,
      projectKey: config.analytics.projectKey,
      flushAt: config.analytics.flushAt,
      flushIntervalMs: config.analytics.flushIntervalMs,
      maxQueueSize: config.analytics.maxQueueSize,
      maxBatchBytes: config.analytics.maxBatchBytes,
    },
  });
}

export type VntezAppOptions = VntezConfig;

/** Create or retrieve a named VNTEZ app, following Firebase's app registry pattern. */
export function initializeApp(config: VntezConfig, name = DEFAULT_APP_NAME): VntezApp {
  const normalizedName = name.trim();
  if (!normalizedName) throw new Error('VNTEZ app name cannot be empty');

  const signature = configSignature(config);
  const current = apps.get(normalizedName);
  if (current) {
    if (current.signature === signature) return current.instance;
    throw new Error(`VNTEZ app "${normalizedName}" is already initialized with different options`);
  }

  const instance = new VntezApp(config);
  apps.set(normalizedName, { instance, signature });
  return instance;
}

export function getApp(name = DEFAULT_APP_NAME): VntezApp {
  const app = apps.get(name.trim())?.instance;
  if (!app) throw new Error(`VNTEZ app "${name}" has not been initialized`);
  return app;
}

export function getApps(): VntezApp[] {
  return [...apps.values()].map(({ instance }) => instance);
}
