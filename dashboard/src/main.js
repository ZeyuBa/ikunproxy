// WebSocket connection
let ws = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;
const RECONNECT_DELAY = 2000;

// Data stores
const requestHistory = [];
const MAX_HISTORY = 100;
const modelStats = new Map();
const keyStats = new Map();

// Metrics
let totalRequests = 0;
let successfulRequests = 0;
let totalLatency = 0;

// DOM elements
const connectionStatus = document.getElementById('connection-status');
const totalRequestsEl = document.getElementById('total-requests');
const successRateEl = document.getElementById('success-rate');
const avgLatencyEl = document.getElementById('avg-latency');
const errorRateEl = document.getElementById('error-rate');
const requestFeed = document.getElementById('request-feed');
const modelStatsEl = document.getElementById('model-stats');
const keyStatsEl = document.getElementById('key-stats');

// Initialize WebSocket connection
function connectWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws`;

  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log('WebSocket connected');
    reconnectAttempts = 0;
    updateConnectionStatus('connected');
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      handleWebSocketMessage(data);
    } catch (error) {
      console.error('Failed to parse WebSocket message:', error);
    }
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };

  ws.onclose = () => {
    console.log('WebSocket disconnected');
    updateConnectionStatus('disconnected');
    attemptReconnect();
  };
}

function attemptReconnect() {
  if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
    reconnectAttempts++;
    updateConnectionStatus('connecting');
    setTimeout(connectWebSocket, RECONNECT_DELAY * reconnectAttempts);
  }
}

function updateConnectionStatus(status) {
  connectionStatus.className = `connection-status ${status}`;
  const statusText = connectionStatus.querySelector('.status-text');

  switch (status) {
    case 'connected':
      statusText.textContent = 'connected';
      break;
    case 'disconnected':
      statusText.textContent = 'disconnected';
      break;
    case 'connecting':
      statusText.textContent = `reconnecting (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`;
      break;
  }
}

// Handle incoming WebSocket messages
function handleWebSocketMessage(data) {
  switch (data.type) {
    case 'request_complete':
      handleRequestComplete(data.payload);
      break;
    case 'metrics_update':
      updateMetrics(data.payload);
      break;
    default:
      console.warn('Unknown message type:', data.type);
  }
}

// Handle request completion
function handleRequestComplete(request) {
  // Add to history
  requestHistory.unshift(request);
  if (requestHistory.length > MAX_HISTORY) {
    requestHistory.pop();
  }

  // Update metrics
  totalRequests++;
  if (request.status >= 200 && request.status < 300) {
    successfulRequests++;
  }
  totalLatency += request.latency;

  // Update model stats
  if (request.model) {
    const stats = modelStats.get(request.model) || {
      count: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalLatency: 0
    };
    stats.count++;
    stats.inputTokens += request.inputTokens || 0;
    stats.outputTokens += request.outputTokens || 0;
    stats.totalLatency += request.latency;
    modelStats.set(request.model, stats);
  }

  // Update key stats
  if (request.apiKey) {
    const stats = keyStats.get(request.apiKey) || {
      count: 0,
      totalTokens: 0,
      lastUsed: null
    };
    stats.count++;
    stats.totalTokens += (request.inputTokens || 0) + (request.outputTokens || 0);
    stats.lastUsed = request.timestamp;
    keyStats.set(request.apiKey, stats);
  }

  // Render updates
  renderMetrics();
  renderRequestFeed();
  renderModelStats();
  renderKeyStats();
}

// Render functions
function renderMetrics() {
  totalRequestsEl.textContent = totalRequests.toLocaleString();

  const successRate = totalRequests > 0
    ? ((successfulRequests / totalRequests) * 100).toFixed(1)
    : 0;
  successRateEl.textContent = `${successRate}%`;

  const avgLatency = totalRequests > 0
    ? Math.round(totalLatency / totalRequests)
    : 0;
  avgLatencyEl.textContent = `${avgLatency}ms`;

  const errorRate = totalRequests > 0
    ? (((totalRequests - successfulRequests) / totalRequests) * 100).toFixed(1)
    : 0;
  errorRateEl.textContent = `${errorRate}%`;
}

function renderRequestFeed() {
  if (requestHistory.length === 0) {
    requestFeed.innerHTML = `
      <div class="feed-empty">
        <span class="empty-icon">⟳</span>
        <p>waiting for requests...</p>
      </div>
    `;
    return;
  }

  requestFeed.innerHTML = requestHistory.map(req => {
    const statusClass = req.status >= 200 && req.status < 300 ? 'success'
      : req.status >= 400 && req.status < 500 ? 'warning'
      : 'error';

    const timestamp = new Date(req.timestamp).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    return `
      <div class="feed-item">
        <div class="feed-item-header">
          <span class="feed-timestamp">${timestamp}</span>
          <span class="feed-method">${req.method}</span>
          <span class="feed-path">${req.path}</span>
          <span class="feed-status ${statusClass}">${req.status}</span>
          <span class="feed-latency">${req.latency}ms</span>
        </div>
        <div class="feed-item-body">
          ${req.model ? `
            <span class="feed-label">model:</span>
            <span class="feed-value">${req.model}</span>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function renderModelStats() {
  if (modelStats.size === 0) {
    modelStatsEl.innerHTML = '<div class="stats-empty">no data</div>';
    return;
  }

  const sortedModels = Array.from(modelStats.entries())
    .sort((a, b) => b[1].count - a[1].count);

  modelStatsEl.innerHTML = sortedModels.map(([model, stats]) => {
    const avgLatency = Math.round(stats.totalLatency / stats.count);
    const totalTokens = stats.inputTokens + stats.outputTokens;

    return `
      <div class="stats-row">
        <div class="stats-name">${model}</div>
        <div class="stats-details">
          <div class="stats-value">${stats.count} req</div>
          <div class="stats-meta">${totalTokens.toLocaleString()} tokens · ${avgLatency}ms</div>
        </div>
      </div>
    `;
  }).join('');
}

function renderKeyStats() {
  if (keyStats.size === 0) {
    keyStatsEl.innerHTML = '<div class="stats-empty">no data</div>';
    return;
  }

  const sortedKeys = Array.from(keyStats.entries())
    .sort((a, b) => b[1].count - a[1].count);

  keyStatsEl.innerHTML = sortedKeys.map(([key, stats]) => {
    const lastUsed = new Date(stats.lastUsed).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit'
    });

    return `
      <div class="stats-row">
        <div class="stats-name">${key}</div>
        <div class="stats-details">
          <div class="stats-value">${stats.count} req</div>
          <div class="stats-meta">${stats.totalTokens.toLocaleString()} tokens · ${lastUsed}</div>
        </div>
      </div>
    `;
  }).join('');
}

// Initialize
connectWebSocket();
