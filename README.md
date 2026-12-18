# Agent World

A lightweight, always-on 2D pixel-art command center for monitoring AI agents (**Codex**, **Agy**, **Kimi**, **Hermes**, and **Grok Bot**) across physical machines.

## Features

- **Pixel-art machine rooms**: Each host renders as a midnight workshop room with live CPU & RAM meters and five recognizable procedural pixel characters.
- **Event-driven & cheap 24/7**: Server-Sent Events (`/api/stream`) with bounded polling fallback, automatic animation pause when the browser tab is hidden, `prefers-reduced-motion` support, and zero database requirement.
- **Atomic JSON persistence**: Stores state safely in `DATA_DIR/state.json` (default `./data`). Fresh installs boot with clearly labeled `DEMO DATA` until the first authenticated live collector snapshot arrives; existing live state is never overwritten by demo seed data.
- **Secure ingest**: Timing-safe Bearer token validation (`INGEST_TOKEN`), strict payload schema checks, 64 KiB body limit, and `503` fail-closed behavior when `INGEST_TOKEN` is unset.

## Quick start (local)

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3000`.

## Server environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port to bind on `0.0.0.0` |
| `DATA_DIR` | `./data` | Directory for atomic `state.json` persistence |
| `INGEST_TOKEN` | *(unset)* | Required to accept `POST /api/ingest` writes (returns `503` when unset) |
| `STALE_THRESHOLD_MS` | `80000` | Heartbeat age (ms) after which live machines and agents are marked offline |
| `BUILD_VERSION` | package version | Optional build marker returned by `GET /api/health` |

## Collector setup

See [collector/README.md](collector/README.md) for Windows PowerShell and macOS/Linux examples and the optional `agent-labels.json` task/state hook file.

## Scripts

- `npm run dev` — Vite frontend dev server (proxies `/api` to `http://127.0.0.1:3000`)
- `npm run dev:server` — Local Node API & static server
- `npm run build` — Type-check (`tsc --noEmit`) and production Vite build
- `npm start` — Run production Node server on `0.0.0.0:$PORT`
- `npm test` — Run `node:test` test suite
- `npm run collector` — Start the local machine collector
