import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildSnapshotPayload } from '../collector/index.mjs';
import { loadAgentLabels } from '../collector/labels.mjs';
import { classifyProcess, detectAgentsFromProcessList } from '../collector/processes.mjs';

test('classifyProcess detects real agent processes and rejects self/false positives', () => {
  const selfPid = 4242;
  const excluded = new Set([selfPid]);

  // True positives across Windows & POSIX launchers
  assert.equal(
    classifyProcess({ pid: 100, name: 'codex.exe', commandLine: '"C:\\Tools\\codex.exe" --model gpt-5' }, excluded),
    'codex',
  );
  assert.equal(
    classifyProcess(
      { pid: 101, name: 'node.exe', commandLine: 'node.exe C:\\Users\\Percy\\AppData\\npm\\node_modules\\@openai\\codex\\bin\\codex.js' },
      excluded,
    ),
    'codex',
  );
  assert.equal(
    classifyProcess({ pid: 102, name: 'agy', commandLine: '/usr/local/bin/agy chat' }, excluded),
    'agy',
  );
  assert.equal(
    classifyProcess(
      { pid: 103, name: 'node', commandLine: 'node /opt/antigravity-cli/antigravity-cli.mjs' },
      excluded,
    ),
    'agy',
  );
  assert.equal(
    classifyProcess({ pid: 104, name: 'python3', commandLine: 'python3 -m kimi-cli --workspace .' }, excluded),
    'kimi',
  );
  assert.equal(
    classifyProcess(
      { pid: 105, name: 'node.exe', commandLine: 'node C:\\Users\\Percy\\hermes-agent\\index.mjs' },
      excluded,
    ),
    'hermes',
  );

  // Self-exclusion & false positives must return null
  assert.equal(
    classifyProcess({ pid: selfPid, name: 'codex.exe', commandLine: 'codex.exe' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 200, name: 'node.exe', commandLine: 'node C:\\Projects\\agent-world\\collector\\index.mjs' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 201, name: 'Code.exe', commandLine: '"C:\\Program Files\\VS Code\\Code.exe" .' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 202, name: 'node', commandLine: 'node /srv/legacy-service/server.js' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 203, name: 'python', commandLine: 'python skimming_worker.py' }, excluded),
    null,
  );
});

test('classifyProcess detects Hermes module launchers while preserving false-positive and self-exclusion guards', () => {
  const selfPid = 9001;
  const excluded = new Set([selfPid]);

  // Python and Node launcher invocations of Hermes modules
  assert.equal(
    classifyProcess(
      {
        pid: 5668,
        name: 'python.exe',
        commandLine:
          'C:\\Users\\Crimson\\AppData\\Local\\hermes\\tools\\python-3.14.9+20261021-win32-x64\\python.exe -m hermes_cli.main gateway run',
      },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5669, name: 'python', commandLine: 'python -m hermes_cli.main gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5670, name: 'python3', commandLine: 'python3 -m hermes.main gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5671, name: 'python.exe', commandLine: 'python.exe -mhermes_cli.main gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5672, name: 'uv.exe', commandLine: 'uv.exe run python -m hermes_cli.main gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5673, name: 'node.exe', commandLine: 'node.exe C:\\Users\\Percy\\hermes_cli\\main.mjs gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5674, name: 'node', commandLine: 'node /opt/hermes_cli/dist/main.js gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5675, name: 'node', commandLine: 'node /opt/hermes/hermes_cli.main.mjs' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5676, name: 'node.exe', commandLine: 'node.exe hermes_cli.main gateway run' },
      excluded,
    ),
    'hermes',
  );
  assert.equal(
    classifyProcess(
      { pid: 5677, name: 'node', commandLine: 'node --import=hermes_cli/main server.mjs' },
      excluded,
    ),
    'hermes',
  );

  // Self-exclusion & false-positive protections must remain intact
  assert.equal(
    classifyProcess(
      { pid: selfPid, name: 'python.exe', commandLine: 'python.exe -m hermes_cli.main gateway run' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      {
        pid: 6001,
        name: 'node.exe',
        commandLine: '"C:\\Users\\Crimson\\AppData\\Local\\hermes\\node\\node.exe" collector/index.mjs',
      },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      {
        pid: 6002,
        name: 'powershell.exe',
        commandLine:
          '"powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "C:\\Users\\Crimson\\AppData\\Local\\hermes\\agent-world-collector\\run-collector.ps1"',
      },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      {
        pid: 6003,
        name: 'python.exe',
        commandLine: 'python.exe -m hermes_cli.main --env AGENT_WORLD_URL=http://localhost:3000',
      },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6004, name: 'python.exe', commandLine: 'python.exe -m not_hermes_cli.main' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6005, name: 'python.exe', commandLine: 'python.exe -m hermes_tools.sync' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      {
        pid: 6006,
        name: 'python.exe',
        commandLine: 'python.exe C:\\Users\\Crimson\\AppData\\Local\\hermes\\tools\\helper.py',
      },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6007, name: 'python.exe', commandLine: 'python.exe read_logs.py hermes.log' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6008, name: 'node.exe', commandLine: 'node.exe server.js --config hermes_cli.json' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6009, name: 'node', commandLine: 'node /srv/hermes-docs/server.js' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6010, name: 'node.exe', commandLine: 'node.exe --test C:\\Users\\Percy\\hermes_cli\\tests\\main.test.mjs' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 6011, name: 'python.exe', commandLine: 'python.exe -c "print(\'hermes_cli.main\')"' },
      excluded,
    ),
    null,
  );

  // End-to-end process list detection reports hermes.running=true only for real Hermes process
  const detected = detectAgentsFromProcessList(
    [
      {
        pid: 5668,
        name: 'python.exe',
        commandLine: 'python.exe -m hermes_cli.main gateway run',
      },
      {
        pid: 6001,
        name: 'node.exe',
        commandLine: '"C:\\Users\\Crimson\\AppData\\Local\\hermes\\node\\node.exe" collector/index.mjs',
      },
      {
        pid: 6007,
        name: 'python.exe',
        commandLine: 'python.exe read_logs.py hermes.log',
      },
    ],
    excluded,
  );
  assert.equal(detected.hermes.running, true);
  assert.deepEqual(detected.hermes.pids, [5668]);
});

test('buildSnapshotPayload combines process detection and optional label overrides', () => {
  const detectedAgents = detectAgentsFromProcessList([
    { pid: 10, name: 'codex.exe', commandLine: 'codex.exe run' },
    { pid: 11, name: 'hermes', commandLine: '/usr/bin/hermes daemon' },
  ]);

  const payload = buildSnapshotPayload({
    config: {
      machineId: 'percy-win',
      machineName: 'Percy-Win',
      networkName: 'Tailscale · Home',
    },
    metrics: {
      cpuPercent: 22.5,
      ramPercent: 51.0,
      ramUsedMb: 16384,
      ramTotalMb: 32768,
    },
    detectedAgents,
    labelOverrides: {
      codex: {
        state: 'working',
        task: 'Auditing API validation',
        step: 'Running node:test',
      },
      agy: {
        state: 'waiting',
        task: 'Awaiting deploy confirmation',
      },
    },
    nowIso: '2026-12-19T01:05:00.000Z',
  });

  assert.equal(payload.machine.id, 'percy-win');
  assert.equal(payload.agents.length, 4);

  const codex = payload.agents.find((a) => a.kind === 'codex');
  const agy = payload.agents.find((a) => a.kind === 'agy');
  const kimi = payload.agents.find((a) => a.kind === 'kimi');
  const hermes = payload.agents.find((a) => a.kind === 'hermes');

  assert.equal(codex?.state, 'working');
  assert.equal(codex?.task, 'Auditing API validation');
  assert.equal(codex?.step, 'Running node:test');
  assert.equal(agy?.state, 'waiting');
  assert.equal(agy?.task, 'Awaiting deploy confirmation');
  assert.equal(agy?.step, 'Reported via local labels file');
  assert.equal(kimi?.state, 'offline');
  assert.equal(kimi?.task, 'Kimi is not running on this machine');
  assert.equal(kimi?.step, 'No local process detected');
  assert.equal(hermes?.state, 'idle');
  assert.notEqual(hermes?.state, 'working');
  assert.equal(hermes?.task, 'Hermes is running · no task reported');
  assert.equal(hermes?.step, 'Background process only; task activity requires a local hook');
});

test('buildSnapshotPayload reports process-only detection as idle, absent process as offline, and allows explicit task hooks to report working', async () => {
  const baseConfig = {
    machineId: 'percy-win',
    machineName: 'Percy-Win',
    networkName: 'Tailscale · Home',
  };
  const baseMetrics = {
    cpuPercent: 18.0,
    ramPercent: 44.0,
    ramUsedMb: 14336,
    ramTotalMb: 32768,
  };
  const nowIso = '2026-12-19T01:45:00.000Z';

  // 1. Process detection alone (e.g., always-on Codex desktop app-server) yields idle, never working.
  const processOnlyDetected = detectAgentsFromProcessList([
    { pid: 2010, name: 'codex.exe', commandLine: 'codex.exe app-server' },
  ]);
  const processOnlyPayload = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: processOnlyDetected,
    labelOverrides: {},
    nowIso,
  });

  const codexIdle = processOnlyPayload.agents.find((a) => a.kind === 'codex');
  const agyOffline = processOnlyPayload.agents.find((a) => a.kind === 'agy');
  const kimiOffline = processOnlyPayload.agents.find((a) => a.kind === 'kimi');
  const hermesOffline = processOnlyPayload.agents.find((a) => a.kind === 'hermes');

  assert.equal(codexIdle?.state, 'idle');
  assert.notEqual(codexIdle?.state, 'working');
  assert.equal(codexIdle?.task, 'Codex is running · no task reported');
  assert.equal(codexIdle?.step, 'Background process only; task activity requires a local hook');

  assert.equal(agyOffline?.state, 'offline');
  assert.equal(agyOffline?.task, 'Agy is not running on this machine');
  assert.equal(agyOffline?.step, 'No local process detected');

  assert.equal(kimiOffline?.state, 'offline');
  assert.equal(kimiOffline?.task, 'Kimi is not running on this machine');
  assert.equal(kimiOffline?.step, 'No local process detected');

  assert.equal(hermesOffline?.state, 'offline');
  assert.equal(hermesOffline?.task, 'Hermes is not running on this machine');
  assert.equal(hermesOffline?.step, 'No local process detected');

  // 2. An explicit local hook (labels JSON) can still report working, while overrides without state stay idle.
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-world-labels-'));
  try {
    const labelsPath = path.join(tmpDir, 'agent-labels.json');
    await fs.writeFile(
      labelsPath,
      JSON.stringify({
        codex: {
          state: 'working',
          task: 'Fixing status reporting',
          step: 'Running collector tests',
        },
        hermes: {
          state: 'working',
          task: 'Processing gateway events',
        },
        agy: {
          name: 'Agy CLI',
        },
      }),
      'utf8',
    );

    const loadedOverrides = await loadAgentLabels(labelsPath);
    const detectedWithMultiple = detectAgentsFromProcessList([
      { pid: 2010, name: 'codex.exe', commandLine: 'codex.exe app-server' },
      { pid: 2011, name: 'agy', commandLine: '/usr/local/bin/agy' },
      { pid: 2012, name: 'python.exe', commandLine: 'python.exe -m hermes_cli.main gateway run' },
    ]);

    const hookedPayload = buildSnapshotPayload({
      config: baseConfig,
      metrics: baseMetrics,
      detectedAgents: detectedWithMultiple,
      labelOverrides: loadedOverrides,
      nowIso,
    });

    const codexWorking = hookedPayload.agents.find((a) => a.kind === 'codex');
    const hermesWorking = hookedPayload.agents.find((a) => a.kind === 'hermes');
    const agyNamedIdle = hookedPayload.agents.find((a) => a.kind === 'agy');
    const kimiStillOffline = hookedPayload.agents.find((a) => a.kind === 'kimi');

    assert.equal(codexWorking?.state, 'working');
    assert.equal(codexWorking?.task, 'Fixing status reporting');
    assert.equal(codexWorking?.step, 'Running collector tests');

    assert.equal(hermesWorking?.state, 'working');
    assert.equal(hermesWorking?.task, 'Processing gateway events');
    assert.equal(hermesWorking?.step, 'Reported via local labels file');

    assert.equal(agyNamedIdle?.name, 'Agy CLI');
    assert.equal(agyNamedIdle?.state, 'idle');
    assert.equal(agyNamedIdle?.task, 'Agy CLI is running · no task reported');
    assert.equal(agyNamedIdle?.step, 'Background process only; task activity requires a local hook');

    assert.equal(kimiStillOffline?.state, 'offline');
    assert.equal(kimiStillOffline?.task, 'Kimi is not running on this machine');
    assert.equal(kimiStillOffline?.step, 'No local process detected');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
