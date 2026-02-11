/**
 * Configuration module for ikunproxy
 *
 * Handles loading and validating configuration from environment variables,
 * .env files, and CLI arguments.
 */

/** Default configuration values */
export const DEFAULTS = {
  PORT: 9981,
  TARGET_URL: "https://api.ikuncode.cc",
  USER_AGENT: "claude-code/1.0.108 (darwin-arm64) node/23.3.0",
} as const;

/** Configuration interface */
export interface Config {
  port: number;
  targetUrl: string;
  userAgent: string;
}

/**
 * Loads configuration from environment variables with defaults
 */
export function loadConfig(overrides?: Partial<Config>): Config {
  const envPort = parseInt(process.env["PORT"] ?? "", 10);
  const port = overrides?.port ?? (Number.isNaN(envPort) || envPort === 0 ? DEFAULTS.PORT : envPort);
  const targetUrl = overrides?.targetUrl ?? process.env["TARGET_URL"] ?? DEFAULTS.TARGET_URL;
  const userAgent = overrides?.userAgent ?? process.env["USER_AGENT"] ?? DEFAULTS.USER_AGENT;

  return {
    port,
    targetUrl,
    userAgent,
  };
}
