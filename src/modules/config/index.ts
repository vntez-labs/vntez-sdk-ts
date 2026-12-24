import type { RemoteConfigEnvironment, RemoteConfigResponse } from '@/types';

export class ConfigModule {
  private readonly appId: string;
  private readonly remoteConfigUrl: string;
  private readonly environment: RemoteConfigEnvironment;

  constructor(config: {
    appId: string;
    remoteConfigUrl?: string;
    /** @deprecated Use remoteConfigUrl. */
    iamUrl?: string;
    environment?: RemoteConfigEnvironment;
  }) {
    this.appId = config.appId;
    this.remoteConfigUrl = (config.remoteConfigUrl || config.iamUrl || 'https://iam.hnamhocit.workers.dev').replace(/\/+$/, '');
    this.environment = config.environment || 'production';
  }

  async get<T = Record<string, unknown>>(): Promise<RemoteConfigResponse<T>> {
    const url = new URL(`${this.remoteConfigUrl}/api/remote-config/${encodeURIComponent(this.appId)}`);
    if (this.environment !== 'production') url.searchParams.set('environment', this.environment);
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to get config: ${response.status} ${errorText}`);
    }

    return response.json();
  }
}
