import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from './server/app.mjs';
import { LIMITS } from './server/constants.mjs';
import { StatePersistence } from './server/persistence.mjs';
import { WorldStore } from './server/state.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readPackageVersion() {
  try {
    const pkgPath = path.join(__dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : '0.1.0';
  } catch {
    return '0.1.0';
  }
}

function parsePositiveInt(raw, fallback, min = 1) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min) {
    return fallback;
  }
  return Math.floor(num);
}

const port = parsePositiveInt(process.env.PORT, 3000, 1);
const host = process.env.HOST || '0.0.0.0';
const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
const distDir = process.env.DIST_DIR || path.join(__dirname, 'dist');
const ingestToken = (process.env.INGEST_TOKEN || '').trim();
const staleThresholdMs = parsePositiveInt(
  process.env.STALE_THRESHOLD_MS,
  LIMITS.DEFAULT_STALE_THRESHOLD_MS,
  5_000,
);
const version = readPackageVersion();
const buildMarker =
  process.env.BUILD_VERSION ||
  process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12) ||
  `v${version}-mvp`;

const persistence = new StatePersistence(dataDir);
const store = new WorldStore({ persistence, staleThresholdMs });

const initResult = await store.init();
if (initResult.seeded) {
  console.log(`[agent-world] Seeded initial demo world in ${path.resolve(dataDir)}`);
} else if (initResult.recoveredFromCorrupt) {
  console.warn(
    `[agent-world] Corrupt state file backed up to ${initResult.backupPath}; initialized empty live state`,
  );
} else {
  console.log(
    `[agent-world] Loaded persisted ${store.state.source} state from ${path.resolve(dataDir)}`,
  );
}

const app = createAppServer({
  store,
  distDir,
  ingestToken,
  version,
  buildMarker,
});

app.server.listen(port, host, () => {
  const ingestMode = ingestToken ? 'enabled (Bearer token configured)' : 'disabled (INGEST_TOKEN unset)';
  console.log(
    `[agent-world] Listening on http://${host}:${port} | version=${version} build=${buildMarker} | ingest=${ingestMode}`,
  );
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[agent-world] Received ${signal}, shutting down cleanly...`);
  try {
    await app.close();
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
