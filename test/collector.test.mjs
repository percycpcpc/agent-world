import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  getHermesDbCandidates,
  normalizeHermesActivityDescription,
  readHermesActivity,
  summarizeHermesActivityRows,
} from '../collector/hermes-activity.mjs';
import { buildSnapshotPayload } from '../collector/index.mjs';
import { loadAgentLabels } from '../collector/labels.mjs';
import { classifyProcess, detectAgentsFromProcessList } from '../collector/processes.mjs';
import { validateIngestPayload } from '../server/validation.mjs';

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
  assert.equal(payload.agents.length, 5);

  const codex = payload.agents.find((a) => a.kind === 'codex');
  const agy = payload.agents.find((a) => a.kind === 'agy');
  const kimi = payload.agents.find((a) => a.kind === 'kimi');
  const hermes = payload.agents.find((a) => a.kind === 'hermes');
  const grokbot = payload.agents.find((a) => a.kind === 'grokbot');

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
  assert.equal(grokbot?.name, 'Grok Bot');
  assert.equal(grokbot?.state, 'offline');
  assert.equal(grokbot?.task, 'Grok Bot is not running on this machine');
  assert.equal(grokbot?.step, 'No local process detected');
});

test('classifyProcess detects Grok Bot desktop app, grokbot CLI, and gbot CLI while rejecting false positives', () => {
  const selfPid = 9999;
  const excluded = new Set([selfPid]);

  // 1. Windows desktop app named 'Grok Bot.exe' (main process + Electron subprocesses)
  assert.equal(
    classifyProcess(
      {
        pid: 7001,
        name: 'Grok Bot.exe',
        commandLine: '"C:\\Users\\Crimson\\AppData\\Local\\Programs\\Grok Bot\\Grok Bot.exe"',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7002,
        name: 'Grok Bot.exe',
        commandLine:
          '"C:\\Users\\Crimson\\AppData\\Local\\Programs\\Grok Bot\\Grok Bot.exe" --type=renderer --lang=en-US',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7003,
        name: 'Grok Bot.exe',
        commandLine:
          '"C:\\Program Files\\Grok Bot\\Grok Bot.exe" --type=utility --utility-sub-type=network.mojom.NetworkService',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      { pid: 7004, name: 'Grok Bot.exe', commandLine: '' },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7005,
        name: '',
        commandLine: 'C:\\Program Files\\Grok Bot\\Grok Bot.exe --type=gpu-process',
      },
      excluded,
    ),
    'grokbot',
  );

  // 2. 'grokbot' CLI including node .../node_modules/grokbot-cli-mcp/dist/cli.js
  assert.equal(
    classifyProcess(
      { pid: 7010, name: 'grokbot.exe', commandLine: 'grokbot.exe chat' },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      { pid: 7011, name: 'grokbot', commandLine: '/usr/local/bin/grokbot --mcp' },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7012,
        name: 'node.exe',
        commandLine:
          'node.exe "C:\\Users\\Crimson\\AppData\\Roaming\\npm\\node_modules\\grokbot-cli-mcp\\dist\\cli.js"',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7013,
        name: 'node',
        commandLine: 'node /usr/local/lib/node_modules/grokbot-cli-mcp/dist/cli.js --stdio',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7014,
        name: 'node',
        commandLine:
          'node --max-old-space-size=4096 /Users/dev/.npm/_npx/1234/node_modules/grokbot-cli-mcp/dist/cli.js',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7015,
        name: 'cmd.exe',
        commandLine: 'cmd.exe /d /s /c "C:\\Users\\Crimson\\AppData\\Roaming\\npm\\grokbot.cmd" status',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7016,
        name: 'powershell.exe',
        commandLine:
          'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\\Users\\Crimson\\AppData\\Roaming\\npm\\grokbot.ps1"',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      { pid: 7017, name: 'npx.cmd', commandLine: 'npx.cmd --yes grokbot-cli-mcp' },
      excluded,
    ),
    'grokbot',
  );

  // 3. 'gbot' CLI
  assert.equal(
    classifyProcess(
      { pid: 7020, name: 'gbot', commandLine: '/usr/local/bin/gbot ask "hello"' },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      { pid: 7021, name: 'gbot.exe', commandLine: '"C:\\Tools\\gbot.exe" --version' },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7022,
        name: 'cmd.exe',
        commandLine: 'cmd.exe /c "C:\\Users\\Crimson\\AppData\\Roaming\\npm\\gbot.cmd" chat',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7023,
        name: 'node',
        commandLine: 'node /usr/local/lib/node_modules/gbot/dist/cli.js',
      },
      excluded,
    ),
    'grokbot',
  );
  assert.equal(
    classifyProcess(
      { pid: 7024, name: 'bash', commandLine: 'bash -c "gbot --stdio"' },
      excluded,
    ),
    'grokbot',
  );

  // 4. Self-exclusion & false positives must return null
  assert.equal(
    classifyProcess(
      { pid: selfPid, name: 'Grok Bot.exe', commandLine: '"C:\\Program Files\\Grok Bot\\Grok Bot.exe"' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7100,
        name: 'node.exe',
        commandLine:
          'node.exe /opt/grokbot-cli-mcp/dist/cli.js --env AGENT_WORLD_URL=http://localhost:3000',
      },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 7101, name: 'grok.exe', commandLine: 'grok.exe --pattern nginx' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 7102, name: 'ngrok.exe', commandLine: 'ngrok.exe http 3000' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 7103, name: 'mygrokbot.exe', commandLine: 'mygrokbot.exe' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 7104, name: 'gbot2.exe', commandLine: 'gbot2.exe' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess({ pid: 7105, name: 'bigbot.exe', commandLine: 'bigbot.exe run' }, excluded),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7106, name: 'Grok Bot Setup.exe', commandLine: '"C:\\Downloads\\Grok Bot Setup.exe"' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7107, name: 'Code.exe', commandLine: '"C:\\Program Files\\VS Code\\Code.exe" C:\\Projects\\grokbot-cli-mcp' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7108, name: 'notepad.exe', commandLine: 'notepad.exe "Grok Bot.exe.txt"' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      {
        pid: 7109,
        name: '',
        commandLine: 'C:\\Windows\\notepad.exe C:\\Program Files\\Grok Bot\\Grok Bot.exe',
      },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7110, name: 'node.exe', commandLine: 'node.exe server.js --config grokbot.json' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7111, name: 'python.exe', commandLine: 'python.exe read_logs.py gbot.log' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7112, name: 'node.exe', commandLine: 'node.exe scripts/check.js gbot' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7113, name: 'python.exe', commandLine: 'python.exe helper.py grokbot' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7114, name: 'node.exe', commandLine: 'node.exe --test C:\\Projects\\grokbot-cli-mcp\\tests\\cli.test.mjs' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7115, name: 'node', commandLine: 'node /opt/grokbot-cli-mcp/docs/build.js' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7116, name: 'node', commandLine: 'node /opt/grokbot-cli-mcp/grokbot.config.js' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7117, name: 'node', commandLine: 'node /srv/grokbot-docs/server.js' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7118, name: 'node.exe', commandLine: 'node.exe -e "console.log(\'gbot\')"' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7119, name: 'python.exe', commandLine: 'python.exe -c "print(\'grokbot\')"' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7120, name: 'cmd.exe', commandLine: 'cmd.exe /c echo grokbot' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7121, name: 'powershell.exe', commandLine: 'powershell.exe -NoProfile -Command Get-Process gbot' },
      excluded,
    ),
    null,
  );
  assert.equal(
    classifyProcess(
      { pid: 7122, name: 'powershell.exe', commandLine: 'powershell.exe -NoProfile -Command "Get-Process gbot"' },
      excluded,
    ),
    null,
  );

  // End-to-end process list counts Grok Bot desktop Electron processes and ignores false positives
  const detected = detectAgentsFromProcessList(
    [
      {
        pid: 7001,
        name: 'Grok Bot.exe',
        commandLine: '"C:\\Users\\Crimson\\AppData\\Local\\Programs\\Grok Bot\\Grok Bot.exe"',
      },
      {
        pid: 7002,
        name: 'Grok Bot.exe',
        commandLine: '"C:\\Users\\Crimson\\AppData\\Local\\Programs\\Grok Bot\\Grok Bot.exe" --type=renderer',
      },
      {
        pid: 7112,
        name: 'node.exe',
        commandLine: 'node.exe scripts/check.js gbot',
      },
      {
        pid: 7121,
        name: 'powershell.exe',
        commandLine: 'powershell.exe -NoProfile -Command Get-Process gbot',
      },
    ],
    excluded,
  );
  assert.equal(detected.grokbot.running, true);
  assert.deepEqual(detected.grokbot.pids, [7001, 7002]);
});

test('buildSnapshotPayload reports Grok Bot idle on process-only detection, offline when absent, and honors label overrides', async () => {
  const baseConfig = {
    machineId: 'percy-win',
    machineName: 'Percy-Win',
    networkName: 'Tailscale · Home',
  };
  const baseMetrics = {
    cpuPercent: 19.5,
    ramPercent: 52.0,
    ramUsedMb: 17039,
    ramTotalMb: 32768,
  };
  const nowIso = '2026-12-19T02:20:00.000Z';

  // Process-only detection (CLI or Electron app) -> idle with exact message
  const detectedGrokbot = detectAgentsFromProcessList([
    {
      pid: 8001,
      name: 'node.exe',
      commandLine: 'node.exe C:\\Users\\Crimson\\AppData\\Roaming\\npm\\node_modules\\grokbot-cli-mcp\\dist\\cli.js',
    },
  ]);
  const idlePayload = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedGrokbot,
    labelOverrides: {},
    nowIso,
  });
  const grokbotIdle = idlePayload.agents.find((a) => a.kind === 'grokbot');
  assert.equal(grokbotIdle?.name, 'Grok Bot');
  assert.equal(grokbotIdle?.state, 'idle');
  assert.equal(grokbotIdle?.task, 'Grok Bot is running · no task reported');
  assert.equal(grokbotIdle?.step, 'Background process only; task activity requires a local hook');
  assert.equal(validateIngestPayload(idlePayload).ok, true);

  // Absent process -> offline
  const offlinePayload = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectAgentsFromProcessList([]),
    labelOverrides: {},
    nowIso,
  });
  const grokbotOffline = offlinePayload.agents.find((a) => a.kind === 'grokbot');
  assert.equal(grokbotOffline?.name, 'Grok Bot');
  assert.equal(grokbotOffline?.state, 'offline');
  assert.equal(grokbotOffline?.task, 'Grok Bot is not running on this machine');
  assert.equal(grokbotOffline?.step, 'No local process detected');

  // Explicit labels file override works for grokbot while preserving Hermes working activity
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-world-grokbot-labels-'));
  try {
    const labelsPath = path.join(tmpDir, 'agent-labels.json');
    await fs.writeFile(
      labelsPath,
      JSON.stringify({
        grokbot: {
          state: 'working',
          task: 'Running MCP schema audit',
          step: 'Streaming grokbot-cli-mcp output',
        },
      }),
      'utf8',
    );
    const loadedOverrides = await loadAgentLabels(labelsPath);
    const nowSec = Math.floor(Date.parse(nowIso) / 1000);
    const hermesActivity = summarizeHermesActivityRows(
      [
        {
          conversation_id: 'hermes-turn-1',
          acquired_at: nowSec - 20,
          expires_at: nowSec + 180,
          title: 'Coordinate Grok Bot rollout',
          last_activity_description: 'tool running: node test',
        },
      ],
      { nowMs: Date.parse(nowIso) },
    );
    const detectedBoth = detectAgentsFromProcessList([
      { pid: 8002, name: 'Grok Bot.exe', commandLine: '"C:\\Program Files\\Grok Bot\\Grok Bot.exe"' },
      { pid: 8003, name: 'python.exe', commandLine: 'python.exe -m hermes_cli.main gateway run' },
    ]);

    const combinedPayload = buildSnapshotPayload({
      config: baseConfig,
      metrics: baseMetrics,
      detectedAgents: detectedBoth,
      labelOverrides: loadedOverrides,
      hermesActivity,
      nowIso,
    });
    const grokbotWorking = combinedPayload.agents.find((a) => a.kind === 'grokbot');
    const hermesWorking = combinedPayload.agents.find((a) => a.kind === 'hermes');
    assert.equal(grokbotWorking?.name, 'Grok Bot');
    assert.equal(grokbotWorking?.state, 'working');
    assert.equal(grokbotWorking?.task, 'Running MCP schema audit');
    assert.equal(grokbotWorking?.step, 'Streaming grokbot-cli-mcp output');
    assert.equal(hermesWorking?.state, 'working');
    assert.equal(hermesWorking?.task, 'Coordinate Grok Bot rollout');
    assert.equal(hermesWorking?.step, '1 active turn · tool running: node test');
    assert.equal(validateIngestPayload(combinedPayload).ok, true);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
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

function createTempHermesDb(dbPath, { sessions = [], leases = [] } = {}) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        title TEXT,
        display_name TEXT,
        last_activity_description TEXT,
        last_activity_at REAL,
        started_at REAL NOT NULL
      );
      CREATE TABLE session_turn_leases (
        conversation_id TEXT PRIMARY KEY,
        holder TEXT NOT NULL,
        acquired_at REAL NOT NULL,
        expires_at REAL NOT NULL
      );
      CREATE INDEX idx_session_turn_leases_expires ON session_turn_leases(expires_at);
    `);

    const insertSession = db.prepare(`
      INSERT INTO sessions (id, title, display_name, last_activity_description, last_activity_at, started_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const session of sessions) {
      insertSession.run(
        session.id,
        session.title ?? null,
        session.display_name ?? null,
        session.last_activity_description ?? null,
        session.last_activity_at ?? null,
        session.started_at,
      );
    }

    const insertLease = db.prepare(`
      INSERT INTO session_turn_leases (conversation_id, holder, acquired_at, expires_at)
      VALUES (?, ?, ?, ?)
    `);
    for (const lease of leases) {
      insertLease.run(lease.conversation_id, lease.holder, lease.acquired_at, lease.expires_at);
    }
  } finally {
    db.close();
  }
}

test('readHermesActivity reads unexpired leases from SQLite DB, ignores expired leases, and reports single/multiple/idle states', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-world-hermes-db-'));
  try {
    const dbPath = path.join(tmpDir, 'state.db');
    const baseSec = 1797617000;

    createTempHermesDb(dbPath, {
      sessions: [
        {
          id: '20261219_015700_d8b443bf',
          title: 'Install Grokbot and login with Google',
          display_name: 'Discord / #dev / install grokbot',
          last_activity_description: 'terminal command running (10s elapsed)',
          last_activity_at: baseSec + 100,
          started_at: baseSec - 400,
        },
        {
          id: '20261217_194535_70a863f2',
          title: 'Visualize distributed AI agent status',
          display_name: 'Discord / #talk / visualize status',
          last_activity_description: 'receiving stream response',
          last_activity_at: baseSec + 120,
          started_at: baseSec - 10000,
        },
        {
          id: '20261217_120000_expired01',
          title: 'Stale expired task',
          display_name: 'Discord / #old / stale',
          last_activity_description: 'tool running: bash',
          last_activity_at: baseSec - 200,
          started_at: baseSec - 500,
        },
        {
          id: '20261217_120500_boundary',
          title: 'Exact boundary expired task',
          display_name: 'Discord / #old / boundary',
          last_activity_description: 'tool running: read',
          last_activity_at: baseSec,
          started_at: baseSec - 300,
        },
      ],
      leases: [
        {
          conversation_id: '20261219_015700_d8b443bf',
          holder: 'pid=5668:turn=1',
          acquired_at: baseSec + 20,
          expires_at: baseSec + 600,
        },
        {
          conversation_id: '20261217_194535_70a863f2',
          holder: 'pid=5668:turn=2',
          acquired_at: baseSec + 90,
          expires_at: baseSec + 300,
        },
        {
          conversation_id: '20261217_120000_expired01',
          holder: 'pid=5668:turn=old',
          acquired_at: baseSec - 100,
          expires_at: baseSec - 5,
        },
        {
          conversation_id: '20261217_120500_boundary',
          holder: 'pid=5668:turn=boundary',
          acquired_at: baseSec - 50,
          expires_at: baseSec + 150,
        },
      ],
    });

    const baseConfig = {
      machineId: 'percy-win',
      machineName: 'Percy-Win',
      networkName: 'Tailscale · Home',
    };
    const baseMetrics = {
      cpuPercent: 14.5,
      ramPercent: 48.2,
      ramUsedMb: 15800,
      ramTotalMb: 32768,
    };
    const detectedHermes = detectAgentsFromProcessList([
      { pid: 5668, name: 'python.exe', commandLine: 'python.exe -m hermes_cli.main gateway run' },
    ]);

    // 1. Two active turns (boundary lease at expires_at === nowSec is excluded as expired).
    const nowMultiMs = (baseSec + 150) * 1000;
    const multiActivity = await readHermesActivity({ dbPath, nowMs: nowMultiMs });
    assert.equal(multiActivity.activeCount, 2);
    assert.equal(multiActivity.primaryTitle, 'Visualize distributed AI agent status');
    assert.equal(multiActivity.primaryActivity, 'receiving stream response');
    assert.deepEqual(multiActivity.titles, [
      'Visualize distributed AI agent status',
      'Install Grokbot and login with Google',
    ]);
    assert.deepEqual(multiActivity.activities, [
      'receiving stream response',
      'terminal command running',
    ]);
    assert.equal(multiActivity.acquiredAt, new Date((baseSec + 90) * 1000).toISOString());

    const multiPayload = buildSnapshotPayload({
      config: baseConfig,
      metrics: baseMetrics,
      detectedAgents: detectedHermes,
      labelOverrides: {},
      hermesActivity: multiActivity,
      nowIso: new Date(nowMultiMs).toISOString(),
    });
    const hermesMulti = multiPayload.agents.find((a) => a.kind === 'hermes');
    assert.equal(hermesMulti?.state, 'working');
    assert.equal(hermesMulti?.task, 'Visualize distributed AI agent status (+1 more)');
    assert.equal(hermesMulti?.step, '2 active turns · receiving stream response');
    assert.equal(hermesMulti?.startedAt, new Date((baseSec + 90) * 1000).toISOString());
    assert.equal(validateIngestPayload(multiPayload).ok, true);

    // 2. Single remaining active turn after the newer lease expires.
    const nowSingleMs = (baseSec + 400) * 1000;
    const singleActivity = await readHermesActivity({ dbPath, nowMs: nowSingleMs });
    assert.equal(singleActivity.activeCount, 1);
    assert.equal(singleActivity.primaryTitle, 'Install Grokbot and login with Google');
    assert.equal(singleActivity.primaryActivity, 'terminal command running');
    assert.equal(singleActivity.acquiredAt, new Date((baseSec + 20) * 1000).toISOString());

    const singlePayload = buildSnapshotPayload({
      config: baseConfig,
      metrics: baseMetrics,
      detectedAgents: detectedHermes,
      labelOverrides: {},
      hermesActivity: singleActivity,
      nowIso: new Date(nowSingleMs).toISOString(),
    });
    const hermesSingle = singlePayload.agents.find((a) => a.kind === 'hermes');
    assert.equal(hermesSingle?.state, 'working');
    assert.equal(hermesSingle?.task, 'Install Grokbot and login with Google');
    assert.equal(hermesSingle?.step, '1 active turn · terminal command running');
    assert.equal(hermesSingle?.startedAt, new Date((baseSec + 20) * 1000).toISOString());
    assert.equal(validateIngestPayload(singlePayload).ok, true);

    // 3. No active turns once all leases expire -> preserves explicit idle behavior.
    const nowIdleMs = (baseSec + 700) * 1000;
    const idleActivity = await readHermesActivity({ dbPath, nowMs: nowIdleMs });
    assert.equal(idleActivity.activeCount, 0);
    assert.equal(idleActivity.acquiredAt, null);
    assert.deepEqual(idleActivity.titles, []);
    assert.deepEqual(idleActivity.activities, []);

    const idlePayload = buildSnapshotPayload({
      config: baseConfig,
      metrics: baseMetrics,
      detectedAgents: detectedHermes,
      labelOverrides: {},
      hermesActivity: idleActivity,
      nowIso: new Date(nowIdleMs).toISOString(),
    });
    const hermesIdle = idlePayload.agents.find((a) => a.kind === 'hermes');
    assert.equal(hermesIdle?.state, 'idle');
    assert.equal(hermesIdle?.task, 'Hermes is running · no task reported');
    assert.equal(hermesIdle?.step, 'Background process only; task activity requires a local hook');
    assert.equal(hermesIdle?.startedAt, undefined);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('readHermesActivity resolves HERMES_HOME, LOCALAPPDATA, and ~/.hermes in order and falls back safely on missing, corrupt, or unsupported DB', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-world-hermes-paths-'));
  try {
    const hermesHomeDir = path.join(tmpDir, 'custom-hermes');
    const localAppDataDir = path.join(tmpDir, 'localappdata');
    const localAppHermesDir = path.join(localAppDataDir, 'hermes');
    const homeDir = path.join(tmpDir, 'home');
    const dotHermesDir = path.join(homeDir, '.hermes');
    const emptyHomeDir = path.join(tmpDir, 'empty-home');

    await Promise.all([
      fs.mkdir(hermesHomeDir, { recursive: true }),
      fs.mkdir(localAppHermesDir, { recursive: true }),
      fs.mkdir(dotHermesDir, { recursive: true }),
      fs.mkdir(emptyHomeDir, { recursive: true }),
    ]);

    const nowSec = 1797620000;
    const nowMs = nowSec * 1000;

    createTempHermesDb(path.join(hermesHomeDir, 'state.db'), {
      sessions: [
        {
          id: 'from-hermes-home',
          title: 'From HERMES_HOME',
          last_activity_description: 'tool running: search',
          started_at: nowSec - 60,
        },
      ],
      leases: [
        {
          conversation_id: 'from-hermes-home',
          holder: 'pid=1',
          acquired_at: nowSec - 10,
          expires_at: nowSec + 120,
        },
      ],
    });

    createTempHermesDb(path.join(localAppHermesDir, 'state.db'), {
      sessions: [
        {
          id: 'from-localappdata',
          title: 'From LOCALAPPDATA',
          last_activity_description: 'receiving stream response',
          started_at: nowSec - 60,
        },
      ],
      leases: [
        {
          conversation_id: 'from-localappdata',
          holder: 'pid=2',
          acquired_at: nowSec - 10,
          expires_at: nowSec + 120,
        },
      ],
    });

    createTempHermesDb(path.join(dotHermesDir, 'state.db'), {
      sessions: [
        {
          id: 'from-dot-hermes',
          title: 'From ~/.hermes',
          last_activity_description: 'tool running: git',
          started_at: nowSec - 60,
        },
      ],
      leases: [
        {
          conversation_id: 'from-dot-hermes',
          holder: 'pid=3',
          acquired_at: nowSec - 10,
          expires_at: nowSec + 120,
        },
      ],
    });

    const candidates = getHermesDbCandidates({
      env: { HERMES_HOME: hermesHomeDir, LOCALAPPDATA: localAppDataDir },
      homeDir,
    });
    assert.deepEqual(candidates, [
      path.join(hermesHomeDir, 'state.db'),
      path.join(localAppHermesDir, 'state.db'),
      path.join(dotHermesDir, 'state.db'),
    ]);

    // Priority 1: HERMES_HOME/state.db
    const fromHermesHome = await readHermesActivity({
      env: { HERMES_HOME: hermesHomeDir, LOCALAPPDATA: localAppDataDir },
      homeDir,
      nowMs,
    });
    assert.equal(fromHermesHome.activeCount, 1);
    assert.equal(fromHermesHome.primaryTitle, 'From HERMES_HOME');

    // Priority 2: LOCALAPPDATA/hermes/state.db
    const fromLocalAppData = await readHermesActivity({
      env: { LOCALAPPDATA: localAppDataDir },
      homeDir,
      nowMs,
    });
    assert.equal(fromLocalAppData.activeCount, 1);
    assert.equal(fromLocalAppData.primaryTitle, 'From LOCALAPPDATA');

    // Priority 3: ~/.hermes/state.db
    const fromDotHermes = await readHermesActivity({
      env: {},
      homeDir,
      nowMs,
    });
    assert.equal(fromDotHermes.activeCount, 1);
    assert.equal(fromDotHermes.primaryTitle, 'From ~/.hermes');

    // Missing DB fallback returns empty activity without throwing.
    const missingActivity = await readHermesActivity({
      env: {},
      homeDir: emptyHomeDir,
      nowMs,
    });
    assert.equal(missingActivity.activeCount, 0);
    assert.equal(missingActivity.dbPath, null);

    // Corrupt DB fallback returns empty activity safely and releases file handle.
    const corruptPath = path.join(tmpDir, 'corrupt-state.db');
    await fs.writeFile(corruptPath, 'definitely not a valid sqlite database', 'utf8');
    let corruptErrorSeen = false;
    const corruptActivity = await readHermesActivity({
      dbPath: corruptPath,
      nowMs,
      onError: () => {
        corruptErrorSeen = true;
      },
    });
    assert.equal(corruptActivity.activeCount, 0);
    assert.equal(corruptErrorSeen, true);

    // Unsupported node:sqlite runtime fallback returns empty activity without throwing.
    let unsupportedErrorSeen = false;
    const unsupportedActivity = await readHermesActivity({
      dbPath: path.join(hermesHomeDir, 'state.db'),
      nowMs,
      loadSqlite: async () => null,
      onError: () => {
        unsupportedErrorSeen = true;
      },
    });
    assert.equal(unsupportedActivity.activeCount, 0);
    assert.equal(unsupportedErrorSeen, true);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Hermes activity strips volatile elapsed-time text, handles fallbacks/truncation, and respects explicit overrides and offline state', async () => {
  const nowSec = 1797630000;
  const nowMs = nowSec * 1000;

  // Elapsed-time text variations normalize identically so polling does not churn.
  assert.equal(
    normalizeHermesActivityDescription('terminal command running (10s elapsed)'),
    'terminal command running',
  );
  assert.equal(
    normalizeHermesActivityDescription('terminal command running (1m 25s elapsed)'),
    'terminal command running',
  );
  assert.equal(
    normalizeHermesActivityDescription('tool completed: terminal (9.4s)'),
    'tool completed: terminal',
  );
  assert.equal(
    normalizeHermesActivityDescription('waiting for API response - 42s elapsed'),
    'waiting for API response',
  );
  assert.equal(normalizeHermesActivityDescription('(15s elapsed)'), '');
  assert.equal(
    normalizeHermesActivityDescription(
      'delegate_task: subagent waiting for non-streaming API response (iteration 250/250)',
    ),
    'delegate_task: subagent waiting for non-streaming API response (iteration 250/250)',
  );

  // Injected rows with only elapsed-time differences yield identical snapshots.
  const poll1 = await readHermesActivity({
    nowMs,
    rows: [
      {
        conversation_id: 's1',
        acquired_at: nowSec - 30,
        expires_at: nowSec + 120,
        title: 'Install Grokbot and login with Google',
        last_activity_description: 'terminal command running (10s elapsed)',
      },
    ],
  });
  const poll2 = await readHermesActivity({
    nowMs: nowMs + 15_000,
    rows: [
      {
        conversation_id: 's1',
        acquired_at: nowSec - 30,
        expires_at: nowSec + 135,
        title: 'Install Grokbot and login with Google',
        last_activity_description: 'terminal command running (25s elapsed)',
      },
    ],
  });

  const baseConfig = {
    machineId: 'percy-win',
    machineName: 'Percy-Win',
    networkName: 'Tailscale · Home',
  };
  const baseMetrics = {
    cpuPercent: 10,
    ramPercent: 40,
    ramUsedMb: 12000,
    ramTotalMb: 32000,
  };
  const detectedHermes = detectAgentsFromProcessList([
    { pid: 5668, name: 'python.exe', commandLine: 'python.exe -m hermes_cli.main gateway run' },
  ]);

  const snap1 = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {},
    hermesActivity: poll1,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');

  const snap2 = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {},
    hermesActivity: poll2,
    nowIso: new Date(nowMs + 15_000).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');

  assert.equal(snap1?.state, 'working');
  assert.equal(snap1?.task, snap2?.task);
  assert.equal(snap1?.step, snap2?.step);
  assert.equal(snap1?.step, '1 active turn · terminal command running');
  assert.equal(snap1?.startedAt, snap2?.startedAt);

  // Fallback title ordering, pure-elapsed activity omission, and (+N more) truncation within 160 chars.
  const longTitle = 'A'.repeat(180);
  const multiInjected = summarizeHermesActivityRows(
    [
      {
        conversation_id: 'c3',
        acquired_at: nowSec - 5,
        expires_at: nowSec + 100,
        title: longTitle,
        last_activity_description: '(12s elapsed)',
      },
      {
        conversation_id: 'c2',
        acquired_at: nowSec - 20,
        expires_at: nowSec + 100,
        title: '',
        display_name: 'Fallback Display Name',
        last_activity_description: '',
      },
      {
        conversation_id: 'c1',
        acquired_at: nowSec - 40,
        expires_at: nowSec + 100,
        title: null,
        display_name: null,
        last_activity_description: null,
      },
    ],
    { nowMs },
  );
  assert.equal(multiInjected.activeCount, 3);
  assert.equal(multiInjected.titles[1], 'Fallback Display Name');
  assert.equal(multiInjected.titles[2], 'Session c1');

  const truncatedSnap = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {},
    hermesActivity: multiInjected,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');
  assert.equal(truncatedSnap?.state, 'working');
  assert.ok(truncatedSnap && truncatedSnap.task.length <= 160);
  assert.ok(truncatedSnap?.task.endsWith(' (+2 more)'));
  assert.equal(truncatedSnap?.step, '3 active turns');

  // Explicit state override always wins over Hermes DB activity.
  const explicitOverrideSnap = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {
      hermes: {
        state: 'idle',
        task: 'Manual maintenance hold',
        step: 'Paused via labels file',
      },
    },
    hermesActivity: poll1,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');
  assert.equal(explicitOverrideSnap?.state, 'idle');
  assert.equal(explicitOverrideSnap?.task, 'Manual maintenance hold');
  assert.equal(explicitOverrideSnap?.step, 'Paused via labels file');
  assert.equal(explicitOverrideSnap?.startedAt, undefined);

  // Explicit state-only override does not leak Hermes DB task/step/startedAt.
  const stateOnlyOverrideSnap = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {
      hermes: { state: 'waiting' },
    },
    hermesActivity: poll1,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');
  assert.equal(stateOnlyOverrideSnap?.state, 'waiting');
  assert.equal(stateOnlyOverrideSnap?.task, 'Status set to waiting');
  assert.equal(stateOnlyOverrideSnap?.step, 'Reported via local labels file');
  assert.equal(stateOnlyOverrideSnap?.startedAt, undefined);

  // Non-state name override still allows real Hermes working activity.
  const nameOnlyOverrideSnap = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {
      hermes: { name: 'Hermes Gateway' },
    },
    hermesActivity: poll1,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');
  assert.equal(nameOnlyOverrideSnap?.name, 'Hermes Gateway');
  assert.equal(nameOnlyOverrideSnap?.state, 'working');
  assert.equal(nameOnlyOverrideSnap?.task, 'Install Grokbot and login with Google');
  assert.equal(nameOnlyOverrideSnap?.step, '1 active turn · terminal command running');

  // Explicit task/step field overrides without state still win over Hermes DB strings.
  const fieldOverrideSnap = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectedHermes,
    labelOverrides: {
      hermes: { task: 'Pinned Hermes task', step: 'Pinned step' },
    },
    hermesActivity: poll1,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');
  assert.equal(fieldOverrideSnap?.state, 'working');
  assert.equal(fieldOverrideSnap?.task, 'Pinned Hermes task');
  assert.equal(fieldOverrideSnap?.step, 'Pinned step');

  // If Hermes process is not running, active leases alone never report working.
  const offlineSnap = buildSnapshotPayload({
    config: baseConfig,
    metrics: baseMetrics,
    detectedAgents: detectAgentsFromProcessList([]),
    labelOverrides: {},
    hermesActivity: poll1,
    nowIso: new Date(nowMs).toISOString(),
  }).agents.find((a) => a.kind === 'hermes');
  assert.equal(offlineSnap?.state, 'offline');
  assert.equal(offlineSnap?.task, 'Hermes is not running on this machine');
  assert.equal(offlineSnap?.step, 'No local process detected');
  assert.equal(offlineSnap?.startedAt, undefined);
});
