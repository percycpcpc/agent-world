import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const MAX_FIELD_LEN = 160;
const DEFAULT_BUSY_TIMEOUT_MS = 500;

// Matches duration tokens such as "10s", "9.4s", "120ms", "1m 20s", "2h 5m", or "01:23".
const DURATION_PART =
  '(?:\\d+(?:\\.\\d+)?\\s*(?:ms|msecs?|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)|\\d{1,2}:\\d{2}(?::\\d{2})?)';
const DURATION_SEQ = `(?:${DURATION_PART}(?:\\s*,?\\s*${DURATION_PART})*)`;

const PAREN_DURATION_RE = new RegExp(
  `\\s*\\(\\s*(?:(?:elapsed|for|in|after)\\s*:?\\s*)?${DURATION_SEQ}(?:\\s+(?:elapsed|ago))?\\s*\\)`,
  'gi',
);
const PAREN_INNER_ELAPSED_AFTER_COMMA_RE = new RegExp(
  `\\s*[,;·]\\s*(?:(?:elapsed\\s*:?\\s*${DURATION_SEQ})|(?:${DURATION_SEQ}\\s+elapsed))(?=\\s*[),;·])`,
  'gi',
);
const PAREN_INNER_ELAPSED_BEFORE_COMMA_RE = new RegExp(
  `(\\(\\s*)(?:(?:elapsed\\s*:?\\s*${DURATION_SEQ})|(?:${DURATION_SEQ}\\s+elapsed))\\s*[,;·]\\s*`,
  'gi',
);
const TRAILING_ELAPSED_RE = new RegExp(
  `(?:\\s*[·—–,;-]\\s*|\\s+)(?:(?:elapsed\\s*:?\\s*${DURATION_SEQ})|(?:${DURATION_SEQ}\\s+elapsed))\\s*$`,
  'i',
);
const ONLY_ELAPSED_RE = new RegExp(
  `^(?:(?:elapsed\\s*:?\\s*${DURATION_SEQ})|(?:${DURATION_SEQ}\\s+elapsed))$`,
  'i',
);

const ACTIVE_LEASES_SQL = `
  SELECT
    l.conversation_id,
    l.holder,
    l.acquired_at,
    l.expires_at,
    s.title,
    s.display_name,
    s.last_activity_description,
    s.last_activity_at,
    s.started_at
  FROM session_turn_leases AS l
  LEFT JOIN sessions AS s
    ON s.id = l.conversation_id
  WHERE l.expires_at > ?
  ORDER BY l.acquired_at DESC, l.conversation_id ASC
`;

let cachedSqlitePromise = null;

async function defaultLoadSqlite() {
  if (!cachedSqlitePromise) {
    cachedSqlitePromise = import('node:sqlite')
      .then((mod) => (mod && typeof mod.DatabaseSync === 'function' ? mod : null))
      .catch(() => null);
  }
  return cachedSqlitePromise;
}

function cleanText(value, maxLen = 0) {
  if (typeof value !== 'string') {
    return '';
  }
  const cleaned = value.replace(CONTROL_CHARS_RE, ' ').replace(/\s+/g, ' ').trim();
  if (maxLen > 0 && cleaned.length > maxLen) {
    return truncateText(cleaned, maxLen);
  }
  return cleaned;
}

function truncateText(value, maxLen) {
  if (typeof value !== 'string') {
    return '';
  }
  if (value.length <= maxLen) {
    return value;
  }
  if (maxLen <= 1) {
    return value.slice(0, Math.max(0, maxLen));
  }
  return `${value
    .slice(0, maxLen - 1)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd()}…`;
}

function parseTimestampMs(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) {
      return null;
    }
    // Hermes stores Unix epoch seconds as SQLite REAL; also handle Unix ms if ever supplied.
    return Math.abs(value) < 1e11 ? Math.round(value * 1000) : Math.round(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
      return parseTimestampMs(Number(trimmed));
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function toIsoStringOrNull(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  try {
    return new Date(ms).toISOString();
  } catch {
    return null;
  }
}

export function normalizeHermesActivityDescription(raw) {
  const cleaned = cleanText(raw);
  if (!cleaned) {
    return '';
  }

  let normalized = cleaned
    .replace(PAREN_DURATION_RE, '')
    .replace(PAREN_INNER_ELAPSED_AFTER_COMMA_RE, '')
    .replace(PAREN_INNER_ELAPSED_BEFORE_COMMA_RE, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(TRAILING_ELAPSED_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (ONLY_ELAPSED_RE.test(normalized)) {
    return '';
  }

  if (normalized !== cleaned) {
    normalized = normalized.replace(/[\s,·—–-]+$/, '').trim();
  }

  return truncateText(normalized, MAX_FIELD_LEN);
}

export function createEmptyHermesActivity(dbPath = null) {
  return {
    activeCount: 0,
    acquiredAt: null,
    primaryTitle: null,
    primaryActivity: '',
    titles: [],
    activities: [],
    tasks: [],
    dbPath,
  };
}

export function getHermesDbCandidates({ env = process.env, homeDir = os.homedir() } = {}) {
  const rawCandidates = [];

  if (typeof env?.HERMES_HOME === 'string' && env.HERMES_HOME.trim()) {
    rawCandidates.push(path.join(env.HERMES_HOME.trim(), 'state.db'));
  }
  if (typeof env?.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()) {
    rawCandidates.push(path.join(env.LOCALAPPDATA.trim(), 'hermes', 'state.db'));
  }
  if (typeof homeDir === 'string' && homeDir.trim()) {
    rawCandidates.push(path.join(homeDir.trim(), '.hermes', 'state.db'));
  }

  const seen = new Set();
  const candidates = [];
  for (const candidate of rawCandidates) {
    const resolved = path.resolve(candidate);
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    candidates.push(candidate);
  }
  return candidates;
}

export async function resolveHermesDbPath({ dbPath, env = process.env, homeDir = os.homedir() } = {}) {
  const candidates =
    typeof dbPath === 'string' && dbPath.trim()
      ? [dbPath.trim()]
      : getHermesDbCandidates({ env, homeDir });

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile()) {
        return candidate;
      }
    } catch {
      // Try next candidate path.
    }
  }

  return null;
}

export function summarizeHermesActivityRows(rows, { nowMs = Date.now(), dbPath = null } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return createEmptyHermesActivity(dbPath);
  }

  const effectiveNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const normalizedItems = [];

  for (const row of rows) {
    if (!row || typeof row !== 'object') {
      continue;
    }

    const expiresAtMs = parseTimestampMs(row.expires_at ?? row.expiresAt);
    if (expiresAtMs === null || expiresAtMs <= effectiveNowMs) {
      continue;
    }

    const conversationId = cleanText(
      String(row.conversation_id ?? row.conversationId ?? row.id ?? ''),
      128,
    );
    const acquiredAtMs = parseTimestampMs(row.acquired_at ?? row.acquiredAt);
    const title =
      cleanText(row.title, MAX_FIELD_LEN) ||
      cleanText(row.display_name ?? row.displayName, MAX_FIELD_LEN) ||
      (conversationId ? `Session ${conversationId}` : 'Active Hermes turn');
    const activity = normalizeHermesActivityDescription(
      row.last_activity_description ?? row.activity ?? '',
    );

    normalizedItems.push({
      conversationId,
      title,
      activity,
      acquiredAtMs,
      acquiredAt: toIsoStringOrNull(acquiredAtMs),
      expiresAt: toIsoStringOrNull(expiresAtMs),
    });
  }

  if (normalizedItems.length === 0) {
    return createEmptyHermesActivity(dbPath);
  }

  normalizedItems.sort((a, b) => {
    const aMs = a.acquiredAtMs ?? -Infinity;
    const bMs = b.acquiredAtMs ?? -Infinity;
    if (bMs !== aMs) {
      return bMs - aMs;
    }
    return a.conversationId.localeCompare(b.conversationId);
  });

  const seenIds = new Set();
  const tasks = [];
  for (const item of normalizedItems) {
    if (item.conversationId) {
      if (seenIds.has(item.conversationId)) {
        continue;
      }
      seenIds.add(item.conversationId);
    }
    tasks.push({
      conversationId: item.conversationId,
      title: item.title,
      activity: item.activity,
      acquiredAt: item.acquiredAt,
      expiresAt: item.expiresAt,
    });
  }

  const primary = tasks[0];
  const activities = tasks.map((item) => item.activity).filter(Boolean);
  const primaryActivity = primary.activity || activities[0] || '';

  return {
    activeCount: tasks.length,
    acquiredAt: primary.acquiredAt,
    primaryTitle: primary.title,
    primaryActivity,
    titles: tasks.map((item) => item.title),
    activities,
    tasks,
    dbPath,
  };
}

export function formatHermesActivityFields(hermesActivity) {
  const activeCount = Number(hermesActivity?.activeCount);
  if (!Number.isFinite(activeCount) || activeCount <= 0) {
    return null;
  }

  const count = Math.floor(activeCount);
  const rawPrimaryTitle =
    cleanText(hermesActivity.primaryTitle) ||
    cleanText(hermesActivity.titles?.[0]) ||
    cleanText(hermesActivity.tasks?.[0]?.title) ||
    'Active Hermes turn';

  let task;
  if (count === 1) {
    task = truncateText(rawPrimaryTitle, MAX_FIELD_LEN);
  } else {
    const suffix = ` (+${count - 1} more)`;
    const maxTitleLen = Math.max(1, MAX_FIELD_LEN - suffix.length);
    task = `${truncateText(rawPrimaryTitle, maxTitleLen)}${suffix}`;
  }

  const turnLabel = count === 1 ? '1 active turn' : `${count} active turns`;
  const rawDescription =
    hermesActivity.primaryActivity ||
    hermesActivity.activities?.[0] ||
    hermesActivity.tasks?.[0]?.activity ||
    '';
  const description = normalizeHermesActivityDescription(rawDescription);
  const step = description ? truncateText(`${turnLabel} · ${description}`, MAX_FIELD_LEN) : turnLabel;

  const acquiredAtMs = parseTimestampMs(hermesActivity.acquiredAt);
  const startedAt = toIsoStringOrNull(acquiredAtMs) ?? undefined;

  return {
    task,
    step,
    ...(startedAt ? { startedAt } : {}),
  };
}

export async function readHermesActivity({
  dbPath,
  env = process.env,
  homeDir = os.homedir(),
  nowMs = Date.now(),
  rows,
  timeoutMs = DEFAULT_BUSY_TIMEOUT_MS,
  loadSqlite = defaultLoadSqlite,
  onError,
} = {}) {
  const effectiveNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();

  if (Array.isArray(rows)) {
    try {
      return summarizeHermesActivityRows(rows, { nowMs: effectiveNowMs, dbPath: dbPath ?? null });
    } catch (err) {
      try {
        onError?.(err, { stage: 'rows', dbPath: dbPath ?? null });
      } catch {
        // Ignore error callback failures.
      }
      return createEmptyHermesActivity(dbPath ?? null);
    }
  }

  let resolvedPath = null;
  try {
    resolvedPath = await resolveHermesDbPath({ dbPath, env, homeDir });
  } catch (err) {
    try {
      onError?.(err, { stage: 'resolve', dbPath: dbPath ?? null });
    } catch {
      // Ignore error callback failures.
    }
    return createEmptyHermesActivity(null);
  }

  if (!resolvedPath) {
    return createEmptyHermesActivity(null);
  }

  let sqliteModule = null;
  try {
    sqliteModule = await loadSqlite();
  } catch (err) {
    try {
      onError?.(err, { stage: 'sqlite-load', dbPath: resolvedPath });
    } catch {
      // Ignore error callback failures.
    }
    return createEmptyHermesActivity(resolvedPath);
  }

  const DatabaseSync = sqliteModule?.DatabaseSync;
  if (typeof DatabaseSync !== 'function') {
    try {
      onError?.(new Error('node:sqlite DatabaseSync is unavailable in this Node runtime'), {
        stage: 'sqlite-unsupported',
        dbPath: resolvedPath,
      });
    } catch {
      // Ignore error callback failures.
    }
    return createEmptyHermesActivity(resolvedPath);
  }

  let db = null;
  try {
    const safeTimeout =
      Number.isFinite(timeoutMs) && timeoutMs >= 0 ? Math.floor(timeoutMs) : DEFAULT_BUSY_TIMEOUT_MS;
    db = new DatabaseSync(resolvedPath, { readOnly: true, timeout: safeTimeout });
    const nowSec = effectiveNowMs / 1000;
    const fetchedRows = db.prepare(ACTIVE_LEASES_SQL).all(nowSec);
    return summarizeHermesActivityRows(fetchedRows, { nowMs: effectiveNowMs, dbPath: resolvedPath });
  } catch (err) {
    try {
      onError?.(err, { stage: 'query', dbPath: resolvedPath });
    } catch {
      // Ignore error callback failures.
    }
    return createEmptyHermesActivity(resolvedPath);
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // Ignore close errors.
      }
    }
  }
}
