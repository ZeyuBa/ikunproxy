import { describe, it, expect, vi, beforeEach } from "vitest";
import { createInterceptor } from "./interceptor.js";
import type { EventEmitter } from "../events/index.js";
import type { FastifyRequest, FastifyReply } from "fastify";

describe("Interceptor", () => {
  let mockEmitter: EventEmitter;
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    mockEmitter = {
      emit: vi.fn(),
      on: vi.fn(),
      off: vi.fn(),
      removeAllListeners: vi.fn(),
      listenerCount: vi.fn(),
    } as any;

    mockRequest = {
      id: "req-123",
      method: "POST",
      url: "/v1/chat/completions",
      headers: {
        authorization: "Bearer sk-test1234567890abcdef",
      },
      body: JSON.stringify({
        model: "claude-3-opus-20240229",
        messages: [{ role: "user", content: "Hello" }],
      }),
    };

    mockReply = {
      statusCode: 200,
    };
  });

  it("should extract model name from request body", () => {
    const interceptor = createInterceptor(mockEmitter);
    const data = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    expect(data.model).toBe("claude-3-opus-20240229");
  });

  it("should extract API key from Authorization header", () => {
    const interceptor = createInterceptor(mockEmitter);
    const data = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    expect(data.apiKey).toBe("sk-...cdef");
  });

  it("should extract API key from x-api-key header", () => {
    mockRequest.headers = {
      "x-api-key": "sk-test9876543210fedcba",
    };

    const interceptor = createInterceptor(mockEmitter);
    const data = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    expect(data.apiKey).toBe("sk-...dcba");
  });

  it("should mask API key to last 4 characters", () => {
    const interceptor = createInterceptor(mockEmitter);
    const data = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    expect(data.apiKey).toMatch(/^sk-\.\.\./);
    expect(data.apiKey?.length).toBeLessThan(20);
  });

  it("should handle missing model in request body", () => {
    mockRequest.body = JSON.stringify({
      messages: [{ role: "user", content: "Hello" }],
    });

    const interceptor = createInterceptor(mockEmitter);
    const data = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    expect(data.model).toBeUndefined();
  });

  it("should handle invalid JSON in request body", () => {
    mockRequest.body = "not valid json";

    const interceptor = createInterceptor(mockEmitter);
    const data = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    expect(data.model).toBeUndefined();
  });

  it("should extract token counts from response body", () => {
    const interceptor = createInterceptor(mockEmitter);
    const startData = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    const responseBody = JSON.stringify({
      id: "msg-123",
      model: "claude-3-opus-20240229",
      usage: {
        input_tokens: 100,
        output_tokens: 50,
      },
    });

    interceptor.captureResponse(startData, responseBody, 200, 1234);

    expect(mockEmitter.emit).toHaveBeenCalledWith(
      "request_complete",
      expect.objectContaining({
        inputTokens: 100,
        outputTokens: 50,
      })
    );
  });

  it("should handle OpenAI token format", () => {
    const interceptor = createInterceptor(mockEmitter);
    const startData = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    const responseBody = JSON.stringify({
      id: "chatcmpl-123",
      model: "gpt-4",
      usage: {
        prompt_tokens: 100,
        completion_tokens: 50,
      },
    });

    interceptor.captureResponse(startData, responseBody, 200, 1234);

    expect(mockEmitter.emit).toHaveBeenCalledWith(
      "request_complete",
      expect.objectContaining({
        inputTokens: 100,
        outputTokens: 50,
      })
    );
  });

  it("should emit request_complete event with correct data", () => {
    const interceptor = createInterceptor(mockEmitter);
    const startData = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    const responseBody = JSON.stringify({
      usage: { input_tokens: 100, output_tokens: 50 },
    });

    interceptor.captureResponse(startData, responseBody, 200, 1234);

    expect(mockEmitter.emit).toHaveBeenCalledWith(
      "request_complete",
      expect.objectContaining({
        id: "req-123",
        method: "POST",
        path: "/v1/chat/completions",
        status: 200,
        latency: 1234,
        model: "claude-3-opus-20240229",
        inputTokens: 100,
        outputTokens: 50,
        apiKey: "sk-...cdef",
      })
    );
  });

  it("should handle response without token usage", () => {
    const interceptor = createInterceptor(mockEmitter);
    const startData = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    const responseBody = JSON.stringify({ id: "msg-123" });

    interceptor.captureResponse(startData, responseBody, 200, 500);

    expect(mockEmitter.emit).toHaveBeenCalledWith(
      "request_complete",
      expect.objectContaining({
        inputTokens: undefined,
        outputTokens: undefined,
      })
    );
  });

  it("should handle invalid JSON in response body", () => {
    const interceptor = createInterceptor(mockEmitter);
    const startData = interceptor.captureRequest(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply
    );

    interceptor.captureResponse(startData, "not valid json", 200, 500);

    expect(mockEmitter.emit).toHaveBeenCalledWith(
      "request_complete",
      expect.objectContaining({
        status: 200,
        latency: 500,
      })
    );
  });
});
