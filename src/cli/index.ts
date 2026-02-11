/**
 * CLI module for ikunproxy
 *
 * Handles command-line argument parsing and program execution.
 */

import { Command } from "commander";

const VERSION = "0.1.0";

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

  return program;
}

/**
 * Runs the CLI program
 */
export function runCli(): void {
  const program = createProgram();
  program.parse();
}
