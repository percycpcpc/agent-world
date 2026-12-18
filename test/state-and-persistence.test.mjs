import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { LIMITS } from '../server/constants.mjs';
import { StatePersistence } from '../server/persistence.mjs';
import { WorldStore } from '../server/state.mjs';

async function withTempDir(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-world-state-'));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('fresh install seeds demo world and never overwrites persisted live state', async () => {
  await withTempDir(async (dir) => {
    let fakeNow = Date.parse('2026-12-19T01:00:00.000Z');
    const persistence = new StatePersistence(dir);
    const store = new WorldStore({ persistence, staleThresholdMs: 80_000, now: () => fakeNow });

    const init1 = await store.init();
    assert.equal(init1.seeded, true);

    const demoSnap = store.getPublicSnapshot();
    assert.equal(demoSnap.source, 'demo');
    assert.equal(demoSnap.machines.length, 1);
    assert.equal(demoSnap.machines[0].name, 'Percy-Win');
    assert.equal(demoSnap.machines[0].agents.length, 5);
    assert.deepEqual(
      demoSnap.machines[0].agents.map((a) => a.kind),
      ['codex', 'agy', 'kimi', 'hermes', 'grokbot'],
    );
    assert.equal(demoSnap.machines[0].agents[4].name, 'Grok Bot');
    assert.equal(demoSnap.machines[0].agents[4].state, 'working');
    assert.equal(demoSnap.summary.agentsTotal, 5);
    assert.equal(demoSnap.summary.online, 5);
    assert.equal(demoSnap.summary.working, 2);
    assert.equal(demoSnap.summary.waiting, 1);
    assert.equal(demoSnap.summary.sleeping, 1);
    assert.equal(demoSnap.summary.idle, 1);

    // First authenticated live ingest transitions demo -> live and persists cleanly.
    fakeNow += 5_000;
    const ingestRes = await store.ingest({
      machine: {
        id: 'lab-node-1',
        name: 'Lab-Node-1',
        network: 'Tailscale',
        platform: 'linux',
        cpuPercent: 19.2,
        ramPercent: 42.1,
        ramUsedMb: 6898,
        ramTotalMb: 16384,
      },
      agents: [
        {
          kind: 'codex',
          name: 'Codex',
          state: 'working',
          task: 'Running integration suite',
          step: 'Checking SSE stream',
          startedAt: null,
          lastSeenAt: new Date(fakeNow).toISOString(),
        },
        {
          kind: 'kimi',
          name: 'Kimi',
          state: 'sleeping',
          task: 'Standby',
          step: '',
          startedAt: null,
          lastSeenAt: new Date(fakeNow).toISOString(),
        },
        {
          kind: 'grokbot',
          name: 'Grok Bot',
          state: 'idle',
          task: 'Grok Bot is running · no task reported',
          step: 'Background process only; task activity requires a local hook',
          startedAt: null,
          lastSeenAt: new Date(fakeNow).toISOString(),
        },
      ],
      activity: [],
    });
    assert.equal(ingestRes.ok, true);
    assert.equal(ingestRes.source, 'live');

    // Restarting with a new store instance must load persisted live state, NOT re-seed demo.
    const restarted = new WorldStore({
      persistence: new StatePersistence(dir),
      staleThresholdMs: 80_000,
      now: () => fakeNow + 10_000,
    });
    const init2 = await restarted.init();
    assert.equal(init2.seeded, false);

    const liveSnap = restarted.getPublicSnapshot();
    assert.equal(liveSnap.source, 'live');
    assert.equal(liveSnap.machines.length, 1);
    assert.equal(liveSnap.machines[0].id, 'lab-node-1');
    assert.deepEqual(
      liveSnap.machines[0].agents.map((a) => a.kind),
      ['codex', 'kimi', 'grokbot'],
    );
    assert.equal(liveSnap.machines[0].agents[2].name, 'Grok Bot');
  });
});

test('stale live heartbeat marks machine and agents offline and restores on fresh ingest', async () => {
  await withTempDir(async (dir) => {
    let fakeNow = Date.parse('2026-12-19T02:00:00.000Z');
    const store = new WorldStore({
      persistence: new StatePersistence(dir),
      staleThresholdMs: 80_000,
      now: () => fakeNow,
    });
    await store.init();

    await store.ingest({
      machine: {
        id: 'percy-win',
        name: 'Percy-Win',
        network: 'Home',
        platform: 'win32',
        cpuPercent: 25,
        ramPercent: 50,
        ramUsedMb: 16000,
        ramTotalMb: 32000,
      },
      agents: [
        {
          kind: 'codex',
          name: 'Codex',
          state: 'working',
          task: 'Building',
          step: 'Vite bundle',
          startedAt: null,
          lastSeenAt: new Date(fakeNow).toISOString(),
        },
        {
          kind: 'agy',
          name: 'Agy',
          state: 'waiting',
          task: 'Reviewing PR',
          step: 'Awaiting sign-off',
          startedAt: null,
          lastSeenAt: new Date(fakeNow).toISOString(),
        },
      ],
      activity: [],
    });

    // At +70s still fresh.
    fakeNow += 70_000;
    const checkFresh = await store.evaluateStaleness(fakeNow);
    assert.equal(checkFresh.changed, false);
    assert.equal(store.getPublicSnapshot().machines[0].online, true);

    // At +85s heartbeat is stale -> machine and agents transition to offline.
    fakeNow += 15_000;
    const checkStale = await store.evaluateStaleness(fakeNow);
    assert.equal(checkStale.changed, true);
    assert.deepEqual(checkStale.staleMachines, ['percy-win']);

    const offlineSnap = store.getPublicSnapshot();
    assert.equal(offlineSnap.machines[0].online, false);
    assert.equal(offlineSnap.summary.offline, 2);
    assert.equal(offlineSnap.summary.online, 0);
    assert.ok(offlineSnap.activity[0].message.includes('heartbeat timed out'));

    // Fresh ingest brings machine & agents back online.
    fakeNow += 10_000;
    await store.ingest({
      machine: {
        id: 'percy-win',
        name: 'Percy-Win',
        network: 'Home',
        platform: 'win32',
        cpuPercent: 18,
        ramPercent: 48,
        ramUsedMb: 15360,
        ramTotalMb: 32000,
      },
      agents: [
        {
          kind: 'codex',
          name: 'Codex',
          state: 'idle',
          task: 'Waiting for next prompt',
          step: '',
          startedAt: null,
          lastSeenAt: new Date(fakeNow).toISOString(),
        },
      ],
      activity: [],
    });

    const restoredSnap = store.getPublicSnapshot();
    assert.equal(restoredSnap.machines[0].online, true);
    assert.equal(restoredSnap.machines[0].agents.find((a) => a.kind === 'codex')?.state, 'idle');
    // Omitted previously-known agent remains offline.
    assert.equal(restoredSnap.machines[0].agents.find((a) => a.kind === 'agy')?.state, 'offline');
    assert.ok(restoredSnap.activity.some((e) => e.message.includes('back online')));
  });
});

test('activity feed stays bounded under heavy state transitions and corrupt state does not re-seed demo', async () => {
  await withTempDir(async (dir) => {
    let fakeNow = Date.parse('2026-12-19T03:00:00.000Z');
    const store = new WorldStore({
      persistence: new StatePersistence(dir),
      staleThresholdMs: 80_000,
      now: () => fakeNow,
    });
    await store.init();

    for (let i = 0; i < LIMITS.MAX_ACTIVITY_ENTRIES + 35; i += 1) {
      fakeNow += 1_000;
      await store.ingest({
        machine: {
          id: 'stress-host',
          name: 'Stress-Host',
          network: 'Local',
          platform: 'linux',
          cpuPercent: 10,
          ramPercent: 20,
          ramUsedMb: 2048,
          ramTotalMb: 10240,
        },
        agents: [
          {
            kind: 'hermes',
            name: 'Hermes',
            state: i % 2 === 0 ? 'working' : 'idle',
            task: `Cycle ${i}`,
            step: '',
            startedAt: null,
            lastSeenAt: new Date(fakeNow).toISOString(),
          },
        ],
        activity: [],
      });
    }

    const snap = store.getPublicSnapshot();
    assert.equal(snap.activity.length, LIMITS.MAX_ACTIVITY_ENTRIES);
    assert.equal(snap.machines[0].agents[0].recentActivity.length, LIMITS.MAX_AGENT_HISTORY);

    // Corrupt file on disk -> reload backs it up and stays in live mode (never demo).
    await fs.writeFile(path.join(dir, 'state.json'), '{not-valid-json', 'utf8');
    const recovered = new WorldStore({ persistence: new StatePersistence(dir) });
    const recoveryResult = await recovered.init();
    assert.equal(recoveryResult.seeded, false);
    assert.equal(recoveryResult.recoveredFromCorrupt, true);
    assert.equal(recovered.getPublicSnapshot().source, 'live');
  });
});
