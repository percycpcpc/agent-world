import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createAppServer } from '../server/app.mjs';
import { StatePersistence } from '../server/persistence.mjs';
import { WorldStore } from '../server/state.mjs';

async function startTestServer({ ingestToken = 'test-secret-token', dataDir, distDir }) {
  const store = new WorldStore({
    persistence: new StatePersistence(dataDir),
    staleThresholdMs: 80_000,
  });
  await store.init();
  const app = createAppServer({
    store,
    distDir,
    ingestToken,
    version: '0.1.0',
    buildMarker: 'test-build-1',
    heartbeatIntervalMs: 5_000,
    staleCheckIntervalMs: 5_000,
    maxBodyBytes: 4096,
  });

  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { app, baseUrl, store };
}

test('API endpoints enforce auth, 503 when unconfigured, size limits, SSE snapshots, and persistence', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-world-api-'));
  const dataDir = path.join(tmpRoot, 'data');
  const distDir = path.join(tmpRoot, 'dist');
  await fs.mkdir(path.join(distDir, 'assets'), { recursive: true });
  await fs.writeFile(path.join(distDir, 'index.html'), '<!doctype html><html><body>Agent World</body></html>', 'utf8');
  await fs.writeFile(path.join(distDir, 'assets', 'index-CmBqWSPH.js'), 'console.log("ok");', 'utf8');

  try {
    // 1. Server without INGEST_TOKEN must fail closed with 503.
    const unconfigured = await startTestServer({ ingestToken: '', dataDir, distDir });
    try {
      const res503 = await fetch(`${unconfigured.baseUrl}/api/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ machine: { id: 'm1', name: 'M1' }, agents: [] }),
      });
      assert.equal(res503.status, 503);
    } finally {
      await unconfigured.app.close();
    }

    // 2. Configured server tests.
    const { app, baseUrl } = await startTestServer({
      ingestToken: 'secret-verify-token',
      dataDir,
      distDir,
    });

    try {
      // Health + security headers
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
      const health = await healthRes.json();
      assert.equal(health.ok, true);
      assert.equal(health.build, 'test-build-1');
      assert.equal(health.source, 'demo');

      // Cache headers for HTML vs hashed assets
      const htmlRes = await fetch(`${baseUrl}/`);
      assert.equal(htmlRes.status, 200);
      assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');

      const assetRes = await fetch(`${baseUrl}/assets/index-CmBqWSPH.js`);
      assert.equal(assetRes.status, 200);
      assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');

      // Unknown API route returns JSON 404 (not HTML)
      const api404 = await fetch(`${baseUrl}/api/does-not-exist`);
      assert.equal(api404.status, 404);
      assert.match(api404.headers.get('content-type') || '', /application\/json/);

      // Unauthorized ingest -> 401
      const unauthRes = await fetch(`${baseUrl}/api/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer wrong-token',
        },
        body: JSON.stringify({ machine: { id: 'm1', name: 'M1' }, agents: [] }),
      });
      assert.equal(unauthRes.status, 401);

      // Oversized payload -> 413
      const hugePayload = JSON.stringify({
        machine: { id: 'm1', name: 'M1' },
        agents: [{ kind: 'codex', state: 'working', task: 'x'.repeat(6000) }],
      });
      const res413 = await fetch(`${baseUrl}/api/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer secret-verify-token',
        },
        body: hugePayload,
      });
      assert.equal(res413.status, 413);

      // SSE initial snapshot + live push + disconnect cleanup
      const sseAbort = new AbortController();
      const sseRes = await fetch(`${baseUrl}/api/stream`, { signal: sseAbort.signal });
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);

      const reader = sseRes.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';

      const readUntilMatch = async (needle) => {
        const deadline = Date.now() + 5_000;
        while (Date.now() < deadline) {
          if (sseBuffer.includes(needle)) return sseBuffer;
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
        }
        return sseBuffer;
      };

      const initialChunk = await readUntilMatch('"source":"demo"');
      assert.ok(initialChunk.includes('event: snapshot'));
      assert.ok(initialChunk.includes('"source":"demo"'));

      // Authorized ingest pushes live snapshot to SSE subscriber.
      const ingestRes = await fetch(`${baseUrl}/api/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer secret-verify-token',
        },
        body: JSON.stringify({
          machine: {
            id: 'percy-win',
            name: 'Percy-Win',
            network: 'Tailscale',
            platform: 'win32',
            cpuPercent: 31.4,
            ramUsedMb: 14336,
            ramTotalMb: 32768,
          },
          agents: [
            { kind: 'codex', state: 'working', task: 'Smoke verifying', step: 'POST /api/ingest' },
            { kind: 'agy', state: 'waiting', task: 'Checking prompt' },
            { kind: 'kimi', state: 'sleeping', task: 'Idle overnight' },
            { kind: 'hermes', state: 'error', task: 'Webhook timeout' },
            { kind: 'grokbot', state: 'idle', task: 'Grok Bot is running · no task reported' },
          ],
        }),
      });
      assert.equal(ingestRes.status, 200);
      const ingestJson = await ingestRes.json();
      assert.equal(ingestJson.ok, true);
      assert.equal(ingestJson.source, 'live');

      const liveChunk = await readUntilMatch('"source":"live"');
      assert.ok(liveChunk.includes('"Webhook timeout"'));

      // Disconnect SSE client and confirm server cleans it up.
      sseAbort.abort();
      await reader.cancel().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 60));
      assert.equal(app.getSseClientCount(), 0);

      // Verify state response contains zero secret tokens.
      const stateRes = await fetch(`${baseUrl}/api/state`);
      const stateText = await stateRes.text();
      assert.equal(stateText.includes('secret-verify-token'), false);
      const state = JSON.parse(stateText);
      assert.equal(state.source, 'live');
      assert.equal(state.summary.agentsTotal, 5);
      assert.equal(state.summary.error, 1);
      assert.equal(state.summary.working, 1);
      assert.equal(state.summary.idle, 1);
      const grokbot = state.machines[0].agents.find((a) => a.kind === 'grokbot');
      assert.equal(grokbot?.name, 'Grok Bot');
      assert.equal(grokbot?.state, 'idle');
    } finally {
      await app.close();
    }

    // 3. Restart against same DATA_DIR -> persisted live state survives restart.
    const restarted = await startTestServer({
      ingestToken: 'secret-verify-token',
      dataDir,
      distDir,
    });
    try {
      const stateRes = await fetch(`${restarted.baseUrl}/api/state`);
      const state = await stateRes.json();
      assert.equal(state.source, 'live');
      assert.equal(state.machines[0].name, 'Percy-Win');
      assert.equal(state.machines[0].agents.find((a) => a.kind === 'hermes')?.state, 'error');
      assert.equal(state.machines[0].agents.find((a) => a.kind === 'grokbot')?.name, 'Grok Bot');
    } finally {
      await restarted.app.close();
    }
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});
