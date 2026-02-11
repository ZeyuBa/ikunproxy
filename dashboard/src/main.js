import { createMetricsStore, renderMetricsSummary } from './metrics.js';
import { createRequestFeed, renderRequestFeed } from './feed.js';
import { createModelStats, renderModelUsageTable } from './model-stats.js';
import { createKeyStats, renderKeyUsageTable } from './key-stats.js';
import { createWebSocketClient } from './websocket.js';

// Data stores
const metrics = createMetricsStore();
const feed = createRequestFeed();
const modelStats = createModelStats();
const keyStats = createKeyStats();

// DOM elements
const elements = {
  connectionStatus: document.getElementById('connection-status'),
  metrics: {
    totalRequests: document.getElementById('total-requests'),
    successRate: document.getElementById('success-rate'),
    avgLatency: document.getElementById('avg-latency'),
    errorRate: document.getElementById('error-rate'),
  },
  requestFeed: document.getElementById('request-feed'),
  modelStats: document.getElementById('model-stats'),
  keyStats: document.getElementById('key-stats'),
};

// Handle incoming messages
function handleMessage(data) {
  if (data.type === 'request_complete') {
    const req = data.payload;

    // Update all stores
    metrics.record(req.status, req.latency);
    feed.add(req);
    modelStats.record(req.model, req.inputTokens, req.outputTokens, req.latency);
    keyStats.record(req.apiKey, req.inputTokens, req.outputTokens, req.timestamp);

    // Re-render all components
    renderMetricsSummary(metrics.getMetrics(), elements.metrics);
    renderRequestFeed(feed, elements.requestFeed);
    renderModelUsageTable(modelStats, elements.modelStats);
    renderKeyUsageTable(keyStats, elements.keyStats);
  }
}

// Handle connection status changes
function handleStatusChange(status, attempt, max) {
  const el = elements.connectionStatus;
  const statusText = el.querySelector('.status-text');

  el.className = `connection-status ${status === 'reconnecting' ? '' : status}`;

  switch (status) {
    case 'connected':
      statusText.textContent = 'connected';
      break;
    case 'disconnected':
      statusText.textContent = 'disconnected';
      break;
    case 'reconnecting':
      statusText.textContent = `reconnecting (${attempt}/${max})...`;
      break;
  }
}

// Initialize
const wsClient = createWebSocketClient(handleMessage, handleStatusChange);
wsClient.connect();
