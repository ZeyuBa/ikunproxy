/**
 * Tests for error handling and upstream failure responses
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "../server.js";
import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

describe("error handling", () => {
  describe("upstream 4xx/5xx passthrough", () => {
    let mockUpstream: Server;
    let mockUpstreamPort: number;

    beforeAll(async () => {
      mockUpstream = createHttpServer((req, res) => {
        if (req.url === "/v1/401") {
          res.statusCode = 401;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: { message: "Invalid API key" } }));
        } else if (req.url === "/v1/403") {
          res.statusCode = 403;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: { message: "Permission denied" } }));
        } else if (req.url === "/v1/404") {
          res.statusCode = 404;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: { message: "Not found" } }));
        } else if (req.url === "/v1/429") {
          res.statusCode = 429;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Retry-After", "60");
          res.end(JSON.stringify({ error: { message: "Rate limited" } }));
        } else if (req.url === "/v1/500") {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: { message: "Internal server error" } }));
        } else if (req.url === "/v1/503") {
          res.statusCode = 503;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: { message: "Service unavailable" } }));
        } else {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: true }));
        }
      });

      await new Promise<void>((resolve) => {
        mockUpstream.listen(0, "127.0.0.1", () => {
          mockUpstreamPort = (mockUpstream.address() as AddressInfo).port;
          resolve();
        });
      });
    });

    afterAll(async () => {
      await new Promise<void>((resolve) => {
        mockUpstream.close(() => resolve());
      });
    });

    it("should passthrough 401 Unauthorized", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/401`);
      const data = await response.json() as { error: { message: string } };

      expect(response.status).toBe(401);
      expect(data.error.message).toBe("Invalid API key");

      await server.close();
    });

    it("should passthrough 403 Forbidden", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/403`);
      const data = await response.json() as { error: { message: string } };

      expect(response.status).toBe(403);
      expect(data.error.message).toBe("Permission denied");

      await server.close();
    });

    it("should passthrough 404 Not Found", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/404`);
      const data = await response.json() as { error: { message: string } };

      expect(response.status).toBe(404);
      expect(data.error.message).toBe("Not found");

      await server.close();
    });

    it("should passthrough 429 Rate Limited with Retry-After header", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/429`);
      const data = await response.json() as { error: { message: string } };

      expect(response.status).toBe(429);
      expect(data.error.message).toBe("Rate limited");
      expect(response.headers.get("retry-after")).toBe("60");

      await server.close();
    });

    it("should passthrough 500 Internal Server Error", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/500`);
      const data = await response.json() as { error: { message: string } };

      expect(response.status).toBe(500);
      expect(data.error.message).toBe("Internal server error");

      await server.close();
    });

    it("should passthrough 503 Service Unavailable", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/503`);
      const data = await response.json() as { error: { message: string } };

      expect(response.status).toBe(503);
      expect(data.error.message).toBe("Service unavailable");

      await server.close();
    });
  });

  describe("connection errors", () => {
    it("should return 502 Bad Gateway when upstream is unreachable", async () => {
      const server = createServer({
        port: 0,
        // Non-existent upstream
        targetUrl: "http://127.0.0.1:59999",
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/models`);
      const data = await response.json() as { error: { type: string; message: string } };

      expect(response.status).toBe(502);
      expect(data.error).toBeDefined();
      expect(data.error.type).toBe("proxy_error");

      await server.close();
    });
  });
});
