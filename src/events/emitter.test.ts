import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "./emitter.js";
import type { RequestStartEvent, RequestCompleteEvent } from "./types.js";

describe("EventEmitter", () => {
  it("should emit and receive request_start events", () => {
    const emitter = new EventEmitter();
    const handler = vi.fn();

    emitter.on("request_start", handler);

    const event: RequestStartEvent = {
      id: "req-123",
      method: "POST",
      path: "/v1/chat/completions",
      timestamp: new Date().toISOString(),
    };

    emitter.emit("request_start", event);

    expect(handler).toHaveBeenCalledWith(event);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("should emit and receive request_complete events", () => {
    const emitter = new EventEmitter();
    const handler = vi.fn();

    emitter.on("request_complete", handler);

    const event: RequestCompleteEvent = {
      id: "req-123",
      method: "POST",
      path: "/v1/chat/completions",
      status: 200,
      latency: 1234,
      timestamp: new Date().toISOString(),
      model: "claude-3-opus-20240229",
      inputTokens: 100,
      outputTokens: 50,
      apiKey: "sk-...abc123",
    };

    emitter.emit("request_complete", event);

    expect(handler).toHaveBeenCalledWith(event);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("should support multiple listeners for the same event", () => {
    const emitter = new EventEmitter();
    const handler1 = vi.fn();
    const handler2 = vi.fn();

    emitter.on("request_complete", handler1);
    emitter.on("request_complete", handler2);

    const event: RequestCompleteEvent = {
      id: "req-456",
      method: "GET",
      path: "/v1/models",
      status: 200,
      latency: 100,
      timestamp: new Date().toISOString(),
    };

    emitter.emit("request_complete", event);

    expect(handler1).toHaveBeenCalledWith(event);
    expect(handler2).toHaveBeenCalledWith(event);
  });

  it("should allow removing listeners", () => {
    const emitter = new EventEmitter();
    const handler = vi.fn();

    emitter.on("request_start", handler);
    emitter.off("request_start", handler);

    const event: RequestStartEvent = {
      id: "req-789",
      method: "POST",
      path: "/v1/messages",
      timestamp: new Date().toISOString(),
    };

    emitter.emit("request_start", event);

    expect(handler).not.toHaveBeenCalled();
  });

  it("should not throw if emitting with no listeners", () => {
    const emitter = new EventEmitter();

    const event: RequestStartEvent = {
      id: "req-999",
      method: "POST",
      path: "/v1/chat/completions",
      timestamp: new Date().toISOString(),
    };

    expect(() => emitter.emit("request_start", event)).not.toThrow();
  });

  it("should handle errors in listeners gracefully", () => {
    const emitter = new EventEmitter();
    const errorHandler = vi.fn(() => {
      throw new Error("Handler error");
    });
    const successHandler = vi.fn();

    emitter.on("request_complete", errorHandler);
    emitter.on("request_complete", successHandler);

    const event: RequestCompleteEvent = {
      id: "req-error",
      method: "POST",
      path: "/v1/chat/completions",
      status: 500,
      latency: 50,
      timestamp: new Date().toISOString(),
    };

    // Should not throw, and second handler should still be called
    expect(() => emitter.emit("request_complete", event)).not.toThrow();
    expect(successHandler).toHaveBeenCalledWith(event);
  });
});
