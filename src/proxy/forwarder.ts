/**
 * Request forwarder module
 *
 * Handles forwarding requests to the upstream API with header rewriting.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import type { Config } from "../config/index.js";
import { buildUpstreamHeaders, HOP_BY_HOP_HEADERS } from "./headers.js";

/**
 * Forwards a request to the upstream API
 */
export async function forwardRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  config: Config
): Promise<void> {
  const { targetUrl, userAgent } = config;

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

  // Forward the request to upstream
  const upstreamResponse = await fetch(url.toString(), fetchOptions);

  // Set response status
  reply.status(upstreamResponse.status);

  // Forward response headers
  for (const [key, value] of upstreamResponse.headers.entries()) {
    const lowerKey = key.toLowerCase();
    // Skip hop-by-hop headers
    if (!HOP_BY_HOP_HEADERS.has(lowerKey)) {
      reply.header(key, value);
    }
  }

  // Send response body
  const responseBody = await upstreamResponse.text();
  return reply.send(responseBody);
}
