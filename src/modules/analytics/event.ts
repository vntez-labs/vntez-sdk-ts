import { createId } from './id';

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

const EVENT_NAME = /^[a-zA-Z][a-zA-Z0-9_.:-]{0,99}$/;

export function isValidEventName(name: string): boolean {
  return EVENT_NAME.test(name);
}

export function createEvent(input: {
  visitorId: string;
  sessionId: string;
  eventName: string;
  sequence: number;
  path: string | null;
  properties: Record<string, unknown>;
}): VntezAnalyticsEvent {
  return {
    id: createId(),
    visitor_id: input.visitorId,
    session_id: input.sessionId,
    event_name: input.eventName,
    occurred_at: new Date().toISOString(),
    sequence: input.sequence,
    path: input.path,
    properties: input.properties,
  };
}
