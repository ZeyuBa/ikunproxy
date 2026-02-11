import Fastify, { type FastifyInstance } from "fastify";
import fastifyWebsocket from "@fastify/websocket";
import fastifyStatic from "@fastify/static";
import { join, isAbsolute } from "node:path";
import { existsSync } from "node:fs";

export interface DashboardServerOptions {
  port: number;
  staticPath: string;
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

  // Resolve static path to absolute path
  let staticPath = options.staticPath;
  if (!isAbsolute(staticPath)) {
    staticPath = join(process.cwd(), staticPath);
  }

  if (!existsSync(staticPath)) {
    throw new Error(`Dashboard static path does not exist: ${staticPath}`);
  }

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
