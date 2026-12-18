import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatHermesActivityFields, readHermesActivity } from './hermes-activity.mjs';
import { loadAgentLabels } from './labels.mjs';
import { MachineMetricsSampler } from './metrics.mjs';
import { detectLocalAgents } from './processes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AGENT_META = Object.freeze([
  { kind: 'codex', defaultName: 'Codex' },
  { kind: 'agy', defaultName: 'Agy' },
  { kind: 'kimi', defaultName: 'Kimi' },
  { kind: 'hermes', defaultName: 'Hermes' },
  { kind: 'grokbot', defaultName: 'Grok Bot' },
]);

const MIN_INTERVAL_MS = 5_000;
const DEFAULT_INTERVAL_MS = 15_000;
const MAX_BACKOFF_MS = 120_000;
const REQUEST_TIMEOUT_MS = 10_000;

function sanitizeMachineId(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'machine-1';
}

function parseIntervalMs(raw) {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_INTERVAL_MS;
  }
  return Math.max(MIN_INTERVAL_MS, Math.floor(parsed));
}

function normalizeIngestUrl(baseUrl) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  return trimmed.endsWith('/api/ingest') ? trimmed : `${trimmed}/api/ingest`;
}

export function buildSnapshotPayload({
  config,
  metrics,
  detectedAgents,
  labelOverrides,
  hermesActivity,
  nowIso,
}) {
  const agents = AGENT_META.map(({ kind, defaultName }) => {
    const detected = detectedAgents?.[kind] ?? { running: false, pids: [] };
    const override = labelOverrides?.[kind] ?? {};
    const name = override.name || defaultName;
    const hasStateOverride = Boolean(override.state);
    const activeHermes =
      kind === 'hermes' && detected.running && !hasStateOverride
        ? formatHermesActivityFields(hermesActivity)
        : null;

    let state;
    if (hasStateOverride) {
      state = override.state;
    } else if (activeHermes) {
      state = 'working';
    } else if (detected.running) {
      state = 'idle';
    } else {
      state = 'offline';
    }

    let task = override.task;
    let step = override.step;

    if (!task) {
      if (hasStateOverride) {
        task = `Status set to ${state}`;
      } else if (activeHermes) {
        task = activeHermes.task;
      } else if (detected.running) {
        task = `${name} is running · no task reported`;
      } else {
        task = `${name} is not running on this machine`;
      }
    }

    if (!step) {
      if (hasStateOverride) {
        step = 'Reported via local labels file';
      } else if (activeHermes) {
        step = activeHermes.step;
      } else if (detected.running) {
        step = 'Background process only; task activity requires a local hook';
      } else {
        step = 'No local process detected';
      }
    }

    const startedAt = override.startedAt || activeHermes?.startedAt;

    return {
      kind,
      name,
      state,
      task: task.slice(0, 160),
      step: step.slice(0, 160),
      ...(startedAt ? { startedAt } : {}),
      lastSeenAt: nowIso,
    };
  });

  return {
    machine: {
      id: config.machineId,
      name: config.machineName,
      network: config.networkName,
      platform: process.platform,
      cpuPercent: metrics.cpuPercent,
      ramPercent: metrics.ramPercent,
      ramUsedMb: metrics.ramUsedMb,
      ramTotalMb: metrics.ramTotalMb,
    },
    agents,
  };
}

function readConfigFromEnv() {
  const ingestUrl = normalizeIngestUrl(process.env.AGENT_WORLD_URL);
  const ingestToken = (process.env.INGEST_TOKEN || '').trim();
  const hostname = os.hostname() || 'workstation';
  const machineId = sanitizeMachineId(process.env.MACHINE_ID || hostname);
  const machineName = (process.env.MACHINE_NAME || hostname).trim().slice(0, 64);
  const networkName = (process.env.NETWORK_NAME || 'Local Network').trim().slice(0, 64);
  const intervalMs = parseIntervalMs(process.env.COLLECT_INTERVAL_MS);
  const labelsFile =
    process.env.AGENT_LABELS_FILE?.trim() || path.join(__dirname, 'agent-labels.json');

  return {
    ingestUrl,
    ingestToken,
    machineId,
    machineName,
    networkName,
    intervalMs,
    labelsFile,
  };
}

async function run() {
  const config = readConfigFromEnv();
  if (!config.ingestUrl) {
    console.error('[collector] Missing required environment variable: AGENT_WORLD_URL');
    process.exit(1);
  }
  if (!config.ingestToken) {
    console.error('[collector] Missing required environment variable: INGEST_TOKEN');
    process.exit(1);
  }

  const sampler = new MachineMetricsSampler();
  let stopped = false;
  let timer = null;
  let activeController = null;
  let consecutiveFailures = 0;
  let lastHermesActivityWarning = '';

  console.log(
    `[collector] Starting Agent World collector | machine=${config.machineName} (${config.machineId}) | interval=${config.intervalMs}ms | target=${config.ingestUrl}`,
  );

  const scheduleNext = (delayMs) => {
    if (stopped) return;
    timer = setTimeout(() => {
      tick().catch((err) => {
        console.error(`[collector] Unexpected tick error: ${err?.message || err}`);
        scheduleNext(config.intervalMs);
      });
    }, delayMs);
  };

  const tick = async () => {
    if (stopped) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let metrics;
    let detectedAgents;
    let labelOverrides;
    let hermesActivity = null;

    try {
      [metrics, detectedAgents, labelOverrides] = await Promise.all([
        sampler.sample(),
        detectLocalAgents().catch((err) => {
          console.warn(`[collector] Process scan failed: ${err?.message || err}`);
          return {};
        }),
        loadAgentLabels(config.labelsFile),
      ]);

      if (detectedAgents?.hermes?.running && !labelOverrides?.hermes?.state) {
        let hermesReadFailed = false;
        hermesActivity = await readHermesActivity({
          nowMs,
          onError: (err, context) => {
            hermesReadFailed = true;
            const warningKey = `${context?.stage || 'read'}:${context?.dbPath || ''}:${err?.code || err?.message || err}`;
            if (warningKey !== lastHermesActivityWarning) {
              lastHermesActivityWarning = warningKey;
              console.warn(
                `[collector] Hermes activity read failed (${err?.message || err}); falling back to idle status`,
              );
            }
          },
        }).catch(() => null);
        if (!hermesReadFailed) {
          lastHermesActivityWarning = '';
        }
      }
    } catch (err) {
      console.error(`[collector] Local sampling error: ${err?.message || err}`);
      scheduleNext(config.intervalMs);
      return;
    }

    const payload = buildSnapshotPayload({
      config,
      metrics,
      detectedAgents,
      labelOverrides,
      hermesActivity,
      nowIso,
    });

    activeController = new AbortController();
    const timeoutId = setTimeout(() => activeController.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(config.ingestUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.ingestToken}`,
        },
        body: JSON.stringify(payload),
        signal: activeController.signal,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        const summary = text.slice(0, 140).replace(/\s+/g, ' ');
        if (response.status === 401 || response.status === 403 || response.status === 400) {
          console.error(
            `[collector] Server rejected snapshot (${response.status}): ${summary || response.statusText}`,
          );
          consecutiveFailures = Math.min(consecutiveFailures + 1, 5);
        } else {
          consecutiveFailures += 1;
          console.warn(
            `[collector] Transient ingest failure (${response.status}): ${summary || response.statusText}`,
          );
        }
        const backoff = Math.min(
          MAX_BACKOFF_MS,
          config.intervalMs * Math.pow(2, Math.min(consecutiveFailures, 4)),
        );
        const jitter = Math.floor(Math.random() * 1500);
        scheduleNext(backoff + jitter);
        return;
      }

      if (consecutiveFailures > 0) {
        console.log('[collector] Reconnected and delivered snapshot successfully.');
      }
      consecutiveFailures = 0;
      scheduleNext(config.intervalMs);
    } catch (err) {
      if (stopped) return;
      consecutiveFailures += 1;
      const reason = err?.name === 'AbortError' ? 'request timed out' : err?.message || String(err);
      const backoff = Math.min(
        MAX_BACKOFF_MS,
        Math.max(config.intervalMs, 3000 * Math.pow(2, Math.min(consecutiveFailures, 5))),
      );
      const jitter = Math.floor(Math.random() * 1500);
      console.warn(
        `[collector] Failed to reach ${config.ingestUrl} (${reason}); retrying in ${Math.round((backoff + jitter) / 1000)}s`,
      );
      scheduleNext(backoff + jitter);
    } finally {
      clearTimeout(timeoutId);
      activeController = null;
    }
  };

  const shutdown = (signal) => {
    if (stopped) return;
    stopped = true;
    console.log(`[collector] Received ${signal}, stopping...`);
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await tick();
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  run().catch((err) => {
    console.error('[collector] Fatal error:', err?.message || err);
    process.exit(1);
  });
}
