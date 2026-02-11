import type { EventType, EventPayloadMap } from "./types.js";

type EventHandler<T extends EventType> = (payload: EventPayloadMap[T]) => void;

/**
 * Type-safe event emitter for proxy events
 */
export class EventEmitter {
  private listeners: Map<EventType, Set<EventHandler<any>>> = new Map();

  /**
   * Register an event listener
   */
  on<T extends EventType>(event: T, handler: EventHandler<T>): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
  }

  /**
   * Remove an event listener
   */
  off<T extends EventType>(event: T, handler: EventHandler<T>): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.delete(handler);
    }
  }

  /**
   * Emit an event to all registered listeners
   */
  emit<T extends EventType>(event: T, payload: EventPayloadMap[T]): void {
    const handlers = this.listeners.get(event);
    if (!handlers || handlers.size === 0) {
      return;
    }

    for (const handler of handlers) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`Error in event handler for ${event}:`, error);
      }
    }
  }

  /**
   * Remove all listeners for a specific event, or all events if no event specified
   */
  removeAllListeners(event?: EventType): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  /**
   * Get the number of listeners for a specific event
   */
  listenerCount(event: EventType): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}
