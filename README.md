# ikunproxy

A transparent API proxy for OpenAI and Anthropic SDKs with Cloudflare bypass.

## Features

- **Transparent proxying** - Works seamlessly with OpenAI and Anthropic SDKs
- **Cloudflare bypass** - Spoofs User-Agent to bypass Cloudflare blocks
- **SSE streaming support** - Full support for streaming responses
- **Error passthrough** - Preserves upstream error responses and headers
- **Web monitoring dashboard** - Real-time request feed, metrics, and usage stats
- **Zero configuration** - Works out of the box with sensible defaults

## Installation

```bash
# Install globally
npm install -g ikunproxy

# Or run with npx
npx ikunproxy start
```

## Quick Start

1. Start the proxy server:

```bash
ikunproxy start
```

2. Configure your SDK to use the proxy:

```python
# OpenAI Python SDK
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:9981/v1",
    api_key="your-api-key"
)

response = client.chat.completions.create(
    model="gpt-4",
    messages=[{"role": "user", "content": "Hello!"}]
)
```

```python
# Anthropic Python SDK
import anthropic

client = anthropic.Anthropic(
    base_url="http://localhost:9981",
    api_key="your-api-key"
)

message = client.messages.create(
    model="claude-3-opus-20240229",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello!"}]
)
```

```typescript
// OpenAI Node.js SDK
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "http://localhost:9981/v1",
  apiKey: "your-api-key",
});

const response = await client.chat.completions.create({
  model: "gpt-4",
  messages: [{ role: "user", content: "Hello!" }],
});
```

```typescript
// Anthropic Node.js SDK
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  baseURL: "http://localhost:9981",
  apiKey: "your-api-key",
});

const message = await client.messages.create({
  model: "claude-3-opus-20240229",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Hello!" }],
});
```

## Configuration

### Command Line Options

```bash
ikunproxy start [options]

Options:
  -p, --port <port>                   Port to listen on (default: 9981)
  -t, --target <url>                  Target upstream URL (default: https://api.ikuncode.cc)
  -u, --user-agent <string>           User-Agent header for upstream requests
  -k, --api-key <key>                 API key for model discovery from upstream
  --model-refresh-interval <seconds>  Model list refresh interval (default: 3600)
  -d, --dashboard                     Enable the web monitoring dashboard
  --dashboard-port <port>             Dashboard port (default: 9982)
  -h, --help                          Display help
```

### Environment Variables

You can also configure ikunproxy using environment variables or a `.env` file:

```bash
# .env file
PORT=9981
TARGET_URL=https://api.ikuncode.cc
USER_AGENT=claude-code/1.0.108 (darwin-arm64) node/23.3.0
```

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `9981` | Port to listen on |
| `TARGET_URL` | `https://api.ikuncode.cc` | Upstream API URL |
| `USER_AGENT` | `claude-code/1.0.108 (darwin-arm64) node/23.3.0` | User-Agent for upstream requests |
| `API_KEY` | - | API key for model discovery |
| `DASHBOARD_ENABLED` | `false` | Enable the monitoring dashboard |
| `DASHBOARD_PORT` | `9982` | Port for the dashboard web UI |

### Configuration Priority

Configuration is loaded in the following order (later sources override earlier):

1. Default values
2. Environment variables
3. `.env` file
4. Command line arguments

## Usage Examples

### Basic Usage

```bash
# Start with defaults
ikunproxy start

# Custom port
ikunproxy start -p 8080

# Custom target URL
ikunproxy start -t https://api.openai.com
```

### With .env File

```bash
# Create .env file
echo "PORT=8080" > .env
echo "TARGET_URL=https://api.openai.com" >> .env

# Start (will read from .env)
ikunproxy start
```

### Streaming Support

ikunproxy fully supports SSE streaming for both OpenAI and Anthropic APIs:

```python
# OpenAI streaming
from openai import OpenAI

client = OpenAI(base_url="http://localhost:9981/v1", api_key="your-key")

stream = client.chat.completions.create(
    model="gpt-4",
    messages=[{"role": "user", "content": "Hello!"}],
    stream=True
)

for chunk in stream:
    print(chunk.choices[0].delta.content, end="")
```

```python
# Anthropic streaming
import anthropic

client = anthropic.Anthropic(base_url="http://localhost:9981", api_key="your-key")

with client.messages.stream(
    model="claude-3-opus-20240229",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello!"}]
) as stream:
    for text in stream.text_stream:
        print(text, end="")
```

## Error Handling

ikunproxy transparently passes through all upstream errors:

- **4xx errors** (401, 429, etc.) are forwarded with original response body and headers
- **5xx errors** are forwarded as-is
- **Connection errors** return 502 Bad Gateway with error details

## Monitoring Dashboard

ikunproxy includes a built-in web dashboard for real-time monitoring of proxy traffic.

### Starting the Dashboard

```bash
# Enable dashboard with -d flag
ikunproxy start -d

# Custom dashboard port
ikunproxy start -d --dashboard-port 8888

# Or via environment variable
DASHBOARD_ENABLED=true ikunproxy start
```

Open `http://localhost:9982` in your browser to view the dashboard.

### Dashboard Features

- **Metrics summary** - Total requests, success rate, average latency, error rate
- **Live request feed** - Real-time feed of all proxy requests with status codes, latency, and model info
- **Per-model usage** - Request counts, token usage (input/output), and average latency per model
- **Per-key usage** - Request counts and token usage per API key (keys are masked for security)
- **Auto-reconnect** - Dashboard reconnects automatically if the WebSocket connection drops

### WebSocket API

The dashboard communicates via WebSocket at `ws://localhost:9982/ws`. Messages are JSON with the format:

```json
{
  "type": "request_complete",
  "payload": {
    "id": "req-123",
    "method": "POST",
    "path": "/v1/chat/completions",
    "status": 200,
    "latency": 1234,
    "timestamp": "2026-01-01T00:00:00.000Z",
    "model": "gpt-4",
    "inputTokens": 100,
    "outputTokens": 50,
    "apiKey": "sk-...abcd"
  }
}
```

## Development

```bash
# Clone the repository
git clone https://github.com/yourusername/ikunproxy.git
cd ikunproxy

# Install dependencies
npm install

# Run tests
npm test

# Run with coverage
npm run test:coverage

# Build
npm run build

# Start development server
npm run dev
```

## License

MIT
