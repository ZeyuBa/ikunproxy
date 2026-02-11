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
  MODEL_REFRESH_INTERVAL: 3600, // seconds (1 hour)
  DASHBOARD_ENABLED: false,
  DASHBOARD_PORT: 9982,
} as const;

/** Configuration interface */
export interface Config {
  port: number;
  targetUrl: string;
  userAgent: string;
  /** API key used for model discovery from the upstream API */
  apiKey?: string;
  /** How often to refresh the model list from upstream, in seconds. 0 to disable. */
  modelRefreshInterval: number;
  /** Whether to enable the dashboard web UI */
  dashboardEnabled: boolean;
  /** Port for the dashboard web UI */
  dashboardPort: number;
}

/**
 * Loads configuration from environment variables with defaults
 */
export function loadConfig(overrides?: Partial<Config>): Config {
  const envPort = parseInt(process.env["PORT"] ?? "", 10);
  const port =
    overrides?.port ??
    (Number.isNaN(envPort) || envPort === 0 ? DEFAULTS.PORT : envPort);
  const targetUrl =
    overrides?.targetUrl ?? process.env["TARGET_URL"] ?? DEFAULTS.TARGET_URL;
  const userAgent =
    overrides?.userAgent ?? process.env["USER_AGENT"] ?? DEFAULTS.USER_AGENT;
  const apiKey =
    overrides?.apiKey ?? process.env["API_KEY"] ?? undefined;

  const envRefresh = parseInt(process.env["MODEL_REFRESH_INTERVAL"] ?? "", 10);
  const modelRefreshInterval =
    overrides?.modelRefreshInterval ??
    (Number.isNaN(envRefresh) ? DEFAULTS.MODEL_REFRESH_INTERVAL : envRefresh);

  const dashboardEnabled =
    overrides?.dashboardEnabled ??
    (process.env["DASHBOARD_ENABLED"] === "true" ? true : DEFAULTS.DASHBOARD_ENABLED);

  const envDashboardPort = parseInt(process.env["DASHBOARD_PORT"] ?? "", 10);
  const dashboardPort =
    overrides?.dashboardPort ??
    (Number.isNaN(envDashboardPort) || envDashboardPort === 0
      ? DEFAULTS.DASHBOARD_PORT
      : envDashboardPort);

  return {
    port,
    targetUrl,
    userAgent,
    apiKey,
    modelRefreshInterval,
    dashboardEnabled,
    dashboardPort,
  };
}
