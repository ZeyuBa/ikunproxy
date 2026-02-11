/**
 * Request forwarder module
 *
 * Handles forwarding requests to the upstream API with header rewriting.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import type { Config } from "../config/index.js";
import { buildUpstreamHeaders, HOP_BY_HOP_HEADERS } from "./headers.js";
import { createInterceptor } from "./interceptor.js";
import type { EventEmitter } from "../events/index.js";

/**
 * Checks whether a request is a streaming request based on body or Accept header
 */
function isStreamingRequest(request: FastifyRequest): boolean {
  const accept = request.headers["accept"] ?? "";
  if (accept.includes("text/event-stream")) {
    return true;
  }
  if (typeof request.body === "string") {
    try {
      const parsed = JSON.parse(request.body) as Record<string, unknown>;
      return parsed.stream === true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Forwards a request to the upstream API
 */
export async function forwardRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  config: Config
): Promise<void> {
  const { targetUrl, userAgent } = config;

  // Get event emitter from server if available
  const eventEmitter = (request.server as any).eventEmitter as EventEmitter | undefined;
  const interceptor = eventEmitter ? createInterceptor(eventEmitter) : null;

  // Capture request start time and data
  const startTime = Date.now();
  const requestData = interceptor?.captureRequest(request, reply);

  // Build the upstream URL
  const url = new URL(request.url, targetUrl);

  // Build headers
  const headers = buildUpstreamHeaders(
    request.headers as Record<string, string | string[] | undefined>,
    userAgent
  );

  // Prepare fetch options
  const fetchOptions: RequestInit = {
    method: request.method,
    headers,
  };

  // Add body for methods that support it
  if (request.body !== undefined && request.body !== null) {
    if (typeof request.body === "string") {
      fetchOptions.body = request.body;
    } else if (Buffer.isBuffer(request.body)) {
      fetchOptions.body = request.body;
    } else {
      fetchOptions.body = JSON.stringify(request.body);
    }
  }

  let upstreamResponse: Response;
  try {
    // Forward the request to upstream (30s timeout for regular, 300s for streaming)
    const timeoutMs = isStreamingRequest(request) ? 300_000 : 30_000;
    upstreamResponse = await fetch(url.toString(), {
      ...fetchOptions,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    // Calculate latency for error case
    const latency = Date.now() - startTime;

    // Emit event for failed request
    if (interceptor && requestData) {
      interceptor.captureResponse(requestData, JSON.stringify({ error: "connection_failed" }), 502, latency);
    }

    // Connection error - return 502 Bad Gateway
    reply.status(502);
    reply.header("Content-Type", "application/json");
    return reply.send({
      error: {
        type: "proxy_error",
        message: "Failed to connect to upstream server",
        details: error instanceof Error ? error.message : String(error),
      },
    });
  }

  // Set response status
  reply.status(upstreamResponse.status);

  // Headers to skip in the response: hop-by-hop headers plus encoding headers
  // that are no longer valid because fetch() automatically decompresses the body.
  const skipResponseHeaders = new Set([
    ...HOP_BY_HOP_HEADERS,
    "content-encoding",
    "content-length",
  ]);

  // Forward response headers
  for (const [key, value] of upstreamResponse.headers.entries()) {
    const lowerKey = key.toLowerCase();
    if (!skipResponseHeaders.has(lowerKey)) {
      reply.header(key, value);
    }
  }

  // Read response body for interception
  let responseBody: string;
  if (upstreamResponse.body) {
    responseBody = await upstreamResponse.text();
  } else {
    responseBody = "";
  }

  // Calculate latency and emit event
  const latency = Date.now() - startTime;
  if (interceptor && requestData) {
    interceptor.captureResponse(requestData, responseBody, upstreamResponse.status, latency);
  }

  // Send response to client
  return reply.send(responseBody);
}
