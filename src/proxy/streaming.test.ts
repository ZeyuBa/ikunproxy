/**
 * Tests for SSE streaming support
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "../server.js";
import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

describe("streaming", () => {
  let mockUpstream: Server;
  let mockUpstreamPort: number;

  beforeAll(async () => {
    // Create a mock upstream server that streams SSE
    mockUpstream = createHttpServer((req, res) => {
      if (req.url === "/v1/chat/completions" && req.method === "POST") {
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          const parsed = JSON.parse(body);

          if (parsed.stream === true) {
            // Send SSE streaming response
            res.setHeader("Content-Type", "text/event-stream");
            res.setHeader("Cache-Control", "no-cache");
            res.setHeader("Connection", "keep-alive");
            res.statusCode = 200;

            // Send chunks
            res.write('data: {"id":"1","choices":[{"delta":{"content":"Hello"}}]}\n\n');
            res.write('data: {"id":"2","choices":[{"delta":{"content":" World"}}]}\n\n');
            res.write("data: [DONE]\n\n");
            res.end();
          } else {
            // Non-streaming response
            res.setHeader("Content-Type", "application/json");
            res.statusCode = 200;
            res.end(JSON.stringify({ choices: [{ message: { content: "Hello World" } }] }));
          }
        });
      } else if (req.url === "/v1/messages" && req.method === "POST") {
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          const parsed = JSON.parse(body);

          if (parsed.stream === true) {
            // Anthropic-style SSE streaming
            res.setHeader("Content-Type", "text/event-stream");
            res.setHeader("Cache-Control", "no-cache");
            res.statusCode = 200;

            res.write('event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"text":"Hello"}}\n\n');
            res.write('event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"text":" World"}}\n\n');
            res.write('event: message_stop\ndata: {"type":"message_stop"}\n\n');
            res.end();
          } else {
            res.setHeader("Content-Type", "application/json");
            res.statusCode = 200;
            res.end(JSON.stringify({ content: [{ text: "Hello World" }] }));
          }
        });
      } else {
        res.statusCode = 404;
        res.end("Not found");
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

  describe("OpenAI streaming", () => {
    it("should stream SSE chunks in order", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-4", stream: true, messages: [] }),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/event-stream");

      const text = await response.text();
      expect(text).toContain('data: {"id":"1"');
      expect(text).toContain('data: {"id":"2"');
      expect(text).toContain("data: [DONE]");

      await server.close();
    });

    it("should preserve SSE format with data: prefix and double newlines", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-4", stream: true, messages: [] }),
      });

      const text = await response.text();
      
      // Each SSE message should end with \n\n
      const lines = text.split("\n\n").filter((line) => line.trim());
      expect(lines.length).toBe(3);
      expect(lines.every((line) => line.startsWith("data: "))).toBe(true);

      await server.close();
    });
  });

  describe("Anthropic streaming", () => {
    it("should stream Anthropic SSE chunks with event types", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": "test-key",
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({ model: "claude-3", stream: true, messages: [], max_tokens: 100 }),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/event-stream");

      const text = await response.text();
      expect(text).toContain("event: content_block_delta");
      expect(text).toContain('"delta":{"text":"Hello"}');
      expect(text).toContain("event: message_stop");

      await server.close();
    });
  });

  describe("non-streaming", () => {
    it("should handle non-streaming requests normally", async () => {
      const server = createServer({
        port: 0,
        targetUrl: `http://127.0.0.1:${mockUpstreamPort}`,
        userAgent: "test-agent/1.0",
        modelRefreshInterval: 0,
      });

      await server.listen({ port: 0 });
      const port = (server.server.address() as AddressInfo).port;

      const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-4", stream: false, messages: [] }),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/json");

      const data = await response.json() as { choices: Array<{ message: { content: string } }> };
      expect(data.choices[0].message.content).toBe("Hello World");

      await server.close();
    });
  });
});
