/** @deprecated Use VntezConfig, which accepts the canonical clientId option. */
export interface VntezClientConfig {
  appId: string;
  /** Canonical OAuth client identifier for new integrations. */
  clientId?: string;
  iamUrl?: string;      // default: 'https://vntez-iam.vercel.app'
  remoteConfigUrl?: string; // default: IAM Remote Config Worker origin
  remoteConfigEnvironment?: RemoteConfigEnvironment;
  uploadUrl?: string;   // default: 'https://upload.vntez.com'
  analytics?: VntezAnalyticsConfig;
}

/** Shared top-level SDK configuration. `clientId` is canonical; `appId` remains supported for older clients. */
export interface VntezConfig {
  clientId?: string;
  /** @deprecated Use clientId. Kept for 0.x compatibility. */
  appId?: string;
  iamUrl?: string;
  remoteConfigUrl?: string;
  remoteConfigEnvironment?: RemoteConfigEnvironment;
  uploadUrl?: string;
  analytics?: VntezAnalyticsConfig;
}

export interface VntezAnalyticsConfig {
  /** Public project key. It identifies a collection project and is safe for browser use. */
  projectKey: string;
  /** Analytics Worker origin, for example `https://analytics.example.com`. */
  endpoint: string;
  /** Events per request before a batch is sent. Defaults to 20. */
  flushAt?: number;
  /** Background flush interval in milliseconds. Defaults to 5000. */
  flushIntervalMs?: number;
  /** Maximum in-memory queue size. Defaults to 500. */
  maxQueueSize?: number;
  /** Maximum UTF-8 batch body size. Defaults to 48000 bytes. */
  maxBatchBytes?: number;
}

export interface VntezUser {
  id: string;
  email: string;
  name?: string;
  avatar?: string;
  roles: string[];
  permissions: string[];
  metadata?: Record<string, unknown>;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
}

export interface RemoteConfigResponse<T = Record<string, unknown>> {
  enabled: boolean;
  config: T;
}

export type RemoteConfigEnvironment = "development" | "staging" | "production";

export interface FileInfo {
  key: string;
  size: number;
  contentType: string;
  lastModified: string;
  etag: string;
  metadata?: Record<string, unknown>;
}

export interface SingleUploadResponse {
  success: boolean;
  key: string;
  url: string;
}

export interface MultipartCreateResponse {
  uploadId: string;
  key: string;
}

export interface UploadPartResponse {
  partNumber: number;
  etag: string;
}

export interface CompleteMultipartResponse {
  success: boolean;
  key: string;
  url: string;
}

export interface MultipartPart {
  partNumber: number;
  etag: string;
}

export interface DeleteResponse {
  success: boolean;
}

export interface UppyCompanionOptions {
  companionUrl: string;
  headers?: Record<string, string>;
}

export interface HttpRequestOptions extends RequestInit {
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
}
