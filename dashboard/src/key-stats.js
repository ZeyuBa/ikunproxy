/**
 * Per-key usage statistics component
 * Aggregates per-API-key request counts, token usage, and last used time
 */

export function createKeyStats() {
  const stats = new Map();

  return {
    /** Record a request for an API key */
    record(apiKey, inputTokens, outputTokens, timestamp) {
      if (!apiKey) return;

      const existing = stats.get(apiKey) || {
        count: 0,
        totalTokens: 0,
        lastUsed: null,
      };

      existing.count++;
      existing.totalTokens += (inputTokens || 0) + (outputTokens || 0);
      existing.lastUsed = timestamp;
      stats.set(apiKey, existing);
    },

    /** Get all key stats sorted by request count (descending) */
    getAll() {
      return Array.from(stats.entries())
        .sort((a, b) => b[1].count - a[1].count);
    },

    /** Get the number of tracked keys */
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
 * Renders key usage table into the DOM
 */
export function renderKeyUsageTable(keyStats, container) {
  const entries = keyStats.getAll();

  if (entries.length === 0) {
    container.innerHTML = '<div class="stats-empty">no data</div>';
    return;
  }

  container.innerHTML = entries.map(([key, stats]) => {
    const lastUsed = new Date(stats.lastUsed).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    return `
      <div class="stats-row">
        <div class="stats-name">${escapeHtml(key)}</div>
        <div class="stats-details">
          <div class="stats-value">${stats.count} req</div>
          <div class="stats-meta">${stats.totalTokens.toLocaleString()} tokens · last ${lastUsed}</div>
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
