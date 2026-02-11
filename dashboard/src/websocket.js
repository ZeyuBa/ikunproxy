/**
 * WebSocket client with auto-reconnect and exponential backoff
 */

const MAX_RECONNECT_ATTEMPTS = 10;
const BASE_DELAY = 1000;
const MAX_DELAY = 30000;

export function createWebSocketClient(onMessage, onStatusChange) {
  let ws = null;
  let reconnectAttempts = 0;
  let reconnectTimer = null;

  function connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      reconnectAttempts = 0;
      onStatusChange('connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onMessage(data);
      } catch (err) {
        console.error('Failed to parse WebSocket message:', err);
      }
    };

    ws.onerror = () => {};

    ws.onclose = () => {
      onStatusChange('disconnected');
      scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) return;

    reconnectAttempts++;
    // Exponential backoff with jitter
    const delay = Math.min(
      BASE_DELAY * Math.pow(2, reconnectAttempts - 1) + Math.random() * 500,
      MAX_DELAY
    );

    onStatusChange('reconnecting', reconnectAttempts, MAX_RECONNECT_ATTEMPTS);
    reconnectTimer = setTimeout(connect, delay);
  }

  function disconnect() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    reconnectAttempts = MAX_RECONNECT_ATTEMPTS; // prevent reconnect
    if (ws) {
      ws.close();
      ws = null;
    }
  }

  return { connect, disconnect };
}
