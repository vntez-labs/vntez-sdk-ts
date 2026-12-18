import { b as OAuthPrompt } from './permissions-BXfEENCO.mjs';
export { C as CodeExchange, O as OAuthConfig, a as OAuthError, c as OAuthUserInfo, d as PermissionSubject, P as PublicOAuthConfig, e as createAuthorizationUrl, f as createLogoutUrl, o as createPkce, p as exchangeCode, g as getUserInfo, h as hasAllPermissions, i as hasAnyPermission, j as hasAnyRole, k as hasPermission, l as hasRole, m as isGlobalAdmin, n as normalizeUserInfo, r as refreshAccessToken, q as revokeToken } from './permissions-BXfEENCO.mjs';
import { V as VntezUser, a as VntezAnalyticsConfig, R as RemoteConfigResponse, S as SingleUploadResponse, M as MultipartCreateResponse, U as UploadPartResponse, b as MultipartPart, C as CompleteMultipartResponse, D as DeleteResponse, F as FileInfo, c as UppyCompanionOptions, d as VntezConfig } from './common-DnUjWkgE.mjs';
export { H as HttpRequestOptions, T as TokenResponse, e as VntezClientConfig } from './common-DnUjWkgE.mjs';

declare class AuthModule {
    private readonly config;
    private readonly sessionStorage;
    private readonly localStorage;
    private readonly prefix;
    constructor(config: {
        appId: string;
        iamUrl?: string;
    });
    signIn(options?: {
        redirectUri?: string;
        prompt?: OAuthPrompt;
    }): Promise<void>;
    handleCallback(redirectUri?: string): Promise<{
        accessToken: string;
        refreshToken?: string;
        user: VntezUser;
    }>;
    refresh(): Promise<{
        accessToken: string;
        refreshToken?: string;
        user: VntezUser;
    }>;
    signOut(redirectUrl?: string): void;
    getToken(): string | null;
    getRefreshToken(): string | null;
    getUser(): VntezUser | null;
    isAuthenticated(): boolean;
    can(permission: string): boolean;
    canAny(permissions: readonly string[]): boolean;
    canAll(permissions: readonly string[]): boolean;
    hasRole(role: string): boolean;
    isAdmin(): boolean;
    private readSession;
    private transactionKey;
    private pruneTransactions;
}

interface VntezAnalyticsEvent {
    id: string;
    visitor_id: string;
    session_id: string;
    event_name: string;
    occurred_at: string;
    sequence: number;
    path: string | null;
    properties: Record<string, unknown>;
}
declare class AnalyticsModule {
    private readonly config;
    private readonly queue;
    private readonly visitorId;
    private readonly storageKey;
    private sequence;
    private disabled;
    private inFlight;
    private timer;
    private retryTimer;
    private retryDelay;
    private readonly onPageHide;
    constructor(options: VntezAnalyticsConfig);
    /** Enqueue an explicitly named event. No clicks, forms, or DOM are captured automatically. */
    track(eventName: string, properties?: Record<string, unknown>): string | null;
    private enqueue;
    /** Record a page view explicitly, typically from the framework's route-change hook. */
    page(path?: string, properties?: Record<string, unknown>): string | null;
    /** Send queued events. Failed batches remain queued and retry with bounded backoff. */
    flush(): Promise<boolean>;
    /** Stop collection and discard pending events, useful when consent is withdrawn. */
    optOut(): void;
    /** Resume collection after the host app has obtained consent. */
    optIn(): void;
    /** Remove listeners and timers. Optionally flush before disposing. */
    close(flush?: boolean): Promise<void>;
    private createBatch;
    private createBody;
    private sendBatch;
    private sendBeacon;
    private removeBatch;
    private scheduleRetry;
    private readOrCreateVisitorId;
    private readOrCreateSessionId;
    private readOrCreateId;
}

declare class ConfigModule {
    private readonly appId;
    private readonly iamUrl;
    constructor(config: {
        appId: string;
        iamUrl?: string;
    });
    get<T = Record<string, unknown>>(): Promise<RemoteConfigResponse<T>>;
}

declare class UploadModule {
    private readonly uploadUrl;
    private getAuthToken;
    constructor(config: {
        uploadUrl?: string;
        getAuthToken: () => string | null;
    });
    private getHeaders;
    single(file: File | Blob, filename?: string): Promise<SingleUploadResponse>;
    createMultipart(filename: string, contentType: string, size: number): Promise<MultipartCreateResponse>;
    uploadPart(uploadId: string, key: string, partNumber: number, chunk: Blob | ArrayBuffer): Promise<UploadPartResponse>;
    completeMultipart(uploadId: string, key: string, parts: MultipartPart[]): Promise<CompleteMultipartResponse>;
    abortMultipart(uploadId: string, key: string): Promise<void>;
    delete(key: string): Promise<DeleteResponse>;
    getInfo(key: string): Promise<FileInfo>;
    getUppyCompanion(): UppyCompanionOptions;
}

declare class Vntez {
    private options;
    private authModule?;
    private configModule?;
    private uploadModule?;
    private analyticsModule?;
    constructor(config?: VntezConfig);
    /** Configure a zero-argument instance before first accessing its modules. */
    configure(config: VntezConfig): this;
    get auth(): AuthModule;
    get config(): ConfigModule;
    get upload(): UploadModule;
    get analytics(): AnalyticsModule;
    private createAuth;
    private requireAppId;
}

export { AnalyticsModule, AuthModule, CompleteMultipartResponse, ConfigModule, DeleteResponse, FileInfo, MultipartCreateResponse, MultipartPart, OAuthPrompt, RemoteConfigResponse, SingleUploadResponse, UploadModule, UploadPartResponse, UppyCompanionOptions, Vntez, VntezAnalyticsConfig, Vntez as VntezClient, VntezConfig, VntezUser };
export type { VntezAnalyticsEvent };
