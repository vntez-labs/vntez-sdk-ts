import type { VntezAnalyticsConfig } from '../../types';
import { resolveAnalyticsConfig } from './config';
import { createEvent, isValidEventName, type VntezAnalyticsEvent } from './event';
import { AnalyticsIdentity } from './identity';
import { normalizePath, utf8ByteLength } from './id';
import { createBatchBody, sendBatch, sendBeacon } from './transport';

export type { VntezAnalyticsEvent } from './event';

export class AnalyticsModule {
  private readonly config;
  private readonly identity: AnalyticsIdentity;
  private readonly queue: VntezAnalyticsEvent[] = [];
  private sequence = 0;
  private disabled = false;
  private inFlight: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 1000;
  private readonly onPageHide = () => this.sendPendingBeacon();

  constructor(options: VntezAnalyticsConfig) {
    this.config = resolveAnalyticsConfig(options);
    this.identity = new AnalyticsIdentity(this.config.projectKey);

    if (typeof window !== 'undefined') {
      this.timer = setInterval(() => { void this.flush(); }, this.config.flushIntervalMs);
      window.addEventListener('pagehide', this.onPageHide);
    }
  }

  /** Enqueue an explicitly named event. No clicks, forms, or DOM are captured automatically. */
  track(eventName: string, properties: Record<string, unknown> = {}): string | null {
    return this.enqueue(eventName, properties);
  }

  /** Record a page view explicitly, typically from the framework's route-change hook. */
  page(path?: string, properties: Record<string, unknown> = {}): string | null {
    const normalizedPath = normalizePath(path);
    if (!normalizedPath) return null;
    return this.enqueue('page_view', properties, normalizedPath);
  }

  /** Send queued events. Failed batches remain queued and retry with bounded backoff. */
  flush(): Promise<boolean> {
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

  private enqueue(eventName: string, properties: Record<string, unknown>, path = normalizePath()): string | null {
    if (this.disabled) return null;
    if (!isValidEventName(eventName)) throw new Error('Invalid analytics event name');
    if (!properties || Array.isArray(properties) || typeof properties !== 'object') {
      throw new Error('Analytics properties must be an object');
    }

    const event = createEvent({
      visitorId: this.identity.visitorId,
      sessionId: this.identity.getSessionId(),
      eventName,
      sequence: ++this.sequence,
      path,
      properties,
    });
    if (utf8ByteLength(JSON.stringify(event)) > this.config.maxBatchBytes - 256) return null;
    if (this.queue.length >= this.config.maxQueueSize) return null;
    this.queue.push(event);
    if (this.queue.length >= this.config.flushAt) void this.flush();
    return event.id;
  }

  private createBatch(): VntezAnalyticsEvent[] {
    const result: VntezAnalyticsEvent[] = [];
    for (const event of this.queue) {
      if (result.length >= this.config.flushAt) break;
      const candidate = [...result, event];
      const body = createBatchBody(this.config, candidate);
      if (utf8ByteLength(body) > this.config.maxBatchBytes) break;
      result.push(event);
    }
    return result;
  }

  private async sendCurrentBatch(events: VntezAnalyticsEvent[]): Promise<boolean> {
    try {
      await sendBatch(this.config, events);
      this.removeBatch(events);
      this.retryDelay = 1000;
      return true;
    } catch {
      this.scheduleRetry();
      return false;
    }
  }

  private sendPendingBeacon(): void {
    if (this.disabled || this.queue.length === 0) return;
    const events = this.createBatch();
    if (events.length && sendBeacon(this.config, events)) this.removeBatch(events);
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
}
