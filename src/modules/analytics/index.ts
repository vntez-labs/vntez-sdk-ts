import type { VntezAnalyticsConfig } from '../../types';

export interface VntezAnalyticsEvent {
  id: string;
  visitor_id: string;
  session_id: string;
  event_name: string;
  occurred_at: string;
  sequence: number;
  path: string | null;
  properties: Record<string, unknown>;
}

type PersistedSession = { id: string; lastActivityAt: number };
const SESSION_IDLE_MS = 30 * 60 * 1000;
const EVENT_NAME = /^[a-zA-Z][a-zA-Z0-9_.:-]{0,99}$/;

function makeId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function normalizePath(path?: string): string | null {
  const raw = path ?? (typeof window === 'undefined' ? undefined : window.location.pathname);
  if (!raw) return null;
  try {
    const parsed = new URL(raw, typeof window === 'undefined' ? 'https://vntez.invalid' : window.location.origin);
    return parsed.pathname.slice(0, 2048) || '/';
  } catch {
    return null;
  }
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

export class AnalyticsModule {
  private readonly config: Required<Pick<VntezAnalyticsConfig, 'projectKey' | 'endpoint'>> & VntezAnalyticsConfig;
  private readonly queue: VntezAnalyticsEvent[] = [];
  private readonly visitorId: string;
  private readonly storageKey: string;
  private sequence = 0;
  private disabled = false;
  private inFlight: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 1000;
  private readonly onPageHide = () => this.sendBeacon();

  constructor(options: VntezAnalyticsConfig) {
    if (!options.projectKey?.trim()) throw new Error('Analytics requires projectKey');
    if (!options.endpoint?.trim()) throw new Error('Analytics requires endpoint');
    this.config = {
      ...options,
      projectKey: options.projectKey.trim(),
      endpoint: options.endpoint.replace(/\/+$/, ''),
      flushAt: Math.max(1, Math.floor(options.flushAt ?? 20)),
      flushIntervalMs: Math.max(1000, options.flushIntervalMs ?? 5000),
      maxQueueSize: Math.max(1, Math.floor(options.maxQueueSize ?? 500)),
      maxBatchBytes: Math.max(1024, options.maxBatchBytes ?? 48_000),
    };
    this.storageKey = `vntez:analytics:${encodeURIComponent(this.config.projectKey)}`;
    this.visitorId = this.readOrCreateVisitorId();

    if (typeof window !== 'undefined') {
      this.timer = setInterval(() => { void this.flush(); }, this.config.flushIntervalMs);
      window.addEventListener('pagehide', this.onPageHide);
    }
  }

  /** Enqueue an explicitly named event. No clicks, forms, or DOM are captured automatically. */
  track(eventName: string, properties: Record<string, unknown> = {}): string | null {
    return this.enqueue(eventName, properties);
  }

  private enqueue(eventName: string, properties: Record<string, unknown>, path = normalizePath()): string | null {
    if (this.disabled) return null;
    if (!EVENT_NAME.test(eventName)) throw new Error('Invalid analytics event name');
    if (!properties || Array.isArray(properties) || typeof properties !== 'object') {
      throw new Error('Analytics properties must be an object');
    }

    const id = makeId();
    const event: VntezAnalyticsEvent = {
      id,
      visitor_id: this.visitorId,
      session_id: this.readOrCreateSessionId(),
      event_name: eventName,
      occurred_at: new Date().toISOString(),
      sequence: ++this.sequence,
      path,
      properties,
    };
    if (byteLength(JSON.stringify(event)) > this.config.maxBatchBytes! - 256) return null;
    if (this.queue.length >= this.config.maxQueueSize!) return null;
    this.queue.push(event);
    if (this.queue.length >= this.config.flushAt!) void this.flush();
    return id;
  }

  /** Record a page view explicitly, typically from the framework's route-change hook. */
  page(path?: string, properties: Record<string, unknown> = {}): string | null {
    const normalized = normalizePath(path);
    if (!normalized) return null;
    return this.enqueue('page_view', properties, normalized);
  }

  /** Send queued events. Failed batches remain queued and retry with bounded backoff. */
  flush(): Promise<boolean> {
    if (this.disabled || this.queue.length === 0) return Promise.resolve(true);
    if (this.inFlight) return this.inFlight;
    const batch = this.createBatch();
    if (!batch.length) return Promise.resolve(false);
    this.inFlight = this.sendBatch(batch).finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  /** Stop collection and discard pending events, useful when consent is withdrawn. */
  optOut(): void {
    this.disabled = true;
    this.queue.length = 0;
  }

  /** Resume collection after the host app has obtained consent. */
  optIn(): void { this.disabled = false; }

  /** Remove listeners and timers. Optionally flush before disposing. */
  async close(flush = true): Promise<void> {
    if (flush) await this.flush();
    if (this.timer) clearInterval(this.timer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.onPageHide);
    this.timer = null;
    this.retryTimer = null;
  }

  private createBatch(): VntezAnalyticsEvent[] {
    const result: VntezAnalyticsEvent[] = [];
    const max = this.config.flushAt!;
    for (const event of this.queue) {
      if (result.length >= max) break;
      const candidate = [...result, event];
      const body = this.createBody(candidate);
      if (byteLength(body) > this.config.maxBatchBytes!) break;
      result.push(event);
    }
    return result;
  }

  private createBody(events: VntezAnalyticsEvent[]): string {
    return JSON.stringify({ project_key: this.config.projectKey, events });
  }

  private async sendBatch(events: VntezAnalyticsEvent[]): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.endpoint}/v1/collect/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: this.createBody(events),
        credentials: 'omit',
        redirect: 'error',
      });
      if (!response.ok) throw new Error('Analytics batch rejected');
      this.removeBatch(events);
      this.retryDelay = 1000;
      if (this.queue.length >= this.config.flushAt!) void this.flush();
      return true;
    } catch {
      this.scheduleRetry();
      return false;
    }
  }

  private sendBeacon(): void {
    if (this.disabled || this.queue.length === 0 || typeof navigator === 'undefined' || !navigator.sendBeacon) return;
    const events = this.createBatch();
    if (!events.length) return;
    const body = new Blob([this.createBody(events)], { type: 'application/json' });
    if (navigator.sendBeacon(`${this.config.endpoint}/v1/collect/batch`, body)) this.removeBatch(events);
  }

  private removeBatch(events: VntezAnalyticsEvent[]): void {
    const ids = new Set(events.map((event) => event.id));
    for (let index = this.queue.length - 1; index >= 0; index -= 1) {
      if (ids.has(this.queue[index]!.id)) this.queue.splice(index, 1);
    }
  }

  private scheduleRetry(): void {
    if (this.retryTimer || typeof window === 'undefined') return;
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, 30_000);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flush();
    }, delay);
  }

  private readOrCreateVisitorId(): string {
    return this.readOrCreateId('localStorage', `${this.storageKey}:visitor`);
  }

  private readOrCreateSessionId(): string {
    const key = `${this.storageKey}:session`;
    const now = Date.now();
    try {
      const storage = typeof window === 'undefined' ? undefined : window.sessionStorage;
      const current = storage?.getItem(key);
      const parsed = current ? JSON.parse(current) as PersistedSession : null;
      if (parsed?.id && now - parsed.lastActivityAt < SESSION_IDLE_MS) {
        storage?.setItem(key, JSON.stringify({ ...parsed, lastActivityAt: now }));
        return parsed.id;
      }
      const session = { id: makeId(), lastActivityAt: now };
      storage?.setItem(key, JSON.stringify(session));
      return session.id;
    } catch {
      return makeId();
    }
  }

  private readOrCreateId(storageName: 'localStorage', key: string): string {
    try {
      const storage = typeof window === 'undefined' ? undefined : window[storageName];
      const current = storage?.getItem(key);
      if (current) return current;
      const next = makeId();
      storage?.setItem(key, next);
      return next;
    } catch {
      return makeId();
    }
  }
}
