interface VntezClientConfig {
    appId: string;
    iamUrl?: string;
    uploadUrl?: string;
    analytics?: VntezAnalyticsConfig;
}
/** Shared top-level SDK configuration. `appId` is required by auth/config/upload modules. */
interface VntezConfig {
    appId?: string;
    iamUrl?: string;
    uploadUrl?: string;
    analytics?: VntezAnalyticsConfig;
}
interface VntezAnalyticsConfig {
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
interface VntezUser {
    id: string;
    email: string;
    name?: string;
    avatar?: string;
    roles: string[];
    permissions: string[];
    metadata?: Record<string, unknown>;
}
interface TokenResponse {
    access_token: string;
    token_type: string;
    expires_in?: number;
    refresh_token?: string;
    scope?: string;
}
interface RemoteConfigResponse<T = Record<string, unknown>> {
    enabled: boolean;
    config: T;
}
interface FileInfo {
    key: string;
    size: number;
    contentType: string;
    lastModified: string;
    etag: string;
    metadata?: Record<string, unknown>;
}
interface SingleUploadResponse {
    success: boolean;
    key: string;
    url: string;
}
interface MultipartCreateResponse {
    uploadId: string;
    key: string;
}
interface UploadPartResponse {
    partNumber: number;
    etag: string;
}
interface CompleteMultipartResponse {
    success: boolean;
    key: string;
    url: string;
}
interface MultipartPart {
    partNumber: number;
    etag: string;
}
interface DeleteResponse {
    success: boolean;
}
interface UppyCompanionOptions {
    companionUrl: string;
    headers?: Record<string, string>;
}
interface HttpRequestOptions extends RequestInit {
    query?: Record<string, string | number | boolean | undefined | null>;
    timeoutMs?: number;
}

export type { CompleteMultipartResponse as C, DeleteResponse as D, FileInfo as F, HttpRequestOptions as H, MultipartCreateResponse as M, RemoteConfigResponse as R, SingleUploadResponse as S, TokenResponse as T, UploadPartResponse as U, VntezUser as V, VntezAnalyticsConfig as a, MultipartPart as b, UppyCompanionOptions as c, VntezConfig as d, VntezClientConfig as e };
