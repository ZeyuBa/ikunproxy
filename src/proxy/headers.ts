/**
 * Header rewriting module for Cloudflare bypass
 *
 * Handles filtering hop-by-hop headers and setting the User-Agent
 * header to bypass Cloudflare's httpx blocking.
 */

/** Headers that should not be forwarded (hop-by-hop headers) */
export const HOP_BY_HOP_HEADERS = new Set([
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
 * and setting the User-Agent for Cloudflare bypass
 *
 * @param incomingHeaders - Headers from the incoming request
 * @param userAgent - User-Agent string to set for Cloudflare bypass
 * @returns Headers object to send to upstream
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
