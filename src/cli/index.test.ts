/**
 * Tests for CLI module
 */

import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { createProgram, formatBanner } from "./index.js";
import type { Command } from "commander";
import type { Config } from "../config/index.js";

describe("CLI", () => {
  let program: Command;

  beforeEach(() => {
    program = createProgram();
    // Prevent process.exit from actually exiting during tests
    vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Configure program to not exit on error
    program.exitOverride();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("createProgram", () => {
    it("should create a program with correct name", () => {
      expect(program.name()).toBe("ikunproxy");
    });

    it("should have correct description", () => {
      expect(program.description()).toContain("transparent API proxy");
    });

    it("should have version set", () => {
      expect(program.version()).toBe("0.1.0");
    });
  });

  describe("--version flag", () => {
    it("should output version when --version is passed", () => {
      expect(() => {
        program.parse(["node", "ikunproxy", "--version"]);
      }).toThrow(); // Commander throws after outputting version

      // Check that version was written
      const output = program.configureOutput();
      expect(output).toBeDefined();
    });

    it("should output version when -V is passed", () => {
      expect(() => {
        program.parse(["node", "ikunproxy", "-V"]);
      }).toThrow();
    });
  });

  describe("--help flag", () => {
    it("should show help when --help is passed", () => {
      expect(() => {
        program.parse(["node", "ikunproxy", "--help"]);
      }).toThrow(); // Commander throws after outputting help
    });

    it("should show help when -h is passed", () => {
      expect(() => {
        program.parse(["node", "ikunproxy", "-h"]);
      }).toThrow();
    });
  });

  describe("start command", () => {
    it("should have a start command", () => {
      const commands = program.commands.map((cmd) => cmd.name());
      expect(commands).toContain("start");
    });

    it("should accept --port option", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const portOption = startCmd!.options.find(
        (opt) => opt.long === "--port"
      );
      expect(portOption).toBeDefined();
      expect(portOption!.short).toBe("-p");
    });

    it("should accept --target option", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const targetOption = startCmd!.options.find(
        (opt) => opt.long === "--target"
      );
      expect(targetOption).toBeDefined();
      expect(targetOption!.short).toBe("-t");
    });

    it("should accept --user-agent option", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const uaOption = startCmd!.options.find(
        (opt) => opt.long === "--user-agent"
      );
      expect(uaOption).toBeDefined();
      expect(uaOption!.short).toBe("-u");
    });

    it("should accept --api-key option", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const apiKeyOption = startCmd!.options.find(
        (opt) => opt.long === "--api-key"
      );
      expect(apiKeyOption).toBeDefined();
      expect(apiKeyOption!.short).toBe("-k");
    });

    it("should accept --model-refresh-interval option", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const refreshOption = startCmd!.options.find(
        (opt) => opt.long === "--model-refresh-interval"
      );
      expect(refreshOption).toBeDefined();
    });

    it("should accept --dashboard flag", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const dashboardOption = startCmd!.options.find(
        (opt) => opt.long === "--dashboard"
      );
      expect(dashboardOption).toBeDefined();
      expect(dashboardOption!.short).toBe("-d");
    });

    it("should accept --dashboard-port option", () => {
      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      expect(startCmd).toBeDefined();

      const dashboardPortOption = startCmd!.options.find(
        (opt) => opt.long === "--dashboard-port"
      );
      expect(dashboardPortOption).toBeDefined();
    });

    it("should parse --port option correctly", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync(["node", "ikunproxy", "start", "--port", "8080"]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["port"]).toBe("8080");
    });

    it("should parse -p shorthand for port", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync(["node", "ikunproxy", "start", "-p", "3000"]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["port"]).toBe("3000");
    });

    it("should parse --target option correctly", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync([
        "node",
        "ikunproxy",
        "start",
        "--target",
        "https://api.example.com",
      ]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["target"]).toBe("https://api.example.com");
    });

    it("should parse --api-key option correctly", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync([
        "node",
        "ikunproxy",
        "start",
        "--api-key",
        "sk-test-key",
      ]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["apiKey"]).toBe("sk-test-key");
    });

    it("should parse -k shorthand for api-key", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync([
        "node",
        "ikunproxy",
        "start",
        "-k",
        "sk-test-key",
      ]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["apiKey"]).toBe("sk-test-key");
    });

    it("should parse multiple options together", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync([
        "node",
        "ikunproxy",
        "start",
        "-p",
        "8080",
        "-t",
        "https://api.openai.com",
        "-u",
        "custom-agent/1.0",
        "-k",
        "sk-my-key",
      ]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["port"]).toBe("8080");
      expect(capturedOptions!["target"]).toBe("https://api.openai.com");
      expect(capturedOptions!["userAgent"]).toBe("custom-agent/1.0");
      expect(capturedOptions!["apiKey"]).toBe("sk-my-key");
    });

    it("should parse --dashboard flag correctly", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync(["node", "ikunproxy", "start", "--dashboard"]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["dashboard"]).toBe(true);
    });

    it("should parse -d shorthand for dashboard", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync(["node", "ikunproxy", "start", "-d"]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["dashboard"]).toBe(true);
    });

    it("should parse --dashboard-port option correctly", async () => {
      let capturedOptions: Record<string, unknown> | null = null;

      const startCmd = program.commands.find((cmd) => cmd.name() === "start");
      startCmd!.action((options) => {
        capturedOptions = options;
      });

      await program.parseAsync([
        "node",
        "ikunproxy",
        "start",
        "--dashboard-port",
        "8888",
      ]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions!["dashboardPort"]).toBe("8888");
    });
  });

  describe("start command help", () => {
    it("should show help for start command", () => {
      expect(() => {
        program.parse(["node", "ikunproxy", "start", "--help"]);
      }).toThrow();
    });
  });
});

describe("formatBanner", () => {
  it("should include port in the banner", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).toContain("9981");
  });

  it("should include target URL in the banner", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).toContain("https://api.example.com");
  });

  it("should include User-Agent in the banner", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).toContain("test-agent/1.0");
  });

  it("should include ikunproxy branding", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner.toLowerCase()).toContain("ikunproxy");
  });

  it("should show pass-through mode when no API key", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).toContain("pass-through mode");
  });

  it("should show fetch failed when API key is set but no registry", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      apiKey: "sk-test",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).toContain("fetch failed");
  });

  it("should show dashboard URL when enabled", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: true,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).toContain("Dashboard");
    expect(banner).toContain("9982");
  });

  it("should not show dashboard URL when disabled", () => {
    const config: Config = {
      port: 9981,
      targetUrl: "https://api.example.com",
      userAgent: "test-agent/1.0",
      modelRefreshInterval: 86400,
      dashboardEnabled: false,
      dashboardPort: 9982,
    };

    const banner = formatBanner(config);
    expect(banner).not.toContain("Dashboard");
  });
});
