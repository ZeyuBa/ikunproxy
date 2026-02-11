/**
 * CLI module for ikunproxy
 *
 * Handles command-line argument parsing and program execution.
 */

import { Command } from "commander";
import chalk from "chalk";
import dotenv from "dotenv";
import { loadConfig, DEFAULTS, type Config } from "../config/index.js";
import { createServer, initializeModels } from "../server.js";
import { createDashboardServer, broadcastToClients } from "../dashboard/server.js";
import type { ModelRegistry } from "../models/index.js";
import type { FastifyInstance } from "fastify";

// Load .env file at startup
dotenv.config();

const VERSION = "0.1.0";

/**
 * Options passed to the start command
 */
export interface StartOptions {
  port?: string;
  target?: string;
  userAgent?: string;
  apiKey?: string;
  modelRefreshInterval?: string;
  dashboard?: boolean;
  dashboardPort?: string;
}

/**
 * Formats the startup banner with configuration info
 */
export function formatBanner(
  config: Config,
  modelRegistry?: ModelRegistry
): string {
  const lines = [
    "",
    chalk.cyan.bold("  ikunproxy") + chalk.gray(` v${VERSION}`),
    "",
    chalk.white("  Listening:   ") +
      chalk.green(`http://localhost:${config.port}`),
    chalk.white("  Proxying to: ") + chalk.yellow(config.targetUrl),
    chalk.white("  User-Agent:  ") + chalk.gray(config.userAgent),
  ];

  // Show dashboard info if enabled
  if (config.dashboardEnabled) {
    lines.push(
      chalk.white("  Dashboard:   ") +
        chalk.magenta(`http://localhost:${config.dashboardPort}`)
    );
  }

  // Show model information
  if (modelRegistry && modelRegistry.hasModels()) {
    const modelIds = modelRegistry.getModelIds();
    lines.push("");
    lines.push(
      chalk.white("  Models:      ") +
        chalk.magenta(`${modelIds.length} available`)
    );
    for (const id of modelIds) {
      lines.push(chalk.gray(`               - ${id}`));
    }
    lines.push(
      chalk.gray(
        `  Refresh:     every ${config.modelRefreshInterval}s`
      )
    );
  } else if (config.apiKey) {
    lines.push("");
    lines.push(
      chalk.white("  Models:      ") +
        chalk.yellow("fetch failed (proxy will pass-through /v1/models)")
    );
    if (modelRegistry?.getLastError()) {
      lines.push(
        chalk.gray(`               ${modelRegistry.getLastError()}`)
      );
    }
  } else {
    lines.push("");
    lines.push(
      chalk.white("  Models:      ") +
        chalk.gray("no API key configured (pass-through mode)")
    );
  }

  lines.push("");
  lines.push(chalk.gray("  Press Ctrl+C to stop"));
  lines.push("");

  return lines.join("\n");
}

/**
 * Sets up graceful shutdown handlers for the server
 */
export function setupGracefulShutdown(
  server: FastifyInstance,
  dashboardServer?: FastifyInstance
): void {
  const shutdown = async (signal: string) => {
    console.log(
      chalk.yellow(`\n  Received ${signal}, shutting down gracefully...`)
    );
    try {
      await server.close();
      if (dashboardServer) {
        await dashboardServer.close();
      }
      console.log(chalk.green("  Server closed successfully"));
      process.exit(0);
    } catch (err) {
      console.error(chalk.red("  Error during shutdown:"), err);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

/**
 * Starts the proxy server with the given options
 */
export async function startServer(options: StartOptions): Promise<void> {
  const port = options.port ? parseInt(options.port, 10) : undefined;
  if (port !== undefined && (isNaN(port) || port < 1 || port > 65535)) {
    console.error(chalk.red(`  Invalid port: ${options.port}. Must be 1-65535.`));
    process.exit(1);
  }

  const modelRefreshInterval = options.modelRefreshInterval
    ? parseInt(options.modelRefreshInterval, 10)
    : undefined;
  if (modelRefreshInterval !== undefined && (isNaN(modelRefreshInterval) || modelRefreshInterval < 0)) {
    console.error(chalk.red("  Invalid model-refresh-interval. Must be >= 0."));
    process.exit(1);
  }

  const dashboardPort = options.dashboardPort
    ? parseInt(options.dashboardPort, 10)
    : undefined;
  if (dashboardPort !== undefined && (isNaN(dashboardPort) || dashboardPort < 1 || dashboardPort > 65535)) {
    console.error(chalk.red(`  Invalid dashboard-port: ${options.dashboardPort}. Must be 1-65535.`));
    process.exit(1);
  }

  const config = loadConfig({
    port,
    targetUrl: options.target,
    userAgent: options.userAgent,
    apiKey: options.apiKey,
    modelRefreshInterval,
    dashboardEnabled: options.dashboard ?? undefined,
    dashboardPort,
  });

  const server = createServer(config);

  // Initialize model registry (fetches models from upstream if API key is set)
  const modelRegistry = await initializeModels(server);

  // Start dashboard server if enabled
  let dashboardServer: FastifyInstance | undefined;
  if (config.dashboardEnabled) {
    try {
      dashboardServer = await createDashboardServer({
        port: config.dashboardPort,
        staticPath: "dist/dashboard",
      });

      // Wire event emitter to dashboard broadcasts
      server.eventEmitter.on("request_complete", (event) => {
        broadcastToClients(dashboardServer!, {
          type: "request_complete",
          payload: event,
        });
      });
    } catch (err) {
      console.error(chalk.red("Failed to start dashboard server:"), err);
      process.exit(1);
    }
  }

  // Set up graceful shutdown
  setupGracefulShutdown(server, dashboardServer);

  try {
    await server.listen({ port: config.port, host: "127.0.0.1" });
    console.log(formatBanner(config, modelRegistry));
  } catch (err) {
    console.error(chalk.red("Failed to start server:"), err);
    process.exit(1);
  }
}

/**
 * Creates and configures the CLI program
 */
export function createProgram(): Command {
  const program = new Command();

  program
    .name("ikunproxy")
    .description(
      "A transparent API proxy for OpenAI and Anthropic SDKs with Cloudflare bypass"
    )
    .version(VERSION);

  // Add start command
  program
    .command("start")
    .description("Start the proxy server")
    .option(
      "-p, --port <port>",
      `Port to listen on (default: ${DEFAULTS.PORT})`
    )
    .option(
      "-t, --target <url>",
      `Target upstream URL (default: ${DEFAULTS.TARGET_URL})`
    )
    .option(
      "-u, --user-agent <string>",
      `User-Agent header for upstream requests (default: ${DEFAULTS.USER_AGENT})`
    )
    .option(
      "-k, --api-key <key>",
      "API key for model discovery from upstream (env: API_KEY)"
    )
    .option(
      "--model-refresh-interval <seconds>",
      `Interval to refresh model list in seconds, 0 to disable (default: ${DEFAULTS.MODEL_REFRESH_INTERVAL})`
    )
    .option(
      "-d, --dashboard",
      "Enable the web monitoring dashboard"
    )
    .option(
      "--dashboard-port <port>",
      `Port for the dashboard web UI (default: ${DEFAULTS.DASHBOARD_PORT})`
    )
    .action(async (options: StartOptions) => {
      await startServer(options);
    });

  return program;
}

/**
 * Runs the CLI program
 */
export function runCli(): void {
  const program = createProgram();
  program.parse();
}
