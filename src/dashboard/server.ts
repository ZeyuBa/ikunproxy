import Fastify, { type FastifyInstance } from "fastify";
import fastifyWebsocket from "@fastify/websocket";
import fastifyStatic from "@fastify/static";
import { join, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

export interface DashboardServerOptions {
  port: number;
  staticPath: string;
}

/**
 * Resolves the dashboard static assets path.
 * Tries multiple locations to support both development and global install.
 */
function resolveStaticPath(requestedPath: string): string {
  // 1. If absolute and exists, use it directly
  if (isAbsolute(requestedPath) && existsSync(requestedPath)) {
    return requestedPath;
  }

  // 2. Relative to package root (via import.meta.url)
  //    In the built bundle, this file lives at dist/index.js
  //    so the dashboard assets are at dist/dashboard/
  const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const fromPackage = join(packageRoot, requestedPath);
  if (existsSync(fromPackage)) {
    return fromPackage;
  }

  // 3. Relative to cwd (development fallback)
  const fromCwd = join(process.cwd(), requestedPath);
  if (existsSync(fromCwd)) {
    return fromCwd;
  }

  throw new Error(
    `Dashboard static path not found. Searched:\n` +
    `  - ${requestedPath}\n` +
    `  - ${fromPackage}\n` +
    `  - ${fromCwd}`
  );
}

/**
 * Creates and starts a Fastify server for the dashboard web UI
 */
export async function createDashboardServer(
  options: DashboardServerOptions
): Promise<FastifyInstance> {
  const server = Fastify({
    logger: false,
  });

  // Register WebSocket plugin
  await server.register(fastifyWebsocket);

  // Resolve static path — works from any cwd
  const staticPath = resolveStaticPath(options.staticPath);

  // Register static file serving
  await server.register(fastifyStatic, {
    root: staticPath,
    prefix: "/",
  });

  // WebSocket endpoint for real-time updates
  server.register(async (fastify) => {
    fastify.get("/ws", { websocket: true }, (socket, req) => {
      // Store socket for broadcasting
      const clients = (server as any).dashboardClients || new Set();
      clients.add(socket);
      (server as any).dashboardClients = clients;

      socket.on("close", () => {
        clients.delete(socket);
      });

      socket.on("error", (err) => {
        console.error("WebSocket error:", err);
        clients.delete(socket);
      });
    });
  });

  // Start the server
  await server.listen({ port: options.port, host: "127.0.0.1" });

  return server;
}

/**
 * Broadcasts a message to all connected WebSocket clients
 */
export function broadcastToClients(
  server: FastifyInstance,
  message: any
): void {
  const clients = (server as any).dashboardClients as Set<any> | undefined;
  if (!clients || clients.size === 0) return;

  const payload = JSON.stringify(message);
  for (const socket of clients) {
    try {
      socket.send(payload);
    } catch (err) {
      console.error("Failed to send message to client:", err);
      clients.delete(socket);
    }
  }
}
