/**
 * Model usage statistics component
 * Aggregates per-model request counts, token usage, and latency
 */

export function createModelStats() {
  const stats = new Map();

  return {
    /** Record a request for a model */
    record(model, inputTokens, outputTokens, latency) {
      if (!model) return;

      const existing = stats.get(model) || {
        count: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalLatency: 0,
      };

      existing.count++;
      existing.inputTokens += inputTokens || 0;
      existing.outputTokens += outputTokens || 0;
      existing.totalLatency += latency;
      stats.set(model, existing);
    },

    /** Get all model stats sorted by request count (descending) */
    getAll() {
      return Array.from(stats.entries())
        .sort((a, b) => b[1].count - a[1].count);
    },

    /** Get the number of tracked models */
    get size() {
      return stats.size;
    },

    /** Clear all stats */
    clear() {
      stats.clear();
    },
  };
}

/**
 * Renders model usage table into the DOM
 */
export function renderModelUsageTable(modelStats, container) {
  const entries = modelStats.getAll();

  if (entries.length === 0) {
    container.innerHTML = '<div class="stats-empty">no data</div>';
    return;
  }

  container.innerHTML = entries.map(([model, stats]) => {
    const avgLatency = Math.round(stats.totalLatency / stats.count);
    const totalTokens = stats.inputTokens + stats.outputTokens;

    return `
      <div class="stats-row">
        <div>
          <div class="stats-name">${escapeHtml(model)}</div>
          <div class="stats-meta">${stats.inputTokens.toLocaleString()} in / ${stats.outputTokens.toLocaleString()} out</div>
        </div>
        <div class="stats-details">
          <div class="stats-value">${stats.count} req</div>
          <div class="stats-meta">${totalTokens.toLocaleString()} tokens · ${avgLatency}ms avg</div>
        </div>
      </div>
    `;
  }).join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
