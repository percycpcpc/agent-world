export const AGENT_KINDS = Object.freeze(['codex', 'agy', 'kimi', 'hermes', 'grokbot']);

export const AGENT_STATES = Object.freeze([
  'working',
  'waiting',
  'idle',
  'sleeping',
  'error',
  'offline',
]);

export const ACTIVITY_LEVELS = Object.freeze(['info', 'success', 'warn', 'error']);

export const AGENT_DEFAULT_NAMES = Object.freeze({
  codex: 'Codex',
  agy: 'Agy',
  kimi: 'Kimi',
  hermes: 'Hermes',
  grokbot: 'Grok Bot',
});

export const AGENT_ROLES = Object.freeze({
  codex: 'Engineer',
  agy: 'Space Mage',
  kimi: 'Moon Rabbit',
  hermes: 'Messenger',
  grokbot: 'Rogue Bot',
});

export const LIMITS = Object.freeze({
  MAX_BODY_BYTES: 64 * 1024,
  MAX_MACHINES: 32,
  MAX_AGENTS_PER_MACHINE: 16,
  MAX_ACTIVITY_ENTRIES: 100,
  MAX_AGENT_HISTORY: 20,
  MAX_INGEST_ACTIVITY_ITEMS: 20,
  MAX_SSE_CLIENTS: 200,
  DEFAULT_STALE_THRESHOLD_MS: 80_000,
  DEFAULT_HEARTBEAT_INTERVAL_MS: 20_000,
  DEFAULT_STALE_CHECK_INTERVAL_MS: 5_000,
});
