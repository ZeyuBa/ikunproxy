/**
 * Tests for configuration module
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { loadConfig, DEFAULTS, type Config } from "./index.js";

describe("config", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
    // Clear relevant env vars
    delete process.env["PORT"];
    delete process.env["TARGET_URL"];
    delete process.env["USER_AGENT"];
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("DEFAULTS", () => {
    it("should have correct default PORT", () => {
      expect(DEFAULTS.PORT).toBe(9981);
    });

    it("should have correct default TARGET_URL", () => {
      expect(DEFAULTS.TARGET_URL).toBe("https://api.ikuncode.cc");
    });

    it("should have correct default USER_AGENT", () => {
      expect(DEFAULTS.USER_AGENT).toBe(
        "claude-code/1.0.108 (darwin-arm64) node/23.3.0"
      );
    });
  });

  describe("loadConfig", () => {
    it("should return defaults when no environment variables are set", () => {
      const config = loadConfig();

      expect(config.port).toBe(DEFAULTS.PORT);
      expect(config.targetUrl).toBe(DEFAULTS.TARGET_URL);
      expect(config.userAgent).toBe(DEFAULTS.USER_AGENT);
    });

    it("should load PORT from environment variable", () => {
      process.env["PORT"] = "8080";

      const config = loadConfig();

      expect(config.port).toBe(8080);
    });

    it("should load TARGET_URL from environment variable", () => {
      process.env["TARGET_URL"] = "https://custom.api.com";

      const config = loadConfig();

      expect(config.targetUrl).toBe("https://custom.api.com");
    });

    it("should load USER_AGENT from environment variable", () => {
      process.env["USER_AGENT"] = "custom-agent/1.0";

      const config = loadConfig();

      expect(config.userAgent).toBe("custom-agent/1.0");
    });

    it("should allow overrides to take precedence over environment variables", () => {
      process.env["PORT"] = "8080";
      process.env["TARGET_URL"] = "https://env.api.com";

      const config = loadConfig({
        port: 3000,
        targetUrl: "https://override.api.com",
      });

      expect(config.port).toBe(3000);
      expect(config.targetUrl).toBe("https://override.api.com");
    });

    it("should handle invalid PORT gracefully by using default", () => {
      process.env["PORT"] = "not-a-number";

      const config = loadConfig();

      expect(config.port).toBe(DEFAULTS.PORT);
    });

    it("should handle empty PORT by using default", () => {
      process.env["PORT"] = "";

      const config = loadConfig();

      expect(config.port).toBe(DEFAULTS.PORT);
    });

    it("should return a complete Config object", () => {
      const config = loadConfig();

      expect(config).toHaveProperty("port");
      expect(config).toHaveProperty("targetUrl");
      expect(config).toHaveProperty("userAgent");
      expect(typeof config.port).toBe("number");
      expect(typeof config.targetUrl).toBe("string");
      expect(typeof config.userAgent).toBe("string");
    });
  });
});
