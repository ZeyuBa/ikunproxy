/**
 * Fastify proxy server
 *
 * Creates a Fastify server that forwards all requests to the upstream API
 * with header rewriting for Cloudflare bypass.
 *
 * When an API key is configured, the server fetches and caches the list
 * of available models from the upstream API and serves them at /v1/models.
 */

import Fastify, { type FastifyInstance } from "fastify";
import { type Config } from "./config/index.js";
import { ModelRegistry } from "./models/index.js";
import { forwardRequest } from "./proxy/forwarder.js";
import { EventEmitter } from "./events/index.js";

/** Augment Fastify with the model registry and event emitter decorators */
declare module "fastify" {
  interface FastifyInstance {
    modelRegistry: ModelRegistry;
    eventEmitter: EventEmitter;
  }
}

/**
 * Creates and configures a Fastify server with proxy forwarding
 * and model registry support.
 */
export function createServer(config: Config): FastifyInstance {
  const server = Fastify({
    logger: false,
  });

  // Create event emitter for dashboard events
  const eventEmitter = new EventEmitter();
  server.decorate("eventEmitter", eventEmitter);

  // Create model registry and attach to server for lifecycle management
  const modelRegistry = new ModelRegistry({
    targetUrl: config.targetUrl,
    apiKey: config.apiKey,
    refreshIntervalMs: config.modelRefreshInterval * 1000,
    userAgent: config.userAgent,
  });

  // Store registry on server for access in routes and cleanup
  server.decorate("modelRegistry", modelRegistry);

  // Clean up model registry on server close
  server.addHook("onClose", async () => {
    modelRegistry.stop();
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

  // Serve cached model list when available
  server.get("/v1/models", async (request, reply) => {
    if (modelRegistry.hasModels()) {
      reply.header("Content-Type", "application/json");
      return reply.send(modelRegistry.getModelListResponse());
    }
    // Fall through to proxy if no cached models
    return forwardRequest(request, reply, config);
  });

  // Catch-all route that forwards all requests to upstream
  server.all("/*", async (request, reply) => {
    return forwardRequest(request, reply, config);
  });

  return server;
}

/**
 * Initializes the model registry by fetching models from upstream.
 * Should be called after server creation but before listening.
 */
export async function initializeModels(
  server: FastifyInstance
): Promise<ModelRegistry> {
  const registry = server.modelRegistry;
  await registry.initialize();
  return registry;
}
