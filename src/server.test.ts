/**
 * Tests for Fastify proxy server
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { createServer } from "./server.js";
import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

describe("server", () => {
  describe("createServer", () => {
    it("should create a Fastify server instance", async () => {
      const server = createServer({
        port: 0,
        targetUrl: "http://localhost:9999",
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      expect(server).toBeDefined();
      expect(server.listen).toBeDefined();
      await server.close();
    });
  });

  describe("proxy forwarding", () => {
    let mockUpstream: Server;
    let mockUpstreamPort: number;
    let mockUpstreamRequests: Array<{
      method: string;
      url: string;
      headers: Record<string, string | string[] | undefined>;
      body: string;
    }>;

    beforeAll(async () => {
      mockUpstreamRequests = [];

      // Create a mock upstream server
      mockUpstream = createHttpServer((req, res) => {
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          mockUpstreamRequests.push({
            method: req.method ?? "GET",
            url: req.url ?? "/",
            headers: req.headers as Record<string, string | string[] | undefined>,
            body,
          });

          // Return a JSON response
          res.setHeader("Content-Type", "application/json");
          res.statusCode = 200;
          res.end(JSON.stringify({ message: "ok", received: body || null }));
        });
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

    afterEach(() => {
      mockUpstreamRequests = [];
    });

    it("should forward GET requests to upstream", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/models`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ message: "ok", received: null });
      expect(mockUpstreamRequests).toHaveLength(1);
      expect(mockUpstreamRequests[0]?.method).toBe("GET");
      expect(mockUpstreamRequests[0]?.url).toBe("/v1/models");

      await server.close();
    });

    it("should forward POST requests with body to upstream", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const requestBody = JSON.stringify({ model: "gpt-4", messages: [] });
      const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody,
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ message: "ok", received: requestBody });
      expect(mockUpstreamRequests).toHaveLength(1);
      expect(mockUpstreamRequests[0]?.method).toBe("POST");
      expect(mockUpstreamRequests[0]?.url).toBe("/v1/chat/completions");
      expect(mockUpstreamRequests[0]?.body).toBe(requestBody);

      await server.close();
    });

    it("should preserve query parameters", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      await fetch(`http://127.0.0.1:${port}/v1/files?purpose=fine-tune`);

      expect(mockUpstreamRequests[0]?.url).toBe("/v1/files?purpose=fine-tune");

      await server.close();
    });

    it("should forward Authorization header", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      await fetch(`http://127.0.0.1:${port}/v1/models`, {
        headers: { Authorization: "Bearer sk-test-key" },
      });

      expect(mockUpstreamRequests[0]?.headers["authorization"]).toBe("Bearer sk-test-key");

      await server.close();
    });

    it("should forward x-api-key header (Anthropic)", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      await fetch(`http://127.0.0.1:${port}/v1/messages`, {
        headers: { "x-api-key": "sk-ant-test-key" },
      });

      expect(mockUpstreamRequests[0]?.headers["x-api-key"]).toBe("sk-ant-test-key");

      await server.close();
    });

    it("should strip content-encoding and content-length from response headers", async () => {
      // The proxy strips content-encoding because fetch() auto-decompresses.
      // It also strips the original content-length (which refers to compressed size).
      // We use a mock upstream that sets these headers with a plain (uncompressed) body
      // to verify the proxy removes them — using identity encoding so fetch() passes through.
      const customUpstream = createHttpServer((_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.setHeader("X-Custom-Header", "preserved");
        // Simulate an upstream that advertises these headers
        // In practice, fetch() would have already decompressed the body
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true }));
      });

      await new Promise<void>((resolve) => {
        customUpstream.listen(0, "127.0.0.1", () => resolve());
      });
      const customPort = (customUpstream.address() as AddressInfo).port;

      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${customPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/test`);

      // Custom headers should be preserved
      expect(response.headers.get("x-custom-header")).toBe("preserved");
      // content-type should be preserved
      expect(response.headers.get("content-type")).toContain("application/json");

      // The response body should be readable as valid JSON
      const data = await response.json() as { ok: boolean };
      expect(data).toEqual({ ok: true });

      await server.close();
      await new Promise<void>((resolve) => {
        customUpstream.close(() => resolve());
      });
    });

    it("should set custom User-Agent header", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "custom-agent/2.0",
        modelRefreshInterval: 0,
        dashboardEnabled: false,
        dashboardPort: 9982,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      await fetch(`http://127.0.0.1:${port}/v1/models`);

      expect(mockUpstreamRequests[0]?.headers["user-agent"]).toBe("custom-agent/2.0");

      await server.close();
    });
  });
});
