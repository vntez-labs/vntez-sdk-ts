"use strict";
var Vntez = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.ts
  var index_exports = {};
  __export(index_exports, {
    AnalyticsModule: () => AnalyticsModule,
    AuthModule: () => AuthModule,
    ConfigModule: () => ConfigModule,
    OAuthError: () => OAuthError,
    UploadModule: () => UploadModule,
    Vntez: () => Vntez,
    VntezClient: () => Vntez,
    createAuthorizationUrl: () => createAuthorizationUrl,
    createLogoutUrl: () => createLogoutUrl,
    createPkce: () => createPkce,
    exchangeCode: () => exchangeCode,
    getConfig: () => getConfig,
    getUpload: () => getUpload,
    getUserInfo: () => getUserInfo,
    hasAllPermissions: () => hasAllPermissions,
    hasAnyPermission: () => hasAnyPermission,
    hasAnyRole: () => hasAnyRole,
    hasPermission: () => hasPermission,
    hasRole: () => hasRole,
    isGlobalAdmin: () => isGlobalAdmin,
    normalizeUserInfo: () => normalizeUserInfo,
    refreshAccessToken: () => refreshAccessToken,
    revokeToken: () => revokeToken
  });

  // src/app.ts
  var DEFAULT_APP_NAME = "[DEFAULT]";
  var VntezApp = class {
    options;
    modules = /* @__PURE__ */ new Map();
    constructor(config = {}) {
      this.options = copyConfig(config);
    }
    /** @internal Configure a legacy zero-argument Vntez instance before use. */
    configure(config) {
      if (this.modules.size) throw new Error("Vntez must be configured before accessing a module");
      this.options = copyConfig({ ...this.options, ...config });
      return this;
    }
    /** @internal Cache each capability once per app instance. */
    _getModule(name, create) {
      if (this.modules.has(name)) return this.modules.get(name);
      const module = create();
      this.modules.set(name, module);
      return module;
    }
    /** @internal Read app options from modular capability factories. */
    _getConfig() {
      return this.options;
    }
    /** @internal Resolve the canonical and legacy config names in one place. */
    _requireClientId(module) {
      const clientId = this.options.clientId ?? this.options.appId;
      if (!clientId?.trim()) throw new Error(`Vntez ${module} module requires clientId`);
      return clientId.trim();
    }
  };
  var apps = /* @__PURE__ */ new Map();
  function copyConfig(config) {
    return { ...config, ...config.analytics ? { analytics: { ...config.analytics } } : {} };
  }
  function getApp(name = DEFAULT_APP_NAME) {
    const app = apps.get(name.trim())?.instance;
    if (!app) throw new Error(`VNTEZ app "${name}" has not been initialized`);
    return app;
  }

  // src/modules/analytics/config.ts
  var DEFAULTS = {
    flushAt: 20,
    flushIntervalMs: 5e3,
    maxQueueSize: 500,
    maxBatchBytes: 48e3
  };
  function finiteNumber(value, fallback) {
    return value !== void 0 && Number.isFinite(value) ? value : fallback;
  }
  function resolveAnalyticsConfig(options) {
    const projectKey = options.projectKey?.trim();
    const endpoint2 = options.endpoint?.trim();
    if (!projectKey) throw new Error("Analytics requires projectKey");
    if (!endpoint2) throw new Error("Analytics requires endpoint");
    return {
      projectKey,
      endpoint: endpoint2.replace(/\/+$/, ""),
      flushAt: Math.max(1, Math.floor(finiteNumber(options.flushAt, DEFAULTS.flushAt))),
      flushIntervalMs: Math.max(1e3, finiteNumber(options.flushIntervalMs, DEFAULTS.flushIntervalMs)),
      maxQueueSize: Math.max(1, Math.floor(finiteNumber(options.maxQueueSize, DEFAULTS.maxQueueSize))),
      maxBatchBytes: Math.max(1024, finiteNumber(options.maxBatchBytes, DEFAULTS.maxBatchBytes))
    };
  }

  // src/modules/analytics/id.ts
  function createId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
    bytes[6] = bytes[6] & 15 | 64;
    bytes[8] = bytes[8] & 63 | 128;
    const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  function normalizePath(path) {
    const raw = path ?? (typeof window === "undefined" ? void 0 : window.location.pathname);
    if (!raw) return null;
    try {
      const origin = typeof window === "undefined" ? "https://vntez.invalid" : window.location.origin;
      const parsed = new URL(raw, origin);
      return parsed.pathname.slice(0, 2048) || "/";
    } catch {
      return null;
    }
  }
  function utf8ByteLength(value) {
    return new TextEncoder().encode(value).byteLength;
  }

  // src/modules/analytics/event.ts
  var EVENT_NAME = /^[a-zA-Z][a-zA-Z0-9_.:-]{0,99}$/;
  function isValidEventName(name) {
    return EVENT_NAME.test(name);
  }
  function createEvent(input) {
    return {
      id: createId(),
      visitor_id: input.visitorId,
      session_id: input.sessionId,
      event_name: input.eventName,
      occurred_at: (/* @__PURE__ */ new Date()).toISOString(),
      sequence: input.sequence,
      path: input.path,
      properties: input.properties
    };
  }

  // src/modules/analytics/identity.ts
  var SESSION_IDLE_MS = 30 * 60 * 1e3;
  var AnalyticsIdentity = class {
    visitorId;
    storageKey;
    constructor(projectKey) {
      this.storageKey = `vntez:analytics:${encodeURIComponent(projectKey)}`;
      this.visitorId = this.readOrCreateId("localStorage", `${this.storageKey}:visitor`);
    }
    getSessionId() {
      const key = `${this.storageKey}:session`;
      const now = Date.now();
      try {
        const storage = typeof window === "undefined" ? void 0 : window.sessionStorage;
        const current = storage?.getItem(key);
        const parsed = current ? JSON.parse(current) : null;
        if (parsed?.id && now - parsed.lastActivityAt < SESSION_IDLE_MS) {
          storage?.setItem(key, JSON.stringify({ ...parsed, lastActivityAt: now }));
          return parsed.id;
        }
        const session = { id: createId(), lastActivityAt: now };
        storage?.setItem(key, JSON.stringify(session));
        return session.id;
      } catch {
        return createId();
      }
    }
    readOrCreateId(storageName, key) {
      try {
        const storage = typeof window === "undefined" ? void 0 : window[storageName];
        const current = storage?.getItem(key);
        if (current) return current;
        const next = createId();
        storage?.setItem(key, next);
        return next;
      } catch {
        return createId();
      }
    }
  };

  // src/modules/analytics/transport.ts
  function createBatchBody(config, events) {
    return JSON.stringify({ project_key: config.projectKey, events });
  }
  async function sendBatch(config, events) {
    const response = await fetch(`${config.endpoint}/v1/collect/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: createBatchBody(config, events),
      credentials: "omit",
      redirect: "error"
    });
    if (!response.ok) throw new Error("Analytics batch rejected");
  }
  function sendBeacon(config, events) {
    if (typeof navigator === "undefined" || !navigator.sendBeacon) return false;
    const body = new Blob([createBatchBody(config, events)], { type: "application/json" });
    return navigator.sendBeacon(`${config.endpoint}/v1/collect/batch`, body);
  }

  // src/modules/analytics/index.ts
  var AnalyticsModule = class {
    config;
    identity;
    queue = [];
    sequence = 0;
    disabled = false;
    inFlight = null;
    timer = null;
    retryTimer = null;
    retryDelay = 1e3;
    onPageHide = () => this.sendPendingBeacon();
    constructor(options) {
      this.config = resolveAnalyticsConfig(options);
      this.identity = new AnalyticsIdentity(this.config.projectKey);
      if (typeof window !== "undefined") {
        this.timer = setInterval(() => {
          void this.flush();
        }, this.config.flushIntervalMs);
        window.addEventListener("pagehide", this.onPageHide);
      }
    }
    /** Enqueue an explicitly named event. No clicks, forms, or DOM are captured automatically. */
    track(eventName, properties = {}) {
      return this.enqueue(eventName, properties);
    }
    /** Record a page view explicitly, typically from the framework's route-change hook. */
    page(path, properties = {}) {
      const normalizedPath = normalizePath(path);
      if (!normalizedPath) return null;
      return this.enqueue("page_view", properties, normalizedPath);
    }
    /** Send queued events. Failed batches remain queued and retry with bounded backoff. */
    flush() {
      if (this.disabled || this.queue.length === 0) return Promise.resolve(true);
      if (this.inFlight) return this.inFlight;
      const batch = this.createBatch();
      if (!batch.length) return Promise.resolve(false);
      const request = this.sendCurrentBatch(batch);
      this.inFlight = request;
      return request.finally(() => {
        if (this.inFlight === request) this.inFlight = null;
      }).then((sent) => {
        if (sent && !this.disabled && this.queue.length >= this.config.flushAt) void this.flush();
        return sent;
      });
    }
    /** Stop collection and discard pending events, useful when consent is withdrawn. */
    optOut() {
      this.disabled = true;
      this.queue.length = 0;
    }
    /** Resume collection after the host app has obtained consent. */
    optIn() {
      this.disabled = false;
    }
    /** Remove listeners and timers. Optionally flush before disposing. */
    async close(flush = true) {
      if (flush) await this.flush();
      if (this.timer) clearInterval(this.timer);
      if (this.retryTimer) clearTimeout(this.retryTimer);
      if (typeof window !== "undefined") window.removeEventListener("pagehide", this.onPageHide);
      this.timer = null;
      this.retryTimer = null;
    }
    enqueue(eventName, properties, path = normalizePath()) {
      if (this.disabled) return null;
      if (!isValidEventName(eventName)) throw new Error("Invalid analytics event name");
      if (!properties || Array.isArray(properties) || typeof properties !== "object") {
        throw new Error("Analytics properties must be an object");
      }
      const event = createEvent({
        visitorId: this.identity.visitorId,
        sessionId: this.identity.getSessionId(),
        eventName,
        sequence: ++this.sequence,
        path,
        properties
      });
      if (utf8ByteLength(JSON.stringify(event)) > this.config.maxBatchBytes - 256) return null;
      if (this.queue.length >= this.config.maxQueueSize) return null;
      this.queue.push(event);
      if (this.queue.length >= this.config.flushAt) void this.flush();
      return event.id;
    }
    createBatch() {
      const result = [];
      for (const event of this.queue) {
        if (result.length >= this.config.flushAt) break;
        const candidate = [...result, event];
        const body = createBatchBody(this.config, candidate);
        if (utf8ByteLength(body) > this.config.maxBatchBytes) break;
        result.push(event);
      }
      return result;
    }
    async sendCurrentBatch(events) {
      try {
        await sendBatch(this.config, events);
        this.removeBatch(events);
        this.retryDelay = 1e3;
        return true;
      } catch {
        this.scheduleRetry();
        return false;
      }
    }
    sendPendingBeacon() {
      if (this.disabled || this.queue.length === 0) return;
      const events = this.createBatch();
      if (events.length && sendBeacon(this.config, events)) this.removeBatch(events);
    }
    removeBatch(events) {
      const ids = new Set(events.map((event) => event.id));
      for (let index = this.queue.length - 1; index >= 0; index -= 1) {
        if (ids.has(this.queue[index].id)) this.queue.splice(index, 1);
      }
    }
    scheduleRetry() {
      if (this.retryTimer || typeof window === "undefined") return;
      const delay = this.retryDelay;
      this.retryDelay = Math.min(this.retryDelay * 2, 3e4);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.flush();
      }, delay);
    }
  };

  // src/analytics.ts
  function getAnalytics(app = getApp()) {
    return app._getModule("analytics", () => {
      const config = app._getConfig().analytics;
      if (!config) throw new Error("Vntez analytics is not configured");
      return new AnalyticsModule(config);
    });
  }

  // src/core/browser-storage.ts
  var BrowserStorage = class {
    storage;
    constructor(type = "session") {
      if (typeof window === "undefined") {
        throw new Error("Browser storage is only available in browser environments");
      }
      this.storage = type === "session" ? window.sessionStorage : window.localStorage;
    }
    getItem(key) {
      return this.storage.getItem(key);
    }
    setItem(key, value) {
      this.storage.setItem(key, value);
    }
    removeItem(key) {
      this.storage.removeItem(key);
    }
    keys() {
      return Array.from({ length: this.storage.length }, (_, index) => this.storage.key(index)).filter((key) => key !== null);
    }
    clear() {
      this.storage.clear();
    }
  };

  // src/core/safe-json.ts
  function safeJsonParse(json) {
    if (!json) return null;
    try {
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  // src/modules/auth/pkce.ts
  function generateCodeVerifier(provider = globalThis.crypto) {
    const randomBytes = new Uint8Array(64);
    provider.getRandomValues(randomBytes);
    return base64UrlEncode(randomBytes);
  }
  async function generateCodeChallenge(codeVerifier, provider = globalThis.crypto) {
    const data = new TextEncoder().encode(codeVerifier);
    const hash = await provider.subtle.digest("SHA-256", data);
    return base64UrlEncode(new Uint8Array(hash));
  }
  function generateState(provider = globalThis.crypto) {
    const randomBytes = new Uint8Array(32);
    provider.getRandomValues(randomBytes);
    return base64UrlEncode(randomBytes);
  }
  function base64UrlEncode(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  // src/modules/auth/oauth.ts
  var OAuthError = class extends Error {
    constructor(error, status = 400) {
      super(`OAuth operation failed: ${error}`);
      this.error = error;
      this.status = status;
    }
    error;
    status;
  };
  function validateRedirectUri(value) {
    const url = new URL(value);
    if (value.includes("#") || url.username || url.password || /[\s\\]/.test(value) || !(url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
      throw new Error("An explicit HTTPS redirect URI (or HTTP loopback URI) is required");
    }
  }
  function endpoint(config, path) {
    if (!config.clientId) throw new Error("clientId is required");
    validateRedirectUri(config.iamUrl);
    return new URL(path, config.iamUrl);
  }
  async function createPkce() {
    const verifier = generateCodeVerifier();
    return { verifier, challenge: await generateCodeChallenge(verifier), state: generateState() };
  }
  function createAuthorizationUrl(config, options) {
    validateRedirectUri(options.redirectUri);
    if (!options.state || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(options.codeChallenge)) throw new Error("State and S256 challenge are required");
    const url = endpoint(config, "/oauth/authorize");
    const params = new URLSearchParams({
      response_type: "code",
      client_id: config.clientId,
      redirect_uri: options.redirectUri,
      state: options.state,
      code_challenge: options.codeChallenge,
      code_challenge_method: "S256",
      scope: "openid profile email"
    });
    if (options.prompt) params.set("prompt", options.prompt);
    url.search = params.toString();
    return url.href;
  }
  function tokenRequest(config, options) {
    validateRedirectUri(options.redirectUri);
    if (!options.code || !/^[A-Za-z0-9._~-]{43,128}$/.test(options.codeVerifier)) throw new Error("Code and valid PKCE verifier are required");
    return { url: endpoint(config, "/oauth/token"), body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: config.clientId,
      code: options.code,
      code_verifier: options.codeVerifier,
      redirect_uri: options.redirectUri
    }) };
  }
  async function readOAuthResponse(response) {
    if (!response.ok) {
      let error = "request_failed";
      try {
        const data = await response.json();
        if (typeof data.error === "string" && /^[a-z_]{1,64}$/.test(data.error)) error = data.error;
      } catch {
      }
      throw new OAuthError(error, response.status);
    }
    return response.json();
  }
  async function sendTokenRequest(config, options, authorization) {
    const { url, body } = tokenRequest(config, options);
    const data = await readOAuthResponse(await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...authorization ? { Authorization: authorization } : {} },
      body: body.toString(),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(1e4)
    }));
    if (!data || typeof data.access_token !== "string" || !data.access_token || typeof data.token_type !== "string" || data.token_type.toLowerCase() !== "bearer" || typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0) throw new Error("Invalid token response");
    return data;
  }
  function exchangeCode(config, options) {
    if (config.clientType && config.clientType !== "public" || "clientSecret" in config) throw new Error("Confidential clients require @vntez/sdk/server");
    return sendTokenRequest(config, options);
  }
  async function sendRefreshTokenRequest(config, refreshToken, authorization) {
    if (!refreshToken) throw new Error("refreshToken is required");
    const url = endpoint(config, "/oauth/token");
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: config.clientId,
      refresh_token: refreshToken
    });
    const data = await readOAuthResponse(await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...authorization ? { Authorization: authorization } : {} },
      body: body.toString(),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(1e4)
    }));
    if (!data || typeof data.access_token !== "string" || !data.access_token || typeof data.token_type !== "string" || data.token_type.toLowerCase() !== "bearer" || typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
      throw new Error("Invalid token response");
    }
    return data;
  }
  function refreshAccessToken(config, refreshToken) {
    if (config.clientType && config.clientType !== "public" || "clientSecret" in config) {
      throw new Error("Confidential clients require @vntez/sdk/server");
    }
    return sendRefreshTokenRequest(config, refreshToken);
  }
  async function sendRevokeRequest(config, token, authorization) {
    if (!token) return;
    const url = endpoint(config, "/oauth/revoke");
    const body = new URLSearchParams({ client_id: config.clientId, token });
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...authorization ? { Authorization: authorization } : {} },
      body: body.toString(),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5e3)
    }).catch(() => {
    });
  }
  function revokeToken(config, token) {
    if (config.clientType && config.clientType !== "public" || "clientSecret" in config) {
      throw new Error("Confidential clients require @vntez/sdk/server");
    }
    return sendRevokeRequest(config, token);
  }
  async function getUserInfo(config, accessToken) {
    const url = endpoint(config, "/oauth/userinfo");
    url.searchParams.set("app_id", config.clientId);
    const data = await readOAuthResponse(await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5e3)
    }));
    if (!data || typeof data.sub !== "string" || !data.sub) throw new Error("Invalid UserInfo response");
    return data;
  }
  function normalizeUserInfo(user) {
    return {
      ...user,
      id: user.sub,
      email: user.email ?? "",
      avatar: user.avatar ?? user.picture ?? void 0,
      roles: Array.isArray(user.roles) ? user.roles : [],
      permissions: Array.isArray(user.permissions) ? user.permissions : []
    };
  }
  function createLogoutUrl(config, options) {
    const url = endpoint(config, options.endpoint);
    if (options.redirectUri) {
      validateRedirectUri(options.redirectUri);
      url.searchParams.set("post_logout_redirect_uri", options.redirectUri);
    }
    return url.href;
  }

  // src/modules/auth/permissions.ts
  function matchesSinglePermission(granted, required) {
    if (granted === required || granted === "*:*" || granted === "*") return true;
    const gParts = granted.split(":");
    const rParts = required.split(":");
    if (gParts.length === 3 && rParts.length === 3) {
      return (gParts[0] === "*" || gParts[0] === rParts[0]) && (gParts[1] === "*" || gParts[1] === rParts[1]) && (gParts[2] === "*" || gParts[2] === rParts[2]);
    }
    if (gParts.length === 2 && rParts.length === 2) {
      return (gParts[0] === "*" || gParts[0] === rParts[0]) && (gParts[1] === "*" || gParts[1] === rParts[1]);
    }
    if (gParts[gParts.length - 1] === "*") {
      const prefix = granted.slice(0, -1);
      return required.startsWith(prefix);
    }
    return false;
  }
  function hasPermission(user, permission) {
    if (!user || !permission) return false;
    const granted = Array.isArray(user.permissions) ? user.permissions : [];
    return granted.some((g) => matchesSinglePermission(g, permission));
  }
  function hasAnyPermission(user, permissions) {
    if (!user || permissions.length === 0) return false;
    return permissions.some((p) => hasPermission(user, p));
  }
  function hasAllPermissions(user, permissions) {
    if (!user || permissions.length === 0) return false;
    return permissions.every((p) => hasPermission(user, p));
  }
  function hasRole(user, role) {
    if (!user || !role) return false;
    if (user.role === role) return true;
    return Array.isArray(user.roles) && user.roles.includes(role);
  }
  function hasAnyRole(user, roles) {
    if (!user || roles.length === 0) return false;
    return roles.some((r) => hasRole(user, r));
  }
  function isGlobalAdmin(user) {
    if (!user) return false;
    return (user.app_id === null || user.app_id === void 0) && hasRole(user, "admin");
  }

  // src/modules/auth/index.ts
  var TRANSACTION_LIFETIME = 3e5;
  var AuthModule = class {
    config;
    sessionStorage;
    localStorage;
    prefix;
    constructor(config) {
      this.config = { clientId: config.appId, iamUrl: config.iamUrl || "https://vntez-iam.vercel.app" };
      this.prefix = `vntez:${encodeURIComponent(config.appId)}:`;
      this.sessionStorage = new BrowserStorage("session");
      this.localStorage = new BrowserStorage("local");
    }
    async signIn(options) {
      if (typeof window === "undefined") throw new Error("signIn can only be called in a browser environment");
      const requested = options?.redirectUri || window.location.origin;
      const redirectUri = requested.startsWith("/") ? new URL(requested, window.location.origin).href : requested;
      const { verifier, challenge, state } = await createPkce();
      const url = createAuthorizationUrl(this.config, { redirectUri, state, codeChallenge: challenge, prompt: options?.prompt });
      this.pruneTransactions();
      this.sessionStorage.setItem(this.transactionKey(state), JSON.stringify({ verifier, redirectUri, expiresAt: Date.now() + TRANSACTION_LIFETIME }));
      window.location.href = url;
    }
    async handleCallback(redirectUri) {
      if (typeof window === "undefined") throw new Error("handleCallback can only be called in a browser environment");
      const params = new URLSearchParams(window.location.search);
      if (["state", "code", "error"].some((key2) => params.getAll(key2).length > 1)) throw new Error("Duplicate OAuth callback parameters");
      const state = params.get("state");
      if (!state) throw new Error("CSRF state mismatch");
      const key = this.transactionKey(state);
      const tx = safeJsonParse(this.sessionStorage.getItem(key));
      this.sessionStorage.removeItem(key);
      if (!tx || !Number.isFinite(tx.expiresAt) || tx.expiresAt <= Date.now() || tx.expiresAt > Date.now() + TRANSACTION_LIFETIME) throw new Error("Invalid or expired OAuth transaction");
      if (redirectUri && (redirectUri.startsWith("/") ? new URL(redirectUri, window.location.origin).href : redirectUri) !== tx.redirectUri) throw new Error("Redirect URI mismatch");
      if (params.has("error")) throw new OAuthError(/^[a-z_]{1,64}$/.test(params.get("error")) ? params.get("error") : "authorization_failed");
      const code = params.get("code");
      if (!code) throw new Error("Missing authorization code in URL");
      const startedAt = Date.now();
      const token = await exchangeCode(this.config, { code, codeVerifier: tx.verifier, redirectUri: tx.redirectUri });
      const user = normalizeUserInfo(await getUserInfo(this.config, token.access_token));
      const expiresAt = startedAt + token.expires_in * 1e3;
      if (expiresAt <= Date.now()) throw new Error("Token expired during authentication");
      this.localStorage.setItem(this.prefix + "session", JSON.stringify({
        accessToken: token.access_token,
        ...token.refresh_token ? { refreshToken: token.refresh_token } : {},
        user,
        expiresAt
      }));
      return {
        accessToken: token.access_token,
        ...token.refresh_token ? { refreshToken: token.refresh_token } : {},
        user
      };
    }
    async refresh() {
      const raw = safeJsonParse(this.localStorage.getItem(this.prefix + "session"));
      if (!raw?.refreshToken) throw new Error("No refresh token available");
      const startedAt = Date.now();
      const token = await refreshAccessToken(this.config, raw.refreshToken);
      const user = normalizeUserInfo(await getUserInfo(this.config, token.access_token));
      const expiresAt = startedAt + token.expires_in * 1e3;
      const nextRefresh = token.refresh_token || raw.refreshToken;
      this.localStorage.setItem(this.prefix + "session", JSON.stringify({
        accessToken: token.access_token,
        refreshToken: nextRefresh,
        user,
        expiresAt
      }));
      return { accessToken: token.access_token, refreshToken: nextRefresh, user };
    }
    async signOut(redirectUrl) {
      const raw = safeJsonParse(this.localStorage.getItem(this.prefix + "session"));
      this.localStorage.removeItem(this.prefix + "session");
      for (const key of this.sessionStorage.keys()) if (key.startsWith(this.prefix + "transaction:")) this.sessionStorage.removeItem(key);
      if (raw?.refreshToken) {
        try {
          await revokeToken(this.config, raw.refreshToken);
        } catch {
        }
      }
      if (typeof window !== "undefined") window.location.href = createLogoutUrl(this.config, {
        endpoint: "/oauth/logout",
        redirectUri: new URL(redirectUrl || window.location.origin, window.location.origin).href
      });
    }
    getToken() {
      return this.readSession()?.accessToken ?? null;
    }
    getRefreshToken() {
      return this.readSession()?.refreshToken ?? null;
    }
    getUser() {
      return this.readSession()?.user ?? null;
    }
    isAuthenticated() {
      return this.getToken() !== null;
    }
    can(permission) {
      return hasPermission(this.getUser(), permission);
    }
    canAny(permissions) {
      return hasAnyPermission(this.getUser(), permissions);
    }
    canAll(permissions) {
      return hasAllPermissions(this.getUser(), permissions);
    }
    hasRole(role) {
      return hasRole(this.getUser(), role);
    }
    isAdmin() {
      return isGlobalAdmin(this.getUser());
    }
    readSession() {
      try {
        const key = this.prefix + "session";
        const session = safeJsonParse(this.localStorage.getItem(key));
        if (!session || typeof session.accessToken !== "string" || !session.accessToken || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) {
          this.localStorage.removeItem(key);
          return null;
        }
        return session;
      } catch {
        return null;
      }
    }
    transactionKey(state) {
      return this.prefix + "transaction:" + state;
    }
    pruneTransactions() {
      for (const key of this.sessionStorage.keys()) {
        if (!key.startsWith(this.prefix + "transaction:")) continue;
        const tx = safeJsonParse(this.sessionStorage.getItem(key));
        if (!tx || !Number.isFinite(tx.expiresAt) || tx.expiresAt <= Date.now()) this.sessionStorage.removeItem(key);
      }
    }
  };

  // src/auth.ts
  function getAuth(app = getApp()) {
    const config = app._getConfig();
    return app._getModule("auth", () => new AuthModule({
      appId: app._requireClientId("auth"),
      iamUrl: config.iamUrl
    }));
  }

  // src/modules/config/index.ts
  var ConfigModule = class {
    appId;
    remoteConfigUrl;
    environment;
    constructor(config) {
      this.appId = config.appId;
      this.remoteConfigUrl = (config.remoteConfigUrl || config.iamUrl || "https://iam.hnamhocit.workers.dev").replace(/\/+$/, "");
      this.environment = config.environment || "production";
    }
    async get() {
      const url = new URL(`${this.remoteConfigUrl}/api/remote-config/${encodeURIComponent(this.appId)}`);
      if (this.environment !== "production") url.searchParams.set("environment", this.environment);
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Accept": "application/json"
        }
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to get config: ${response.status} ${errorText}`);
      }
      return response.json();
    }
  };

  // src/config.ts
  function getConfig(app = getApp()) {
    const config = app._getConfig();
    return app._getModule("config", () => new ConfigModule({
      appId: app._requireClientId("config"),
      remoteConfigUrl: config.remoteConfigUrl ?? config.iamUrl,
      environment: config.remoteConfigEnvironment
    }));
  }

  // src/modules/upload/index.ts
  var UploadModule = class {
    uploadUrl;
    getAuthToken;
    constructor(config) {
      this.uploadUrl = config.uploadUrl || "https://upload.vntez.com";
      this.getAuthToken = config.getAuthToken;
    }
    getHeaders() {
      const headers = {
        "Accept": "application/json"
      };
      const token = this.getAuthToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      return headers;
    }
    async single(file, filename) {
      const formData = new FormData();
      formData.append("file", file);
      if (filename) {
        formData.append("filename", filename);
      }
      const response = await fetch(`${this.uploadUrl}/upload/single`, {
        method: "POST",
        body: formData,
        headers: this.getHeaders()
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Single upload failed: ${response.status} ${errorText}`);
      }
      return response.json();
    }
    async createMultipart(filename, contentType, size) {
      const response = await fetch(`${this.uploadUrl}/upload/multipart/create`, {
        method: "POST",
        body: JSON.stringify({ filename, contentType, size }),
        headers: {
          ...this.getHeaders(),
          "Content-Type": "application/json"
        }
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Create multipart failed: ${response.status} ${errorText}`);
      }
      return response.json();
    }
    async uploadPart(uploadId, key, partNumber, chunk) {
      const formData = new FormData();
      formData.append("uploadId", uploadId);
      formData.append("key", key);
      formData.append("partNumber", partNumber.toString());
      const blob = chunk instanceof ArrayBuffer ? new Blob([chunk]) : chunk;
      formData.append("chunk", blob);
      const response = await fetch(`${this.uploadUrl}/upload/multipart/upload-part`, {
        method: "POST",
        body: formData,
        headers: this.getHeaders()
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Upload part failed: ${response.status} ${errorText}`);
      }
      return response.json();
    }
    async completeMultipart(uploadId, key, parts) {
      const response = await fetch(`${this.uploadUrl}/upload/multipart/complete`, {
        method: "POST",
        body: JSON.stringify({ uploadId, key, parts }),
        headers: {
          ...this.getHeaders(),
          "Content-Type": "application/json"
        }
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Complete multipart failed: ${response.status} ${errorText}`);
      }
      return response.json();
    }
    async abortMultipart(uploadId, key) {
      const response = await fetch(`${this.uploadUrl}/upload/multipart/abort`, {
        method: "POST",
        body: JSON.stringify({ uploadId, key }),
        headers: {
          ...this.getHeaders(),
          "Content-Type": "application/json"
        }
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Abort multipart failed: ${response.status} ${errorText}`);
      }
    }
    async delete(key) {
      const response = await fetch(`${this.uploadUrl}/upload?key=${encodeURIComponent(key)}`, {
        method: "DELETE",
        headers: this.getHeaders()
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Delete failed: ${response.status} ${errorText}`);
      }
      return response.json();
    }
    async getInfo(key) {
      const response = await fetch(
        `${this.uploadUrl}/upload/info?key=${encodeURIComponent(key)}`,
        {
          method: "GET",
          headers: this.getHeaders()
        }
      );
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Get file info failed: ${response.status} ${errorText}`);
      }
      return response.json();
    }
    getUppyCompanion() {
      const token = this.getAuthToken();
      const headers = {
        "Accept": "application/json"
      };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      return {
        companionUrl: this.uploadUrl,
        headers
      };
    }
  };

  // src/upload.ts
  function getUpload(app = getApp()) {
    app._requireClientId("upload");
    const config = app._getConfig();
    return app._getModule("upload", () => new UploadModule({
      uploadUrl: config.uploadUrl,
      getAuthToken: () => getAuth(app).getToken()
    }));
  }

  // src/core/client.ts
  var Vntez = class extends VntezApp {
    get auth() {
      return getAuth(this);
    }
    get analytics() {
      return getAnalytics(this);
    }
    get config() {
      return getConfig(this);
    }
    get upload() {
      return getUpload(this);
    }
  };
  return __toCommonJS(index_exports);
})();
