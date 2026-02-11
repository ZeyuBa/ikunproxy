# ikunproxy User Guide

A comprehensive guide to installing, configuring, and using ikunproxy — a transparent API proxy for OpenAI and Anthropic SDKs with Cloudflare bypass.

---

## Table of Contents

1. [What is ikunproxy?](#what-is-ikunproxy)
2. [Installation](#installation)
3. [Quick Start](#quick-start)
4. [Configuration](#configuration)
5. [Checking Available Models](#checking-available-models)
6. [Switching API Keys](#switching-api-keys)
7. [Using with SDKs](#using-with-sdks)
8. [Streaming Support](#streaming-support)
9. [Error Handling](#error-handling)
10. [Advanced Usage](#advanced-usage)
11. [Troubleshooting](#troubleshooting)

---

## What is ikunproxy?

ikunproxy is a lightweight HTTP proxy that sits between your application and an upstream API (defaulting to `https://api.ikuncode.cc`). It transparently forwards all OpenAI- and Anthropic-compatible API requests while:

- **Bypassing Cloudflare** — Rewrites the `User-Agent` header to avoid Cloudflare bot detection blocks.
- **Caching the model list** — Fetches and serves the available model list locally at `/v1/models`, so you always know what's available.
- **Supporting SSE streaming** — Full support for streaming responses with extended timeouts.
- **Passing through errors** — Upstream 4xx/5xx errors are forwarded with their original body and headers.

You point your SDK at `http://localhost:9981` instead of the upstream API, and ikunproxy handles the rest.

---

## Installation

### Global Install (recommended)

```bash
npm install -g ikunproxy
```

After installation, the `ikunproxy` command is available globally.

### Run Without Installing

```bash
npx ikunproxy start
```

### From Source (development)

```bash
git clone <repo-url>
cd ikunproxy
npm install
npm run build
```

**Requirements:** Node.js >= 20

---

## Quick Start

### 1. Start the proxy

```bash
ikunproxy start
```

This starts the proxy on `http://localhost:9981` and forwards all traffic to the default upstream `https://api.ikuncode.cc`.

### 2. Point your SDK at the proxy

Set your SDK's base URL to the proxy address. The proxy forwards your API key and all headers to the upstream API — no additional configuration needed.

```bash
# Example: use with curl
curl http://localhost:9981/v1/chat/completions \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'
```

### 3. Stop the proxy

Press `Ctrl+C` in the terminal to gracefully shut down.

---

## Configuration

ikunproxy can be configured through three methods. Later sources override earlier ones:

```
Defaults → Environment variables / .env file → CLI arguments
```

### CLI Options

```bash
ikunproxy start [options]
```

| Option                             | Short | Default                                          | Description                                    |
| ---------------------------------- | ----- | ------------------------------------------------ | ---------------------------------------------- |
| `--port <port>`                    | `-p`  | `9981`                                           | Port to listen on                              |
| `--target <url>`                   | `-t`  | `https://api.ikuncode.cc`                        | Upstream API base URL                          |
| `--user-agent <string>`            | `-u`  | `claude-code/1.0.108 (darwin-arm64) node/23.3.0` | User-Agent sent to upstream                    |
| `--api-key <key>`                  | `-k`  | _(none)_                                         | API key for model discovery (see below)        |
| `--model-refresh-interval <secs>`  |       | `3600`                                           | How often to refresh models (0 = no refresh)   |
| `--help`                           | `-h`  |                                                  | Show help                                      |
| `--version`                        | `-V`  |                                                  | Show version number                            |

### Environment Variables / .env File

Create a `.env` file in the directory where you run ikunproxy (or copy from `.env.example`):

```bash
# .env
PORT=9981
TARGET_URL=https://api.ikuncode.cc
USER_AGENT=claude-code/1.0.108 (darwin-arm64) node/23.3.0
API_KEY=your-api-key-here
MODEL_REFRESH_INTERVAL=3600
```

| Variable                 | Default                                          | Description                                             |
| ------------------------ | ------------------------------------------------ | ------------------------------------------------------- |
| `PORT`                   | `9981`                                           | Port to listen on                                       |
| `TARGET_URL`             | `https://api.ikuncode.cc`                        | Upstream API URL                                        |
| `USER_AGENT`             | `claude-code/1.0.108 (darwin-arm64) node/23.3.0` | User-Agent header sent to upstream                      |
| `API_KEY`                | _(none)_                                         | API key used to fetch the model list from upstream      |
| `MODEL_REFRESH_INTERVAL` | `3600`                                           | Model list refresh interval in seconds (0 = no refresh) |

### Examples

```bash
# Custom port
ikunproxy start -p 8080

# Custom upstream target
ikunproxy start -t https://api.openai.com

# With model discovery enabled
ikunproxy start -k sk-your-api-key

# Combine multiple options
ikunproxy start -p 8080 -t https://api.openai.com -k sk-your-api-key
```

---

## Checking Available Models

ikunproxy has a built-in **model registry** that lets you discover which models are available on the upstream API.

### Enabling Model Discovery

To enable model discovery, provide an API key via the `--api-key` / `-k` flag or the `API_KEY` environment variable:

```bash
# Via CLI flag
ikunproxy start -k sk-your-api-key

# Via environment variable
API_KEY=sk-your-api-key ikunproxy start

# Via .env file (add this line)
API_KEY=sk-your-api-key
```

When an API key is configured, ikunproxy will:

1. **On startup:** Fetch the full model list from the upstream's `/v1/models` endpoint.
2. **Display models in the banner:** Print all available model IDs in the startup banner.
3. **Serve cached models:** Respond to `GET /v1/models` from the local cache (fast, no upstream round-trip).
4. **Auto-refresh:** Periodically re-fetch the model list (default: every 3600 seconds / 1 hour).

### Startup Banner Output

When model discovery is enabled, you'll see output like this:

```
  ikunproxy v0.1.0

  Listening:   http://localhost:9981
  Proxying to: https://api.ikuncode.cc
  User-Agent:  claude-code/1.0.108 (darwin-arm64) node/23.3.0

  Models:      12 available
               - gpt-4
               - gpt-4-turbo
               - gpt-3.5-turbo
               - claude-3-opus-20240229
               - claude-3-sonnet-20240229
               - claude-3-haiku-20240307
               ... (all available models listed)
  Refresh:     every 3600s

  Press Ctrl+C to stop
```

### Querying Models via API

Once the proxy is running, query the available models programmatically:

```bash
# List all available models
curl http://localhost:9981/v1/models

# With jq for pretty output
curl -s http://localhost:9981/v1/models | jq .

# List just the model IDs
curl -s http://localhost:9981/v1/models | jq '.data[].id'
```

**Response format** (OpenAI-compatible):

```json
{
  "object": "list",
  "data": [
    {
      "id": "gpt-4",
      "object": "model",
      "created": 1687882411,
      "owned_by": "openai"
    },
    {
      "id": "claude-3-opus-20240229",
      "object": "model",
      "created": 1709164800,
      "owned_by": "anthropic"
    }
  ]
}
```

### Controlling Model Refresh

```bash
# Refresh every 30 minutes (1800 seconds)
ikunproxy start -k sk-your-key --model-refresh-interval 1800

# Refresh every 5 minutes (300 seconds)
ikunproxy start -k sk-your-key --model-refresh-interval 300

# Disable auto-refresh (only fetches once on startup)
ikunproxy start -k sk-your-key --model-refresh-interval 0
```

### Pass-Through Mode (No API Key)

If no `API_KEY` is configured, ikunproxy runs in **pass-through mode**:

- The startup banner shows: `Models: no API key configured (pass-through mode)`
- Requests to `/v1/models` are forwarded directly to the upstream API (your client must include its own `Authorization` header).
- All other endpoints work exactly the same.

---

## Switching API Keys

There are two types of API keys in ikunproxy — understanding the distinction is important:

### 1. Proxy-Level API Key (Model Discovery)

This is the `API_KEY` / `--api-key` / `-k` value. It is used **only** for fetching the model list from the upstream. It is **not** injected into your regular API requests.

**How to switch it:**

**Option A — Restart with a new key:**

```bash
# Stop the running proxy (Ctrl+C), then restart with the new key
ikunproxy start -k sk-new-api-key
```

**Option B — Update the `.env` file and restart:**

```bash
# Edit .env
API_KEY=sk-new-api-key
```

Then restart the proxy. The `.env` file is read fresh on each startup.

**Option C — Use an environment variable:**

```bash
API_KEY=sk-new-api-key ikunproxy start
```

### 2. Client-Level API Key (Per Request)

This is the API key your application/SDK sends with each request. The proxy **forwards it as-is** to the upstream — it never modifies, stores, or inspects your client's `Authorization` or `x-api-key` headers.

**To switch which API key is used for requests**, simply change it in your SDK/client code:

```python
# OpenAI SDK — switch key by changing api_key
client = OpenAI(
    base_url="http://localhost:9981/v1",
    api_key="sk-new-key-here"  # <-- change this
)
```

```python
# Anthropic SDK — switch key by changing api_key
client = anthropic.Anthropic(
    base_url="http://localhost:9981",
    api_key="sk-ant-new-key-here"  # <-- change this
)
```

```bash
# curl — switch key by changing the Authorization header
curl http://localhost:9981/v1/chat/completions \
  -H "Authorization: Bearer sk-new-key-here" \
  -H "Content-Type: application/json" \
  -d '{"model": "gpt-4", "messages": [{"role": "user", "content": "Hello!"}]}'
```

**Key takeaway:** You can switch client API keys at any time without restarting the proxy. Each request carries its own key, and the proxy simply passes it through.

### Summary Table

| Key Type        | Set via                            | Used for            | Switch requires restart? |
| --------------- | ---------------------------------- | ------------------- | ------------------------ |
| Proxy API key   | `--api-key`, `API_KEY`, `.env`     | Model list fetching | Yes                      |
| Client API key  | SDK `api_key` / `Authorization` header | Actual API requests | No                       |

---

## Using with SDKs

### OpenAI Python SDK

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:9981/v1",
    api_key="your-api-key"
)

# Chat completion
response = client.chat.completions.create(
    model="gpt-4",
    messages=[{"role": "user", "content": "Hello!"}]
)
print(response.choices[0].message.content)

# List models
models = client.models.list()
for model in models:
    print(model.id)
```

### OpenAI Node.js SDK

```typescript
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "http://localhost:9981/v1",
  apiKey: "your-api-key",
});

// Chat completion
const response = await client.chat.completions.create({
  model: "gpt-4",
  messages: [{ role: "user", content: "Hello!" }],
});
console.log(response.choices[0].message.content);

// List models
const models = await client.models.list();
for await (const model of models) {
  console.log(model.id);
}
```

### Anthropic Python SDK

```python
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
print(message.content[0].text)
```

### Anthropic Node.js SDK

```typescript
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
console.log(message.content[0].text);
```

### Using with Claude Code

Set the `ANTHROPIC_BASE_URL` environment variable to point at the proxy:

```bash
export ANTHROPIC_BASE_URL=http://localhost:9981
export ANTHROPIC_API_KEY=your-api-key
claude
```

### Using with curl

```bash
# OpenAI-style request
curl http://localhost:9981/v1/chat/completions \
  -H "Authorization: Bearer your-api-key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'

# Anthropic-style request
curl http://localhost:9981/v1/messages \
  -H "x-api-key: your-api-key" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-3-opus-20240229",
    "max_tokens": 1024,
    "messages": [{"role": "user", "content": "Hello!"}]
  }'
```

---

## Streaming Support

ikunproxy fully supports Server-Sent Events (SSE) streaming. It auto-detects streaming requests by checking:

- The `Accept: text/event-stream` header, or
- `"stream": true` in the JSON request body

Streaming requests get an extended timeout of **300 seconds** (vs 30 seconds for normal requests).

### Python Streaming (OpenAI)

```python
from openai import OpenAI

client = OpenAI(base_url="http://localhost:9981/v1", api_key="your-key")

stream = client.chat.completions.create(
    model="gpt-4",
    messages=[{"role": "user", "content": "Tell me a story"}],
    stream=True
)

for chunk in stream:
    content = chunk.choices[0].delta.content
    if content:
        print(content, end="", flush=True)
```

### Python Streaming (Anthropic)

```python
import anthropic

client = anthropic.Anthropic(base_url="http://localhost:9981", api_key="your-key")

with client.messages.stream(
    model="claude-3-opus-20240229",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Tell me a story"}]
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
```

---

## Error Handling

ikunproxy transparently passes through all upstream errors:

| Scenario                    | Proxy Behavior                                                   |
| --------------------------- | ---------------------------------------------------------------- |
| **Upstream 4xx** (401, 429) | Forwarded as-is with original status, body, and headers          |
| **Upstream 5xx** (500, 503) | Forwarded as-is with original status, body, and headers          |
| **Rate limiting** (429)     | Forwarded including the `Retry-After` header                     |
| **Connection failure**      | Returns `502 Bad Gateway` with a JSON error body containing details |

### 502 Error Response Format

When the proxy cannot reach the upstream server:

```json
{
  "error": {
    "type": "proxy_error",
    "message": "Failed to connect to upstream server",
    "details": "fetch failed (reason: network error)"
  }
}
```

---

## Advanced Usage

### Running on a Custom Port

```bash
ikunproxy start -p 3000
```

Then use `http://localhost:3000` as your base URL.

### Pointing to a Different Upstream

```bash
# Use the official OpenAI API directly
ikunproxy start -t https://api.openai.com

# Use another compatible API
ikunproxy start -t https://your-custom-api.example.com
```

### Custom User-Agent

If the default User-Agent string isn't working, you can override it:

```bash
ikunproxy start -u "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
```

### Development Mode (Hot Reload)

When developing on ikunproxy itself:

```bash
npm run dev
```

This starts the server with `tsx watch` and auto-reloads on file changes.

### Running Tests

```bash
npm test              # Watch mode
npm run test:run      # Single run
npm run test:coverage # With coverage report
```

---

## Troubleshooting

### "Models: fetch failed" in the banner

**Cause:** The proxy tried to fetch models from upstream but the request failed.

**Solutions:**
- Check that your `API_KEY` is valid and has permission to list models.
- Verify that the `TARGET_URL` is reachable: `curl https://api.ikuncode.cc/v1/models -H "Authorization: Bearer YOUR_KEY"`
- Check your network connection and any firewall rules.

### "Models: no API key configured (pass-through mode)"

**Cause:** No `API_KEY` was provided — this is normal if you don't need model discovery.

**Solution:** If you want to see available models, start the proxy with an API key:
```bash
ikunproxy start -k sk-your-api-key
```

### 502 Bad Gateway errors

**Cause:** The proxy cannot connect to the upstream server.

**Solutions:**
- Check that the upstream URL is correct and reachable.
- Verify your internet connection.
- If the upstream has IP restrictions, ensure your machine's IP is allowed.

### 401 Unauthorized errors

**Cause:** Your client's API key is invalid or expired.

**Solution:** Update the API key in your SDK/client code. Remember, the proxy passes your client's `Authorization` / `x-api-key` header through unchanged.

### Cloudflare blocking requests

**Cause:** The upstream API is behind Cloudflare and blocking requests.

**Solution:** ikunproxy handles this by default via User-Agent spoofing. If you're still getting blocked, try a different User-Agent string:
```bash
ikunproxy start -u "claude-code/1.0.108 (darwin-arm64) node/23.3.0"
```

### Port already in use

**Cause:** Another process is using port 9981.

**Solution:** Use a different port:
```bash
ikunproxy start -p 9982
```

---

## Quick Reference

### Start the proxy
```bash
ikunproxy start
```

### Start with model discovery
```bash
ikunproxy start -k YOUR_API_KEY
```

### Check available models
```bash
curl -s http://localhost:9981/v1/models | jq '.data[].id'
```

### Switch client API key
Change `api_key` in your SDK code — no proxy restart needed.

### Switch proxy API key
Restart the proxy with the new `--api-key` value or update `.env` and restart.

### Show help
```bash
ikunproxy --help
ikunproxy start --help


### available mode now

claude-haiku-4-5-20251001	
claude-opus-4-5-20251101	
claude-opus-4-6	
claude-sonnet-4-5-20250929

```
