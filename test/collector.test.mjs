import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSnapshotPayload } from '../collector/index.mjs';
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
  assert.equal(agy?.state, 'waiting');
  assert.equal(agy?.task, 'Awaiting deploy confirmation');
  assert.equal(kimi?.state, 'offline');
  assert.equal(hermes?.state, 'working');
  assert.match(hermes?.step || '', /Detected 1 local process/);
});
