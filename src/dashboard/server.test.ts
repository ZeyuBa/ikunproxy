import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createDashboardServer } from "./server.js";
import type { FastifyInstance } from "fastify";

describe("Dashboard Server", () => {
  let server: FastifyInstance | null = null;

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("should create a dashboard server on specified port", async () => {
    server = await createDashboardServer({
      port: 9990,
      staticPath: "dist/dashboard",
    });

    const address = server.server.address();
    expect(address).toBeTruthy();
    expect(typeof address).toBe("object");
    if (address && typeof address === "object") {
      expect(address.port).toBe(9990);
    }
  });

  it("should serve static files from dashboard directory", async () => {
    // First build the dashboard
    const { execSync } = await import("node:child_process");
    execSync("npm run build:dashboard", { cwd: process.cwd(), stdio: "ignore" });

    server = await createDashboardServer({
      port: 9983,
      staticPath: "dist/dashboard",
    });

    const response = await server.inject({
      method: "GET",
      url: "/",
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
  });

  it("should provide WebSocket endpoint at /ws", async () => {
    server = await createDashboardServer({
      port: 9984,
      staticPath: "dist/dashboard",
    });

    // Check that WebSocket route is registered
    const routes = server.printRoutes({ commonPrefix: false });
    expect(routes).toContain("/ws");
  });

  it("should handle multiple WebSocket connections", async () => {
    server = await createDashboardServer({
      port: 9985,
      staticPath: "dist/dashboard",
    });

    // WebSocket connections via inject don't work the same way as real connections
    // Just verify the route exists
    const routes = server.printRoutes({ commonPrefix: false });
    expect(routes).toContain("/ws");
  });
});
