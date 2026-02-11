/**
 * Tests for model registry module
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { ModelRegistry, type ModelInfo } from "./index.js";
import http from "node:http";
import { AddressInfo } from "node:net";

describe("ModelRegistry", () => {
  let mockServer: http.Server;
  let mockServerUrl: string;
  let mockModels: ModelInfo[];
  let requestCount: number;

  beforeAll(async () => {
    mockModels = [
      { id: "claude-haiku-4-5-20251001", object: "model", owned_by: "anthropic" },
      { id: "claude-opus-4-5-20251101", object: "model", owned_by: "anthropic" },
      { id: "claude-opus-4-6", object: "model", owned_by: "anthropic" },
      { id: "claude-sonnet-4-5-20250929", object: "model", owned_by: "anthropic" },
    ];
    requestCount = 0;

    mockServer = http.createServer((req, res) => {
      requestCount++;

      // Check auth header
      const auth = req.headers.authorization;
      if (!auth || !auth.startsWith("Bearer ")) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Unauthorized" } }));
        return;
      }

      const apiKey = auth.replace("Bearer ", "");

      if (apiKey === "bad-key") {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Forbidden" } }));
        return;
      }

      if (req.url === "/v1/models" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ object: "list", data: mockModels }));
      } else {
        res.writeHead(404);
        res.end("Not Found");
      }
    });

    await new Promise<void>((resolve) => mockServer.listen(0, resolve));
    mockServerUrl = `http://localhost:${(mockServer.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  });

  afterEach(() => {
    requestCount = 0;
  });

  describe("initialize", () => {
    it("should fetch models from upstream on initialization", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      expect(registry.isInitialized()).toBe(true);
      expect(registry.hasModels()).toBe(true);
      expect(registry.getModelIds()).toEqual([
        "claude-haiku-4-5-20251001",
        "claude-opus-4-5-20251101",
        "claude-opus-4-6",
        "claude-sonnet-4-5-20250929",
      ]);

      registry.stop();
    });

    it("should initialize without API key (pass-through mode)", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      expect(registry.isInitialized()).toBe(true);
      expect(registry.hasModels()).toBe(false);
      expect(registry.getModels()).toEqual([]);
      expect(requestCount).toBe(0); // No fetch attempted

      registry.stop();
    });

    it("should handle auth errors gracefully", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "bad-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      expect(registry.isInitialized()).toBe(true);
      expect(registry.hasModels()).toBe(false);
      expect(registry.getLastError()).toContain("403");

      registry.stop();
    });

    it("should handle connection errors gracefully", async () => {
      const registry = new ModelRegistry({
        targetUrl: "http://localhost:1", // unreachable
        apiKey: "test-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      expect(registry.isInitialized()).toBe(true);
      expect(registry.hasModels()).toBe(false);
      expect(registry.getLastError()).toBeDefined();

      registry.stop();
    });
  });

  describe("getModels", () => {
    it("should return a copy of the models array", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      const models1 = registry.getModels();
      const models2 = registry.getModels();

      expect(models1).toEqual(models2);
      expect(models1).not.toBe(models2); // Different array references

      registry.stop();
    });
  });

  describe("getModelListResponse", () => {
    it("should return OpenAI-compatible model list", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      const response = registry.getModelListResponse();

      expect(response.object).toBe("list");
      expect(response.data).toHaveLength(4);
      expect(response.data[0]!.id).toBe("claude-haiku-4-5-20251001");
      expect(response.data[0]!.object).toBe("model");

      registry.stop();
    });
  });

  describe("isValidModel", () => {
    it("should validate known models", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();

      expect(registry.isValidModel("claude-opus-4-6")).toBe(true);
      expect(registry.isValidModel("claude-haiku-4-5-20251001")).toBe(true);
      expect(registry.isValidModel("gpt-4")).toBe(false);
      expect(registry.isValidModel("nonexistent-model")).toBe(false);

      registry.stop();
    });
  });

  describe("auto-refresh", () => {
    it("should start auto-refresh when interval is set", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 100, // 100ms for testing
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();
      expect(requestCount).toBe(1); // Initial fetch

      // Wait for at least one refresh cycle
      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(requestCount).toBeGreaterThan(1); // Refresh happened

      registry.stop();
    });

    it("should not auto-refresh when interval is 0", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 0,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();
      expect(requestCount).toBe(1);

      await new Promise((resolve) => setTimeout(resolve, 150));

      expect(requestCount).toBe(1); // No refresh

      registry.stop();
    });

    it("should stop auto-refresh on stop()", async () => {
      const registry = new ModelRegistry({
        targetUrl: mockServerUrl,
        apiKey: "test-key",
        refreshIntervalMs: 100,
        userAgent: "test-agent/1.0",
      });

      await registry.initialize();
      registry.stop();

      const countAfterStop = requestCount;
      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(requestCount).toBe(countAfterStop); // No new requests
    });
  });
});
