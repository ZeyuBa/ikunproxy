/**
 * Event payload for when a request starts
 */
export interface RequestStartEvent {
  id: string;
  method: string;
  path: string;
  timestamp: string;
}

/**
 * Event payload for when a request completes
 */
export interface RequestCompleteEvent {
  id: string;
  method: string;
  path: string;
  status: number;
  latency: number;
  timestamp: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  apiKey?: string;
}

/**
 * All event types supported by the emitter
 */
export type EventType = "request_start" | "request_complete";

/**
 * Event payload map
 */
export interface EventPayloadMap {
  request_start: RequestStartEvent;
  request_complete: RequestCompleteEvent;
}
