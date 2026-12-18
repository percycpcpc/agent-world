import fs from 'node:fs/promises';

const VALID_KINDS = new Set(['codex', 'agy', 'kimi', 'hermes', 'grokbot']);
const VALID_STATES = new Set(['working', 'waiting', 'idle', 'sleeping', 'error', 'offline']);

function cleanString(value, maxLen) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return trimmed.slice(0, maxLen);
}

/**
 * Loads an optional local JSON file mapping agent kinds to friendly labels/state overrides.
 * Example:
 * {
 *   "codex": { "state": "working", "task": "Fixing auth bug", "step": "Running tests" }
 * }
 */
export async function loadAgentLabels(filePath) {
  if (!filePath) {
    return {};
  }

  let raw;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return {};
    }
    console.warn(`[collector] Unable to read labels file ${filePath}: ${error.message}`);
    return {};
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.warn(`[collector] Invalid JSON in labels file ${filePath}: ${error.message}`);
    return {};
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }

  const root = parsed.agents && typeof parsed.agents === 'object' ? parsed.agents : parsed;
  const overrides = {};

  for (const [rawKey, value] of Object.entries(root)) {
    const kind = rawKey.trim().toLowerCase();
    if (!VALID_KINDS.has(kind) || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }
    const entry = {};
    if (typeof value.state === 'string') {
      const normalizedState = value.state.trim().toLowerCase();
      if (VALID_STATES.has(normalizedState)) {
        entry.state = normalizedState;
      }
    }
    const name = cleanString(value.name, 40);
    if (name) entry.name = name;
    const task = cleanString(value.task, 160);
    if (task !== undefined) entry.task = task;
    const step = cleanString(value.step, 160);
    if (step !== undefined) entry.step = step;
    if (typeof value.startedAt === 'string' && Number.isFinite(Date.parse(value.startedAt))) {
      entry.startedAt = new Date(Date.parse(value.startedAt)).toISOString();
    }
    overrides[kind] = entry;
  }

  return overrides;
}
