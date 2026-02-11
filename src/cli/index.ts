/**
 * CLI module for ikunproxy
 *
 * Handles command-line argument parsing and program execution.
 */

import { Command } from "commander";
import { loadConfig, DEFAULTS } from "../config/index.js";
import { createServer } from "../server.js";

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
 * Starts the proxy server with the given options
 */
export async function startServer(options: StartOptions): Promise<void> {
  const config = loadConfig({
    port: options.port ? parseInt(options.port, 10) : undefined,
    targetUrl: options.target,
    userAgent: options.userAgent,
  });

  const server = createServer(config);

  try {
    await server.listen({ port: config.port, host: "0.0.0.0" });
    console.log(`ikunproxy listening on http://localhost:${config.port}`);
    console.log(`Proxying to: ${config.targetUrl}`);
    console.log(`User-Agent: ${config.userAgent}`);
  } catch (err) {
    console.error("Failed to start server:", err);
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
