import { getApp, type VntezApp } from './app';
import { getAuth } from './auth';
import { UploadModule } from './modules/upload';

/** Get the Upload module for an app, defaulting to the initialized default app. */
export function getUpload(app: VntezApp = getApp()): UploadModule {
  app._requireClientId('upload');
  return app._getModule('upload', () => new UploadModule({
    uploadUrl: app._getConfig().uploadUrl,
    getAuthToken: () => getAuth(app).getToken(),
  }));
}

export { UploadModule } from './modules/upload';
export type {
  CompleteMultipartResponse,
  DeleteResponse,
  FileInfo,
  MultipartCreateResponse,
  MultipartPart,
  SingleUploadResponse,
  UploadPartResponse,
  UppyCompanionOptions,
} from './types';
