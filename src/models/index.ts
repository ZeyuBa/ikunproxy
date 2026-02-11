/**
 * Model registry module
 *
 * Dynamically fetches and caches available models from the upstream API.
 * Models are auto-discovered on startup and periodically refreshed,
 * ensuring the proxy always knows which models are available.
 */

/** Information about a single model from the upstream API */
export interface ModelInfo {
  id: string;
  object: string;
  created?: number;
  owned_by?: string;
  [key: string]: unknown;
}

/** OpenAI-compatible model list response */
export interface ModelListResponse {
  object: "list";
  data: ModelInfo[];
}

/** Configuration for the model registry */
export interface ModelRegistryConfig {
  targetUrl: string;
  apiKey?: string;
  refreshIntervalMs: number;
  userAgent: string;
}

/**
 * ModelRegistry handles fetching, caching, and serving the list of
 * available models from the upstream API.
 *
 * Usage:
 *   const registry = new ModelRegistry(config);
 *   await registry.initialize();
 *   const models = registry.getModels();
 *   registry.stop(); // cleanup
 */
export class ModelRegistry {
  private models: ModelInfo[] = [];
  private refreshTimer?: ReturnType<typeof setInterval>;
  private initialized = false;
  private lastFetchError?: string;

  constructor(private config: ModelRegistryConfig) {}

  /**
   * Initialize the registry by fetching models from upstream.
   * If no API key is configured, initialization succeeds but
   * the model list will be empty (proxy operates in pass-through mode).
   */
  async initialize(): Promise<void> {
    if (this.config.apiKey) {
      await this.fetchModels();

      // Start auto-refresh if interval is configured
      if (this.config.refreshIntervalMs > 0) {
        this.startAutoRefresh();
      }
    }
    this.initialized = true;
  }

  /**
   * Fetches the model list from the upstream API.
   * Updates the cached model list on success.
   * On failure, retains the previous model list and records the error.
   */
  private async fetchModels(): Promise<void> {
    const url = `${this.config.targetUrl}/v1/models`;

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "user-agent": this.config.userAgent,
        },
        signal: AbortSignal.timeout(30_000),
      });

      if (!response.ok) {
        this.lastFetchError = `HTTP ${response.status}: ${response.statusText}`;
        return;
      }

      const data = (await response.json()) as ModelListResponse;

      if (data && Array.isArray(data.data)) {
        this.models = data.data;
        this.lastFetchError = undefined;
      } else {
        this.lastFetchError = "Invalid response format: missing data array";
      }
    } catch (error) {
      this.lastFetchError =
        error instanceof Error ? error.message : String(error);
    }
  }

  /** Returns the cached list of models */
  getModels(): ModelInfo[] {
    return [...this.models];
  }

  /** Returns just the model IDs */
  getModelIds(): string[] {
    return this.models.map((m) => m.id);
  }

  /** Returns an OpenAI-compatible model list response */
  getModelListResponse(): ModelListResponse {
    return {
      object: "list",
      data: this.getModels(),
    };
  }

  /** Checks if a model ID is in the available models list */
  isValidModel(modelId: string): boolean {
    return this.models.some((m) => m.id === modelId);
  }

  /** Whether the registry has been initialized */
  isInitialized(): boolean {
    return this.initialized;
  }

  /** Whether any models have been loaded */
  hasModels(): boolean {
    return this.models.length > 0;
  }

  /** Returns the last fetch error message, if any */
  getLastError(): string | undefined {
    return this.lastFetchError;
  }

  /** Stops the auto-refresh timer */
  stop(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = undefined;
    }
  }

  /** Starts periodic model list refresh */
  private startAutoRefresh(): void {
    this.refreshTimer = setInterval(() => {
      this.fetchModels().catch(() => {
        // Silently ignore refresh errors - the cached list remains valid
      });
    }, this.config.refreshIntervalMs);
  }
}
