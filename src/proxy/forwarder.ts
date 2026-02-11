/**
 * Request forwarder module
 *
 * Handles forwarding requests to the upstream API with header rewriting.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import type { Config } from "../config/index.js";

/** Headers that should not be forwarded (hop-by-hop headers) */
const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "host",
]);

/**
 * Builds headers to forward to upstream, filtering hop-by-hop headers
 * and setting the User-Agent
 */
export function buildUpstreamHeaders(
  incomingHeaders: Record<string, string | string[] | undefined>,
  userAgent: string
): Record<string, string> {
  const headers: Record<string, string> = {};

  for (const [key, value] of Object.entries(incomingHeaders)) {
    const lowerKey = key.toLowerCase();

    // Skip hop-by-hop headers
    if (HOP_BY_HOP_HEADERS.has(lowerKey)) {
      continue;
    }

    // Convert array headers to comma-separated string
    if (Array.isArray(value)) {
      headers[key] = value.join(", ");
    } else if (value !== undefined) {
      headers[key] = value;
    }
  }

  // Set the User-Agent for Cloudflare bypass
  headers["user-agent"] = userAgent;

  return headers;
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
