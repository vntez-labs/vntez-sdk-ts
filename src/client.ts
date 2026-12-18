import { AuthModule } from './modules/auth';
import { AnalyticsModule } from './modules/analytics';
import { ConfigModule } from './modules/config';
import { UploadModule } from './modules/upload';
import type { VntezConfig } from './types';

export class Vntez {
  private options: VntezConfig;
  private authModule?: AuthModule;
  private configModule?: ConfigModule;
  private uploadModule?: UploadModule;
  private analyticsModule?: AnalyticsModule;

  constructor(config: VntezConfig = {}) {
    this.options = { ...config };
  }

  /** Configure a zero-argument instance before first accessing its modules. */
  configure(config: VntezConfig): this {
    if (this.authModule || this.configModule || this.uploadModule || this.analyticsModule) {
      throw new Error('Vntez must be configured before accessing a module');
    }
    this.options = { ...this.options, ...config };
    return this;
  }

  get auth(): AuthModule {
    return this.authModule ??= this.createAuth();
  }

  get config(): ConfigModule {
    const appId = this.requireAppId('config');
    return this.configModule ??= new ConfigModule({ appId, iamUrl: this.options.iamUrl });
  }

  get upload(): UploadModule {
    this.requireAppId('upload');
    return this.uploadModule ??= new UploadModule({
      uploadUrl: this.options.uploadUrl,
      getAuthToken: () => this.auth.getToken(),
    });
  }

  get analytics(): AnalyticsModule {
    const config = this.options.analytics;
    if (!config) throw new Error('Vntez analytics is not configured');
    return this.analyticsModule ??= new AnalyticsModule(config);
  }

  private createAuth(): AuthModule {
    return new AuthModule({ appId: this.requireAppId('auth'), iamUrl: this.options.iamUrl });
  }

  private requireAppId(module: string): string {
    if (!this.options.appId?.trim()) throw new Error(`Vntez ${module} module requires appId`);
    return this.options.appId.trim();
  }
}

/** @deprecated Use `Vntez`; kept as an alias for existing applications. */
export { Vntez as VntezClient };
