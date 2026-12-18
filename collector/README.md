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

## Important note on status reporting and task hooks

Local process detection can only tell whether a `codex`, `agy`, `kimi`, or `hermes` process is running on the machine—it **cannot** tell whether that process is actively executing a coding task or simply sitting in the background (for example, an always-on Codex desktop app-server or daemon).

Without an explicit `state` override in `AGENT_LABELS_FILE`:

- **Process detected (no label override state)** -> reported as `idle` (never `working`), with task `<Agent> is running · no task reported` and step `Background process only; task activity requires a local hook`.
- **No process detected (no label override state)** -> reported as `offline`, with task `<Agent> is not running on this machine` and step `No local process detected`.

To report active `working` tasks—or explicit `waiting`, `idle`, `sleeping`, `error`, or `offline` states with rich task/step bubbles—copy `collector/agent-labels.example.json` to `collector/agent-labels.json` (or set `AGENT_LABELS_FILE`) and update it from your local wrappers or task hooks.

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
