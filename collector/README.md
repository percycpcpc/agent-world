# Agent World Collector

Dependency-free Node 22+ collector that reports local CPU, RAM, and detected AI agent status (`codex`, `agy`, `kimi`, `hermes`, `grokbot`) to your Agent World server.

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
| `HERMES_HOME` | No | `LOCALAPPDATA/hermes`, then `~/.hermes` | Optional Hermes home directory containing `state.db` for automatic Hermes task activity |

## Important note on status reporting and task hooks

Local process detection alone can only tell whether a `codex`, `agy`, `kimi`, `hermes`, or `grokbot` process is running on the machine—it **cannot** tell whether that process is actively executing a coding task or simply sitting in the background (for example, an always-on Codex desktop app-server, Electron desktop app, or daemon).

For **Grok Bot** (`grokbot`), the collector detects:

- The Windows desktop app `Grok Bot.exe` (including Electron subprocesses)
- The `grokbot` CLI (including `node .../node_modules/grokbot-cli-mcp/dist/cli.js`)
- The `gbot` CLI

Without an explicit `state` override in `AGENT_LABELS_FILE`:

- **Hermes process detected with active turn leases** -> reported as `working` via read-only `state.db` inspection (see below).
- **Process detected (no label override state, and no active Hermes turns)** -> reported as `idle` (never `working`), with task `<Agent> is running · no task reported` and step `Background process only; task activity requires a local hook`.
- **No process detected (no label override state)** -> reported as `offline`, with task `<Agent> is not running on this machine` and step `No local process detected`.

To report active `working` tasks for other agents—or override any agent with explicit `working`, `waiting`, `idle`, `sleeping`, `error`, or `offline` states and custom task/step bubbles—copy `collector/agent-labels.example.json` to `collector/agent-labels.json` (or set `AGENT_LABELS_FILE`) and update it from your local wrappers or task hooks. Explicit label overrides always take precedence over automatic detection.

## Hermes task-level activity reporting

When a local Hermes process is detected and no explicit `hermes.state` override is configured in `AGENT_LABELS_FILE`, `collector/hermes-activity.mjs` reads Hermes's SQLite state database in read-only mode using Node 22's built-in `node:sqlite` (`DatabaseSync`):

- **DB lookup order**:
  1. `$HERMES_HOME/state.db`
  2. `%LOCALAPPDATA%/hermes/state.db`
  3. `~/.hermes/state.db`
- **Lightweight query**: reads only unexpired rows in `session_turn_leases` (`expires_at > now`) joined by primary key to `sessions` (`id`, `title`, `display_name`, `last_activity_description`, `last_activity_at`, `started_at`). Message bodies are never queried or scanned.
- **Reported fields when active turns > 0**:
  - `state`: `working`
  - `task`: most recently acquired active session title (appending `(+N more)` when multiple turns are active)
  - `step`: active turn count plus the current non-volatile activity description where available (volatile elapsed-time text such as `(10s elapsed)` is stripped to prevent noisy poll churn)
  - `startedAt`: `acquired_at` timestamp of the most recently acquired turn
- **Safe fallback**: when there are 0 active turns—or if `state.db` is missing, unreadable, corrupt, or `node:sqlite` is unavailable—the collector never throws and falls back to the standard `idle` status.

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
