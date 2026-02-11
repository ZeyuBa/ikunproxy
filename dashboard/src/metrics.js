/**
 * Metrics aggregation module
 * Tracks total requests, success rate, average latency, and error rate
 */

export function createMetricsStore() {
  let totalRequests = 0;
  let successfulRequests = 0;
  let totalLatency = 0;

  return {
    /** Record a completed request */
    record(status, latency) {
      totalRequests++;
      if (status >= 200 && status < 300) {
        successfulRequests++;
      }
      totalLatency += latency;
    },

    /** Get current aggregate metrics */
    getMetrics() {
      const successRate = totalRequests > 0
        ? ((successfulRequests / totalRequests) * 100)
        : 0;

      const avgLatency = totalRequests > 0
        ? Math.round(totalLatency / totalRequests)
        : 0;

      const errorRate = totalRequests > 0
        ? (((totalRequests - successfulRequests) / totalRequests) * 100)
        : 0;

      return {
        totalRequests,
        successRate,
        avgLatency,
        errorRate,
      };
    },

    /** Reset all metrics */
    reset() {
      totalRequests = 0;
      successfulRequests = 0;
      totalLatency = 0;
    },
  };
}

/**
 * Renders metrics into the DOM
 */
export function renderMetricsSummary(metrics, elements) {
  elements.totalRequests.textContent = metrics.totalRequests.toLocaleString();
  elements.successRate.textContent = `${metrics.successRate.toFixed(1)}%`;
  elements.avgLatency.textContent = `${metrics.avgLatency}ms`;
  elements.errorRate.textContent = `${metrics.errorRate.toFixed(1)}%`;
}
