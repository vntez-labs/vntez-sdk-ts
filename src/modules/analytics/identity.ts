import { createId } from './id';

interface PersistedSession {
  id: string;
  lastActivityAt: number;
}

const SESSION_IDLE_MS = 30 * 60 * 1000;

export class AnalyticsIdentity {
  readonly visitorId: string;
  private readonly storageKey: string;

  constructor(projectKey: string) {
    this.storageKey = `vntez:analytics:${encodeURIComponent(projectKey)}`;
    this.visitorId = this.readOrCreateId('localStorage', `${this.storageKey}:visitor`);
  }

  getSessionId(): string {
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
      const session = { id: createId(), lastActivityAt: now };
      storage?.setItem(key, JSON.stringify(session));
      return session.id;
    } catch {
      return createId();
    }
  }

  private readOrCreateId(storageName: 'localStorage', key: string): string {
    try {
      const storage = typeof window === 'undefined' ? undefined : window[storageName];
      const current = storage?.getItem(key);
      if (current) return current;
      const next = createId();
      storage?.setItem(key, next);
      return next;
    } catch {
      return createId();
    }
  }
}
