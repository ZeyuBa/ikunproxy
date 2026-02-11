/**
 * Tests for header rewriting module
 */

import { describe, it, expect } from "vitest";
import { buildUpstreamHeaders, HOP_BY_HOP_HEADERS } from "./headers.js";

describe("headers", () => {
  describe("HOP_BY_HOP_HEADERS", () => {
    it("should include standard hop-by-hop headers", () => {
      expect(HOP_BY_HOP_HEADERS.has("connection")).toBe(true);
      expect(HOP_BY_HOP_HEADERS.has("keep-alive")).toBe(true);
      expect(HOP_BY_HOP_HEADERS.has("transfer-encoding")).toBe(true);
      expect(HOP_BY_HOP_HEADERS.has("host")).toBe(true);
    });
  });

  describe("buildUpstreamHeaders", () => {
    const DEFAULT_USER_AGENT = "claude-code/1.0.108 (darwin-arm64) node/23.3.0";

    it("should set User-Agent to the configured value", () => {
      const headers = buildUpstreamHeaders({}, DEFAULT_USER_AGENT);
      expect(headers["user-agent"]).toBe(DEFAULT_USER_AGENT);
    });

    it("should override incoming User-Agent with configured value", () => {
      const headers = buildUpstreamHeaders(
        { "user-agent": "openai-node/4.0.0" },
        DEFAULT_USER_AGENT
      );
      expect(headers["user-agent"]).toBe(DEFAULT_USER_AGENT);
    });

    it("should remove hop-by-hop headers", () => {
      const headers = buildUpstreamHeaders(
        {
          connection: "keep-alive",
          "keep-alive": "timeout=5",
          host: "localhost:9981",
          "transfer-encoding": "chunked",
          "content-type": "application/json",
        },
        DEFAULT_USER_AGENT
      );

      expect(headers["connection"]).toBeUndefined();
      expect(headers["keep-alive"]).toBeUndefined();
      expect(headers["host"]).toBeUndefined();
      expect(headers["transfer-encoding"]).toBeUndefined();
      // Non-hop-by-hop headers should be preserved
      expect(headers["content-type"]).toBe("application/json");
    });

    it("should preserve Authorization header", () => {
      const headers = buildUpstreamHeaders(
        { authorization: "Bearer sk-test-key" },
        DEFAULT_USER_AGENT
      );
      expect(headers["authorization"]).toBe("Bearer sk-test-key");
    });

    it("should preserve x-api-key header (Anthropic)", () => {
      const headers = buildUpstreamHeaders(
        { "x-api-key": "sk-ant-test-key" },
        DEFAULT_USER_AGENT
      );
      expect(headers["x-api-key"]).toBe("sk-ant-test-key");
    });

    it("should preserve anthropic-version header", () => {
      const headers = buildUpstreamHeaders(
        { "anthropic-version": "2023-06-01" },
        DEFAULT_USER_AGENT
      );
      expect(headers["anthropic-version"]).toBe("2023-06-01");
    });

    it("should preserve anthropic-beta header", () => {
      const headers = buildUpstreamHeaders(
        { "anthropic-beta": "messages-2023-12-15" },
        DEFAULT_USER_AGENT
      );
      expect(headers["anthropic-beta"]).toBe("messages-2023-12-15");
    });

    it("should preserve Content-Type header", () => {
      const headers = buildUpstreamHeaders(
        { "content-type": "application/json" },
        DEFAULT_USER_AGENT
      );
      expect(headers["content-type"]).toBe("application/json");
    });

    it("should handle array header values", () => {
      const headers = buildUpstreamHeaders(
        { "accept-encoding": ["gzip", "deflate"] },
        DEFAULT_USER_AGENT
      );
      expect(headers["accept-encoding"]).toBe("gzip, deflate");
    });

    it("should skip undefined header values", () => {
      const headers = buildUpstreamHeaders(
        { "x-custom": undefined },
        DEFAULT_USER_AGENT
      );
      expect(headers["x-custom"]).toBeUndefined();
    });

    it("should handle case-insensitive hop-by-hop header removal", () => {
      const headers = buildUpstreamHeaders(
        {
          Connection: "keep-alive",
          HOST: "localhost",
        },
        DEFAULT_USER_AGENT
      );

      // Headers object keys are preserved but hop-by-hop logic uses lowercase comparison
      expect(headers["Connection"]).toBeUndefined();
      expect(headers["HOST"]).toBeUndefined();
    });
  });
});
