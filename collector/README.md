# Agent World Collector

Dependency-free Node 22+ collector that reports local CPU, RAM, and detected AI agent status (`codex`, `agy`, `kimi`, `hermes`) to your Agent World server.

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `AGENT_WORLD_URL` | Yes | — | Base URL of your Agent World deployment (for example `https://your-agent-world.up.railway.app`) |
| `INGEST_TOKEN` | Yes | — | Shared Bearer secret matching the server's `INGEST_TOKEN` |
| `MACHINE_ID` | No | sanitized hostname | Stable identifier (`a-z`, `0-9`, `.`, `_`, `-`) |
| `MACHINE_NAME` | No | hostname | Friendly room title shown in the UI |
| `NETWORK_NAME` | No | `Local Network` | Location or network label (for example `Tailscale · Home Lab`) |
| `COLLECT_INTERVAL_MS` | No | `15000` | Polling interval in ms (minimum `5000`) |
| `AGENT_LABELS_FILE` | No | `./collector/agent-labels.json` | Optional local JSON file for friendly task, step, and state labels |

## Important note on task labels

Local process detection can only tell whether a `codex`, `agy`, `kimi`, or `hermes` process is running on the machine—it **cannot** infer the exact task, step, or waiting/sleeping state from a command line alone.

To display rich task/step bubbles or explicit `waiting` / `idle` / `sleeping` / `error` states, copy `collector/agent-labels.example.json` to `collector/agent-labels.json` (or set `AGENT_LABELS_FILE`) and update it from your local wrappers or hooks.

## Windows (PowerShell) example

```powershell
$env:AGENT_WORLD_URL = "https://your-agent-world.up.railway.app"
$env:INGEST_TOKEN = "<your-ingest-token>"
$env:MACHINE_ID = "percy-win"
$env:MACHINE_NAME = "Percy-Win"
$env:NETWORK_NAME = "Tailscale · Home Lab"
$env:COLLECT_INTERVAL_MS = "15000"
node collector/index.mjs
```

## macOS / Linux example

```bash
AGENT_WORLD_URL="https://your-agent-world.up.railway.app" \
INGEST_TOKEN="<your-ingest-token>" \
MACHINE_ID="percy-mac" \
MACHINE_NAME="Percy-Mac" \
NETWORK_NAME="Tailscale · Studio" \
COLLECT_INTERVAL_MS="15000" \
node collector/index.mjs
```
