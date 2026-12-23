import { getAnalytics } from '../analytics';
import { VntezApp } from '../app';
import { getAuth } from '../auth';
import { getConfig } from '../config';
import { getUpload } from '../upload';
import type { AnalyticsModule } from '../modules/analytics';
import type { AuthModule } from '../modules/auth';
import type { ConfigModule } from '../modules/config';
import type { UploadModule } from '../modules/upload';

/** Backwards-compatible root client. New integrations can use modular capability entry points. */
export class Vntez extends VntezApp {
  get auth(): AuthModule {
    return getAuth(this);
  }

  get analytics(): AnalyticsModule {
    return getAnalytics(this);
  }

  get config(): ConfigModule {
    return getConfig(this);
  }

  get upload(): UploadModule {
    return getUpload(this);
  }
}

/** @deprecated Use `Vntez`; kept as an alias for existing applications. */
export { Vntez as VntezClient };
