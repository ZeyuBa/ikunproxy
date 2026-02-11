import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createDashboardServer, broadcastToClients } from "./server.js";
import { EventEmitter } from "../events/index.js";
import type { RequestCompleteEvent } from "../events/index.js";
import type { FastifyInstance } from "fastify";

describe("Dashboard Server Broadcasting", () => {
  let server: FastifyInstance | null = null;
  let emitter: EventEmitter;

  beforeEach(() => {
    emitter = new EventEmitter();
  });

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("should broadcast request_complete events to WebSocket clients", async () => {
    // Build dashboard first
    const { execSync } = await import("node:child_process");
    execSync("npm run build:dashboard", { cwd: process.cwd(), stdio: "ignore" });

    server = await createDashboardServer({
      port: 9986,
      staticPath: "dist/dashboard",
    });

    const event: RequestCompleteEvent = {
      id: "req-123",
      method: "POST",
      path: "/v1/chat/completions",
      status: 200,
      latency: 1234,
      timestamp: new Date().toISOString(),
      model: "claude-3-opus-20240229",
      inputTokens: 100,
      outputTokens: 50,
      apiKey: "sk-...cdef",
    };

    // Broadcasting should not throw even with no clients
    expect(() => {
      broadcastToClients(server!, {
        type: "request_complete",
        payload: event,
      });
    }).not.toThrow();
  });

  it("should format broadcast messages correctly", async () => {
    const { execSync } = await import("node:child_process");
    execSync("npm run build:dashboard", { cwd: process.cwd(), stdio: "ignore" });

    server = await createDashboardServer({
      port: 9987,
      staticPath: "dist/dashboard",
    });

    const event: RequestCompleteEvent = {
      id: "req-456",
      method: "GET",
      path: "/v1/models",
      status: 200,
      latency: 100,
      timestamp: new Date().toISOString(),
    };

    // Mock the clients set to capture the message
    const mockSocket = {
      send: vi.fn(),
    };
    (server as any).dashboardClients = new Set([mockSocket]);

    broadcastToClients(server, {
      type: "request_complete",
      payload: event,
    });

    expect(mockSocket.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "request_complete",
        payload: event,
      })
    );
  });

  it("should handle broadcast errors gracefully", async () => {
    const { execSync } = await import("node:child_process");
    execSync("npm run build:dashboard", { cwd: process.cwd(), stdio: "ignore" });

    server = await createDashboardServer({
      port: 9988,
      staticPath: "dist/dashboard",
    });

    const mockSocket = {
      send: vi.fn(() => {
        throw new Error("Send failed");
      }),
    };
    (server as any).dashboardClients = new Set([mockSocket]);

    const event: RequestCompleteEvent = {
      id: "req-error",
      method: "POST",
      path: "/v1/chat/completions",
      status: 500,
      latency: 50,
      timestamp: new Date().toISOString(),
    };

    // Should not throw
    expect(() => {
      broadcastToClients(server!, {
        type: "request_complete",
        payload: event,
      });
    }).not.toThrow();

    // Failed socket should be removed from clients
    expect((server as any).dashboardClients.size).toBe(0);
  });
});
