/**
 * Fastify proxy server
 *
 * Creates a Fastify server that forwards all requests to the upstream API
 * with header rewriting for Cloudflare bypass.
 */

import Fastify, { type FastifyInstance } from "fastify";
import { type Config } from "./config/index.js";
import { forwardRequest } from "./proxy/forwarder.js";

/**
 * Creates and configures a Fastify server with proxy forwarding
 */
export function createServer(config: Config): FastifyInstance {
  const server = Fastify({
    logger: false,
  });

  // Add content type parser for JSON
  server.addContentTypeParser(
    "application/json",
    { parseAs: "string" },
    (_req, body, done) => {
      done(null, body);
    }
  );

  // Add content type parser for all other content types
  server.addContentTypeParser(
    "*",
    { parseAs: "string" },
    (_req, body, done) => {
      done(null, body);
    }
  );

  // Catch-all route that forwards all requests to upstream
  server.all("/*", async (request, reply) => {
    return forwardRequest(request, reply, config);
  });

  return server;
}
