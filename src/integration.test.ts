/**
 * Integration tests simulating real SDK request patterns
 *
 * These tests verify the proxy works correctly with actual request patterns
 * from OpenAI and Anthropic SDKs.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "./server.js";
import { loadConfig } from "./config/index.js";
import type { FastifyInstance } from "fastify";
import http from "node:http";
import { AddressInfo } from "node:net";

describe("Integration: OpenAI SDK patterns", () => {
  let proxy: FastifyInstance;
  let upstream: http.Server;
  let proxyUrl: string;
  let upstreamUrl: string;

  beforeAll(async () => {
    // Create mock upstream server
    upstream = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        // Simulate OpenAI /v1/chat/completions endpoint
        if (req.url === "/v1/chat/completions" && req.method === "POST") {
          const requestBody = JSON.parse(body);

          // Check for streaming
          if (requestBody.stream) {
            res.writeHead(200, {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              Connection: "keep-alive",
            });

            // Send SSE chunks like OpenAI does
            const chunks = [
              { choices: [{ delta: { role: "assistant" }, index: 0 }] },
              { choices: [{ delta: { content: "Hello" }, index: 0 }] },
              { choices: [{ delta: { content: " world" }, index: 0 }] },
              { choices: [{ delta: {}, finish_reason: "stop", index: 0 }] },
            ];

            chunks.forEach((chunk) => {
              res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            });
            res.write("data: [DONE]\n\n");
            res.end();
          } else {
            // Non-streaming response
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                id: "chatcmpl-123",
                object: "chat.completion",
                created: Date.now(),
                model: requestBody.model,
                choices: [
                  {
                    index: 0,
                    message: { role: "assistant", content: "Hello! How can I help?" },
                    finish_reason: "stop",
                  },
                ],
                usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
              })
            );
          }
        } else if (req.url === "/v1/models" && req.method === "GET") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              object: "list",
              data: [{ id: "gpt-4", object: "model", owned_by: "openai" }],
            })
          );
        } else {
          res.writeHead(404);
          res.end("Not Found");
        }
      });
    });

    await new Promise<void>((resolve) => upstream.listen(0, resolve));
    upstreamUrl = `http://localhost:${(upstream.address() as AddressInfo).port}`;

    // Create proxy server
    const config = loadConfig({ targetUrl: upstreamUrl });
    proxy = createServer(config);
    await proxy.listen({ port: 0 });
    proxyUrl = `http://localhost:${(proxy.server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await proxy.close();
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  });

  it("should forward OpenAI chat completion request correctly", async () => {
    const response = await fetch(`${proxyUrl}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer sk-test-key",
      },
      body: JSON.stringify({
        model: "gpt-4",
        messages: [{ role: "user", content: "Hello" }],
      }),
    });

    expect(response.status).toBe(200);
    const data = await response.json() as { choices: Array<{ message: { content: string } }>; model: string };
    expect(data.choices[0].message.content).toBe("Hello! How can I help?");
    expect(data.model).toBe("gpt-4");
  });

  it("should forward OpenAI streaming chat completion correctly", async () => {
    const response = await fetch(`${proxyUrl}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer sk-test-key",
      },
      body: JSON.stringify({
        model: "gpt-4",
        messages: [{ role: "user", content: "Hello" }],
        stream: true,
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");

    const text = await response.text();
    expect(text).toContain("data:");
    expect(text).toContain("Hello");
    expect(text).toContain("world");
    expect(text).toContain("[DONE]");
  });

  it("should forward OpenAI models list request", async () => {
    const response = await fetch(`${proxyUrl}/v1/models`, {
      headers: {
        Authorization: "Bearer sk-test-key",
      },
    });

    expect(response.status).toBe(200);
    const data = await response.json() as { data: Array<{ id: string }> };
    expect(data.data[0].id).toBe("gpt-4");
  });

  it("should preserve Authorization header for API key", async () => {
    let receivedAuth: string | undefined;
    upstream.once("request", (req) => {
      receivedAuth = req.headers.authorization;
    });

    await fetch(`${proxyUrl}/v1/models`, {
      headers: {
        Authorization: "Bearer sk-my-secret-key",
      },
    });

    expect(receivedAuth).toBe("Bearer sk-my-secret-key");
  });
});

describe("Integration: Anthropic SDK patterns", () => {
  let proxy: FastifyInstance;
  let upstream: http.Server;
  let proxyUrl: string;
  let upstreamUrl: string;

  beforeAll(async () => {
    // Create mock upstream server for Anthropic
    upstream = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        // Simulate Anthropic /v1/messages endpoint
        if (req.url === "/v1/messages" && req.method === "POST") {
          const requestBody = JSON.parse(body);

          // Check for streaming
          if (requestBody.stream) {
            res.writeHead(200, {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              Connection: "keep-alive",
            });

            // Send SSE chunks like Anthropic does
            res.write(`event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { id: "msg_123", type: "message", role: "assistant", content: [] } })}\n\n`);
            res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } })}\n\n`);
            res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello" } })}\n\n`);
            res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: " from Claude!" } })}\n\n`);
            res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: "content_block_stop", index: 0 })}\n\n`);
            res.write(`event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`);
            res.end();
          } else {
            // Non-streaming response
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                id: "msg_123",
                type: "message",
                role: "assistant",
                content: [{ type: "text", text: "Hello from Claude!" }],
                model: requestBody.model,
                stop_reason: "end_turn",
                usage: { input_tokens: 10, output_tokens: 5 },
              })
            );
          }
        } else {
          res.writeHead(404);
          res.end("Not Found");
        }
      });
    });

    await new Promise<void>((resolve) => upstream.listen(0, resolve));
    upstreamUrl = `http://localhost:${(upstream.address() as AddressInfo).port}`;

    // Create proxy server
    const config = loadConfig({ targetUrl: upstreamUrl });
    proxy = createServer(config);
    await proxy.listen({ port: 0 });
    proxyUrl = `http://localhost:${(proxy.server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await proxy.close();
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  });

  it("should forward Anthropic messages request correctly", async () => {
    const response = await fetch(`${proxyUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sk-ant-test-key",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-opus-20240229",
        max_tokens: 1024,
        messages: [{ role: "user", content: "Hello" }],
      }),
    });

    expect(response.status).toBe(200);
    const data = await response.json() as { content: Array<{ text: string }>; model: string };
    expect(data.content[0].text).toBe("Hello from Claude!");
    expect(data.model).toBe("claude-3-opus-20240229");
  });

  it("should forward Anthropic streaming messages correctly", async () => {
    const response = await fetch(`${proxyUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sk-ant-test-key",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-opus-20240229",
        max_tokens: 1024,
        messages: [{ role: "user", content: "Hello" }],
        stream: true,
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");

    const text = await response.text();
    expect(text).toContain("event: message_start");
    expect(text).toContain("event: content_block_delta");
    expect(text).toContain("Hello");
    expect(text).toContain("from Claude!");
    expect(text).toContain("event: message_stop");
  });

  it("should preserve x-api-key header for Anthropic API key", async () => {
    let receivedApiKey: string | undefined;
    upstream.once("request", (req) => {
      receivedApiKey = req.headers["x-api-key"] as string;
    });

    await fetch(`${proxyUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sk-ant-my-secret-key",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-opus-20240229",
        max_tokens: 1024,
        messages: [{ role: "user", content: "Hello" }],
      }),
    });

    expect(receivedApiKey).toBe("sk-ant-my-secret-key");
  });

  it("should preserve anthropic-version header", async () => {
    let receivedVersion: string | undefined;
    upstream.once("request", (req) => {
      receivedVersion = req.headers["anthropic-version"] as string;
    });

    await fetch(`${proxyUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sk-ant-test-key",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-opus-20240229",
        max_tokens: 1024,
        messages: [{ role: "user", content: "Hello" }],
      }),
    });

    expect(receivedVersion).toBe("2023-06-01");
  });
});

describe("Integration: Error handling", () => {
  let proxy: FastifyInstance;
  let upstream: http.Server;
  let proxyUrl: string;
  let upstreamUrl: string;

  beforeAll(async () => {
    upstream = http.createServer((req, res) => {
      if (req.url === "/v1/error/401") {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Invalid API key", type: "invalid_request_error" } }));
      } else if (req.url === "/v1/error/429") {
        res.writeHead(429, { "Content-Type": "application/json", "retry-after": "60" });
        res.end(JSON.stringify({ error: { message: "Rate limit exceeded", type: "rate_limit_error" } }));
      } else if (req.url === "/v1/error/500") {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Internal server error", type: "server_error" } }));
      } else {
        res.writeHead(404);
        res.end("Not Found");
      }
    });

    await new Promise<void>((resolve) => upstream.listen(0, resolve));
    upstreamUrl = `http://localhost:${(upstream.address() as AddressInfo).port}`;

    const config = loadConfig({ targetUrl: upstreamUrl });
    proxy = createServer(config);
    await proxy.listen({ port: 0 });
    proxyUrl = `http://localhost:${(proxy.server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await proxy.close();
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  });

  it("should pass through 401 Unauthorized errors", async () => {
    const response = await fetch(`${proxyUrl}/v1/error/401`);
    expect(response.status).toBe(401);
    const data = await response.json() as { error: { message: string } };
    expect(data.error.message).toBe("Invalid API key");
  });

  it("should pass through 429 Rate Limit errors with headers", async () => {
    const response = await fetch(`${proxyUrl}/v1/error/429`);
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    const data = await response.json() as { error: { message: string } };
    expect(data.error.message).toBe("Rate limit exceeded");
  });

  it("should pass through 500 Server errors", async () => {
    const response = await fetch(`${proxyUrl}/v1/error/500`);
    expect(response.status).toBe(500);
    const data = await response.json() as { error: { message: string } };
    expect(data.error.message).toBe("Internal server error");
  });
});
