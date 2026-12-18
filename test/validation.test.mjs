import assert from 'node:assert/strict';
import test from 'node:test';
import { validateIngestPayload, verifyBearerToken } from '../server/validation.mjs';

test('verifyBearerToken checks Bearer secrets with timing-safe equality', () => {
  assert.equal(verifyBearerToken('Bearer super-secret-token', 'super-secret-token'), true);
  assert.equal(verifyBearerToken('bearer super-secret-token', 'super-secret-token'), true);
  assert.equal(verifyBearerToken('Bearer wrong-token', 'super-secret-token'), false);
  assert.equal(verifyBearerToken('Bearer short', 'much-longer-secret-token'), false);
  assert.equal(verifyBearerToken('Basic abc123', 'abc123'), false);
  assert.equal(verifyBearerToken('', 'super-secret-token'), false);
  assert.equal(verifyBearerToken('Bearer super-secret-token', ''), false);
});

test('validateIngestPayload accepts valid payload and computes ramPercent when omitted', () => {
  const result = validateIngestPayload(
    {
      machine: {
        id: 'percy-win',
        name: 'Percy-Win\nLab',
        network: 'Tailscale · Home',
        platform: 'win32',
        cpuPercent: 34.56,
        ramUsedMb: 16384,
        ramTotalMb: 32768,
      },
      agents: [
        {
          kind: 'codex',
          state: 'working',
          task: 'Writing tests\tnow',
          step: 'Step 1',
        },
        {
          kind: 'hermes',
          state: 'idle',
          task: 'Standing by',
        },
        {
          kind: 'GROKBOT',
          state: 'idle',
          task: 'Grok Bot is running · no task reported',
        },
      ],
      activity: [
        {
          agentKind: 'codex',
          level: 'success',
          message: 'Build passed',
        },
        {
          agentKind: 'grokbot',
          level: 'info',
          message: 'Grok Bot connected',
        },
      ],
    },
    '2026-12-19T00:00:00.000Z',
  );

  assert.equal(result.ok, true);
  assert.equal(result.value.machine.name, 'Percy-Win Lab');
  assert.equal(result.value.machine.cpuPercent, 34.6);
  assert.equal(result.value.machine.ramPercent, 50);
  assert.equal(result.value.agents.length, 3);
  assert.equal(result.value.agents[0].name, 'Codex');
  assert.equal(result.value.agents[0].task, 'Writing tests now');
  assert.equal(result.value.agents[2].kind, 'grokbot');
  assert.equal(result.value.agents[2].name, 'Grok Bot');
  assert.equal(result.value.activity.length, 2);
  assert.equal(result.value.activity[1].agentKind, 'grokbot');
});

test('validateIngestPayload rejects unsafe enums, duplicate kinds, and invalid metrics', () => {
  const result = validateIngestPayload({
    machine: {
      id: '../bad id!',
      name: '',
      cpuPercent: 140,
      ramUsedMb: 50000,
      ramTotalMb: 16000,
    },
    agents: [
      { kind: 'codex', state: 'working' },
      { kind: 'codex', state: 'idle' },
      { kind: 'unknown-bot', state: 'working' },
      { kind: 'agy', state: 'executing-shell' },
      { kind: 'grokbot', state: 'idle' },
      { kind: 'grokbot', state: 'working' },
      { kind: 'gbot', state: 'idle' },
    ],
  });

  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('machine.id')));
  assert.ok(result.errors.some((e) => e.includes('machine.name')));
  assert.ok(result.errors.some((e) => e.includes('machine.cpuPercent')));
  assert.ok(result.errors.some((e) => e.includes('machine.ramUsedMb')));
  assert.ok(result.errors.some((e) => e.includes('duplicated')));
  assert.ok(result.errors.some((e) => e.includes('agents[2].kind')));
  assert.ok(result.errors.some((e) => e.includes('agents[3].state')));
  assert.ok(result.errors.some((e) => e.includes('agents[5].kind') && e.includes('duplicated')));
  assert.ok(result.errors.some((e) => e.includes('agents[6].kind')));
});
