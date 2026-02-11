import type { FastifyRequest, FastifyReply } from "fastify";
import type { EventEmitter, RequestCompleteEvent } from "../events/index.js";

/**
 * Data captured at request start
 */
export interface RequestStartData {
  id: string;
  method: string;
  path: string;
  timestamp: string;
  model?: string;
  apiKey?: string;
}

/**
 * Extracts model name from request body
 */
function extractModel(body: unknown): string | undefined {
  if (typeof body !== "string") {
    return undefined;
  }

  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    if (typeof parsed.model === "string") {
      return parsed.model;
    }
  } catch {
    // Invalid JSON, ignore
  }

  return undefined;
}

/**
 * Extracts and masks API key from headers
 * Returns format: "sk-...abcd" (last 4 chars only)
 */
function extractApiKey(headers: Record<string, string | string[] | undefined>): string | undefined {
  const authHeader = headers.authorization || headers.Authorization;
  const apiKeyHeader = headers["x-api-key"] || headers["X-API-Key"];

  let key: string | undefined;

  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    key = authHeader.slice(7);
  } else if (typeof apiKeyHeader === "string") {
    key = apiKeyHeader;
  }

  if (!key || key.length < 8) {
    return undefined;
  }

  // Mask to last 4 characters
  return `${key.slice(0, 3)}...${key.slice(-4)}`;
}

/**
 * Extracts token counts from response body
 * Supports both Anthropic (input_tokens/output_tokens) and OpenAI (prompt_tokens/completion_tokens) formats
 */
function extractTokens(body: string): { inputTokens?: number; outputTokens?: number } {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const usage = parsed.usage as Record<string, unknown> | undefined;

    if (!usage) {
      return {};
    }

    // Try Anthropic format first
    const inputTokens = typeof usage.input_tokens === "number" ? usage.input_tokens : undefined;
    const outputTokens = typeof usage.output_tokens === "number" ? usage.output_tokens : undefined;

    if (inputTokens !== undefined || outputTokens !== undefined) {
      return { inputTokens, outputTokens };
    }

    // Try OpenAI format
    const promptTokens = typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : undefined;
    const completionTokens = typeof usage.completion_tokens === "number" ? usage.completion_tokens : undefined;

    return {
      inputTokens: promptTokens,
      outputTokens: completionTokens,
    };
  } catch {
    return {};
  }
}

/**
 * Creates an interceptor that captures request/response data and emits events
 */
export function createInterceptor(emitter: EventEmitter) {
  return {
    /**
     * Captures request data at the start of a request
     */
    captureRequest(request: FastifyRequest, reply: FastifyReply): RequestStartData {
      const data: RequestStartData = {
        id: request.id,
        method: request.method,
        path: request.url,
        timestamp: new Date().toISOString(),
        model: extractModel(request.body),
        apiKey: extractApiKey(request.headers as Record<string, string | string[] | undefined>),
      };

      return data;
    },

    /**
     * Captures response data and emits request_complete event
     */
    captureResponse(
      startData: RequestStartData,
      responseBody: string,
      status: number,
      latency: number
    ): void {
      const tokens = extractTokens(responseBody);

      const event: RequestCompleteEvent = {
        id: startData.id,
        method: startData.method,
        path: startData.path,
        status,
        latency,
        timestamp: startData.timestamp,
        model: startData.model,
        inputTokens: tokens.inputTokens,
        outputTokens: tokens.outputTokens,
        apiKey: startData.apiKey,
      };

      emitter.emit("request_complete", event);
    },
  };
}
