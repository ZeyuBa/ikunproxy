/**
 * CLI module for ikunproxy
 *
 * Handles command-line argument parsing and program execution.
 */

import { Command } from "commander";
import chalk from "chalk";
import dotenv from "dotenv";
import { loadConfig, DEFAULTS, type Config } from "../config/index.js";
import { createServer } from "../server.js";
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
}

/**
 * Formats the startup banner with configuration info
 */
export function formatBanner(config: Config): string {
  const lines = [
    "",
    chalk.cyan.bold("  ikunproxy") + chalk.gray(` v${VERSION}`),
    "",
    chalk.white("  Listening:   ") + chalk.green(`http://localhost:${config.port}`),
    chalk.white("  Proxying to: ") + chalk.yellow(config.targetUrl),
    chalk.white("  User-Agent:  ") + chalk.gray(config.userAgent),
    "",
    chalk.gray("  Press Ctrl+C to stop"),
    "",
  ];
  return lines.join("\n");
}

/**
 * Sets up graceful shutdown handlers for the server
 */
export function setupGracefulShutdown(server: FastifyInstance): void {
  const shutdown = async (signal: string) => {
    console.log(chalk.yellow(`\n  Received ${signal}, shutting down gracefully...`));
    try {
      await server.close();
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
  const config = loadConfig({
    port: options.port ? parseInt(options.port, 10) : undefined,
    targetUrl: options.target,
    userAgent: options.userAgent,
  });

  const server = createServer(config);

  // Set up graceful shutdown
  setupGracefulShutdown(server);

  try {
    await server.listen({ port: config.port, host: "0.0.0.0" });
    console.log(formatBanner(config));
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
    .option("-p, --port <port>", `Port to listen on (default: ${DEFAULTS.PORT})`)
    .option(
      "-t, --target <url>",
      `Target upstream URL (default: ${DEFAULTS.TARGET_URL})`
    )
    .option(
      "-u, --user-agent <string>",
      `User-Agent header for upstream requests (default: ${DEFAULTS.USER_AGENT})`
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
