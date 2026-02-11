import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";
import { createServer } from "../server.js";
import { createDashboardServer, broadcastToClients } from "../dashboard/server.js";
import type { FastifyInstance } from "fastify";
import type { Config } from "../config/index.js";

describe("Dashboard Integration", () => {
  let proxyServer: FastifyInstance;
  let dashboardServer: FastifyInstance;
  let upstreamServer: FastifyInstance;
  let upstreamPort: number;

  beforeEach(async () => {
    // Create a mock upstream server
    upstreamServer = Fastify({ logger: false });

    upstreamServer.post("/v1/chat/completions", async (req, reply) => {
      reply.header("content-type", "application/json");
      return {
        id: "chatcmpl-123",
        model: "gpt-4",
        usage: {
          prompt_tokens: 50,
          completion_tokens: 25,
        },
        choices: [{ message: { content: "Hello!" } }],
      };
    });

    upstreamServer.post("/v1/messages", async (req, reply) => {
      reply.header("content-type", "application/json");
      return {
        id: "msg-123",
        model: "claude-3-opus-20240229",
        usage: {
          input_tokens: 100,
          output_tokens: 50,
        },
        content: [{ type: "text", text: "Hello!" }],
      };
    });

    await upstreamServer.listen({ port: 0, host: "127.0.0.1" });
    const addr = upstreamServer.server.address();
    upstreamPort = typeof addr === "object" && addr ? addr.port : 0;

    // Create proxy server pointing to mock upstream
    const config: Config = {
      port: 0,
      targetUrl: `http://127.0.0.1:${upstreamPort}`,
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 0,
      dashboardEnabled: true,
      dashboardPort: 9991,
    };

    proxyServer = createServer(config);
    await proxyServer.listen({ port: 0, host: "127.0.0.1" });

    // Create dashboard server
    const { execSync } = await import("node:child_process");
    execSync("npm run build:dashboard", { cwd: process.cwd(), stdio: "ignore" });

    dashboardServer = await createDashboardServer({
      port: 9991,
      staticPath: "dist/dashboard",
    });

    // Wire event emitter to dashboard
    proxyServer.eventEmitter.on("request_complete", (event) => {
      broadcastToClients(dashboardServer, {
        type: "request_complete",
        payload: event,
      });
    });
  });

  afterEach(async () => {
    await proxyServer?.close();
    await dashboardServer?.close();
    await upstreamServer?.close();
  });

  it("should emit events when proxy handles a request", async () => {
    const events: any[] = [];
    proxyServer.eventEmitter.on("request_complete", (event) => {
      events.push(event);
    });

    const proxyAddr = proxyServer.server.address();
    const proxyPort = typeof proxyAddr === "object" && proxyAddr ? proxyAddr.port : 0;

    // Make a request through the proxy
    const response = await fetch(
      `http://127.0.0.1:${proxyPort}/v1/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer sk-test1234567890",
        },
        body: JSON.stringify({
          model: "gpt-4",
          messages: [{ role: "user", content: "Hello" }],
        }),
      }
    );

    expect(response.status).toBe(200);

    // Event should have been emitted
    expect(events.length).toBe(1);
    expect(events[0].method).toBe("POST");
    expect(events[0].path).toBe("/v1/chat/completions");
    expect(events[0].status).toBe(200);
    expect(events[0].model).toBe("gpt-4");
    expect(events[0].inputTokens).toBe(50);
    expect(events[0].outputTokens).toBe(25);
    expect(events[0].apiKey).toBe("sk-...7890");
    expect(events[0].latency).toBeGreaterThan(0);
  });

  it("should capture Anthropic-format token counts", async () => {
    const events: any[] = [];
    proxyServer.eventEmitter.on("request_complete", (event) => {
      events.push(event);
    });

    const proxyAddr = proxyServer.server.address();
    const proxyPort = typeof proxyAddr === "object" && proxyAddr ? proxyAddr.port : 0;

    const response = await fetch(
      `http://127.0.0.1:${proxyPort}/v1/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": "sk-ant-test1234567890",
        },
        body: JSON.stringify({
          model: "claude-3-opus-20240229",
          messages: [{ role: "user", content: "Hello" }],
        }),
      }
    );

    expect(response.status).toBe(200);
    expect(events.length).toBe(1);
    expect(events[0].model).toBe("claude-3-opus-20240229");
    expect(events[0].inputTokens).toBe(100);
    expect(events[0].outputTokens).toBe(50);
  });

  it("should handle multiple concurrent requests", async () => {
    const events: any[] = [];
    proxyServer.eventEmitter.on("request_complete", (event) => {
      events.push(event);
    });

    const proxyAddr = proxyServer.server.address();
    const proxyPort = typeof proxyAddr === "object" && proxyAddr ? proxyAddr.port : 0;

    // Fire 5 concurrent requests
    const requests = Array.from({ length: 5 }, () =>
      fetch(`http://127.0.0.1:${proxyPort}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer sk-test1234567890",
        },
        body: JSON.stringify({
          model: "gpt-4",
          messages: [{ role: "user", content: "Hello" }],
        }),
      })
    );

    const responses = await Promise.all(requests);

    for (const r of responses) {
      expect(r.status).toBe(200);
    }

    expect(events.length).toBe(5);
  });

  it("should serve dashboard UI", async () => {
    const response = await dashboardServer.inject({
      method: "GET",
      url: "/",
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain("ikunproxy");
  });
});
