/**
 * Request feed component
 * Manages a bounded list of recent requests and renders them
 */

const MAX_HISTORY = 100;

export function createRequestFeed() {
  const history = [];

  return {
    /** Add a request to the feed (newest first, bounded) */
    add(request) {
      history.unshift(request);
      if (history.length > MAX_HISTORY) {
        history.pop();
      }
    },

    /** Get all requests in the feed */
    getAll() {
      return history;
    },

    /** Get the number of requests in the feed */
    get length() {
      return history.length;
    },

    /** Clear all requests */
    clear() {
      history.length = 0;
    },
  };
}

/**
 * Returns CSS class for a status code
 */
export function statusClass(code) {
  if (code >= 200 && code < 300) return 'success';
  if (code >= 400 && code < 500) return 'warning';
  return 'error';
}

/**
 * Formats a timestamp string to HH:MM:SS
 */
export function formatTimestamp(isoString) {
  return new Date(isoString).toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Renders the request feed into the DOM
 */
export function renderRequestFeed(feed, container) {
  const requests = feed.getAll();

  if (requests.length === 0) {
    container.innerHTML = `
      <div class="feed-empty">
        <span class="empty-icon">⟳</span>
        <p>waiting for requests...</p>
      </div>
    `;
    return;
  }

  container.innerHTML = requests.map(req => {
    const cls = statusClass(req.status);
    const ts = formatTimestamp(req.timestamp);

    return `
      <div class="feed-item">
        <div class="feed-item-header">
          <span class="feed-timestamp">${ts}</span>
          <span class="feed-method">${escapeHtml(req.method)}</span>
          <span class="feed-path">${escapeHtml(req.path)}</span>
          <span class="feed-status ${cls}">${req.status}</span>
          <span class="feed-latency">${req.latency}ms</span>
        </div>
        <div class="feed-item-body">
          ${req.model ? `
            <span class="feed-label">model:</span>
            <span class="feed-value">${escapeHtml(req.model)}</span>
          ` : ''}
          ${req.inputTokens != null || req.outputTokens != null ? `
            <span class="feed-label">tokens:</span>
            <span class="feed-value">${(req.inputTokens || 0).toLocaleString()} in / ${(req.outputTokens || 0).toLocaleString()} out</span>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

/**
 * Escapes HTML to prevent XSS
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
