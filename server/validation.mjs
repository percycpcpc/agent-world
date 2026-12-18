import crypto from 'node:crypto';
import {
  ACTIVITY_LEVELS,
  AGENT_DEFAULT_NAMES,
  AGENT_KINDS,
  AGENT_STATES,
  LIMITS,
} from './constants.mjs';

const AGENT_KIND_SET = new Set(AGENT_KINDS);
const AGENT_STATE_SET = new Set(AGENT_STATES);
const ACTIVITY_LEVEL_SET = new Set(ACTIVITY_LEVELS);
const MACHINE_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeText(value, maxLength) {
  if (typeof value !== 'string') {
    return null;
  }
  const cleaned = value.replace(CONTROL_CHARS_RE, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength).trim();
  }
  return cleaned;
}

function parseOptionalIsoDate(value, fieldName, errors) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || value.length > 64) {
    errors.push(`${fieldName} must be an ISO-8601 timestamp string`);
    return null;
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    errors.push(`${fieldName} is not a valid timestamp`);
    return null;
  }
  return new Date(ms).toISOString();
}

function parseBoundedNumber(value, fieldName, min, max, errors, required = false) {
  if (value === undefined || value === null) {
    if (required) {
      errors.push(`${fieldName} is required`);
    }
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push(`${fieldName} must be a finite number`);
    return null;
  }
  if (value < min || value > max) {
    errors.push(`${fieldName} must be between ${min} and ${max}`);
    return null;
  }
  return Math.round(value * 10) / 10;
}

export function verifyBearerToken(authHeader, expectedToken) {
  if (typeof expectedToken !== 'string' || expectedToken.trim().length === 0) {
    return false;
  }
  if (typeof authHeader !== 'string') {
    return false;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!match) {
    return false;
  }
  const provided = match[1];
  const expectedDigest = crypto.createHash('sha256').update(expectedToken, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export function validateIngestPayload(payload, nowIso = new Date().toISOString()) {
  const errors = [];

  if (!isPlainObject(payload)) {
    return { ok: false, errors: ['Payload must be a JSON object'] };
  }

  if (!isPlainObject(payload.machine)) {
    errors.push('machine must be an object');
  }
  if (!Array.isArray(payload.agents)) {
    errors.push('agents must be an array');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const rawMachine = payload.machine;
  const machineId = typeof rawMachine.id === 'string' ? rawMachine.id.trim() : '';
  if (!MACHINE_ID_RE.test(machineId)) {
    errors.push('machine.id must be 1-64 chars of [a-zA-Z0-9._-]');
  }

  const machineName = sanitizeText(rawMachine.name, 64);
  if (!machineName) {
    errors.push('machine.name is required');
  }

  let network = 'Local Network';
  const rawNetwork = rawMachine.network ?? rawMachine.location;
  if (rawNetwork !== undefined && rawNetwork !== null) {
    const cleaned = sanitizeText(rawNetwork, 64);
    if (cleaned === null) {
      errors.push('machine.network must be a string');
    } else if (cleaned.length > 0) {
      network = cleaned;
    }
  }

  let platform = 'unknown';
  if (rawMachine.platform !== undefined && rawMachine.platform !== null) {
    const cleaned = sanitizeText(rawMachine.platform, 32);
    if (cleaned === null) {
      errors.push('machine.platform must be a string');
    } else if (cleaned.length > 0) {
      platform = cleaned;
    }
  }

  const cpuPercent = parseBoundedNumber(rawMachine.cpuPercent, 'machine.cpuPercent', 0, 100, errors, false);
  const ramUsedMb = parseBoundedNumber(rawMachine.ramUsedMb, 'machine.ramUsedMb', 0, 16_777_216, errors, false);
  const ramTotalMb = parseBoundedNumber(rawMachine.ramTotalMb, 'machine.ramTotalMb', 0, 16_777_216, errors, false);
  let ramPercent = parseBoundedNumber(rawMachine.ramPercent, 'machine.ramPercent', 0, 100, errors, false);

  if (ramUsedMb !== null && ramTotalMb !== null) {
    if (ramTotalMb > 0 && ramUsedMb > ramTotalMb * 1.05) {
      errors.push('machine.ramUsedMb cannot exceed machine.ramTotalMb');
    }
    if (ramPercent === null && ramTotalMb > 0) {
      ramPercent = Math.min(100, Math.round((ramUsedMb / ramTotalMb) * 1000) / 10);
    }
  }

  if (payload.agents.length > LIMITS.MAX_AGENTS_PER_MACHINE) {
    errors.push(`agents cannot contain more than ${LIMITS.MAX_AGENTS_PER_MACHINE} entries`);
  }

  const seenKinds = new Set();
  const normalizedAgents = [];

  for (let index = 0; index < payload.agents.length; index += 1) {
    const rawAgent = payload.agents[index];
    const prefix = `agents[${index}]`;
    if (!isPlainObject(rawAgent)) {
      errors.push(`${prefix} must be an object`);
      continue;
    }

    const kind = typeof rawAgent.kind === 'string' ? rawAgent.kind.trim().toLowerCase() : '';
    if (!AGENT_KIND_SET.has(kind)) {
      errors.push(`${prefix}.kind must be one of: ${AGENT_KINDS.join(', ')}`);
      continue;
    }
    if (seenKinds.has(kind)) {
      errors.push(`${prefix}.kind "${kind}" is duplicated`);
      continue;
    }
    seenKinds.add(kind);

    const state = typeof rawAgent.state === 'string' ? rawAgent.state.trim().toLowerCase() : '';
    if (!AGENT_STATE_SET.has(state)) {
      errors.push(`${prefix}.state must be one of: ${AGENT_STATES.join(', ')}`);
      continue;
    }

    let name = AGENT_DEFAULT_NAMES[kind];
    if (rawAgent.name !== undefined && rawAgent.name !== null) {
      const cleanedName = sanitizeText(rawAgent.name, 40);
      if (cleanedName === null) {
        errors.push(`${prefix}.name must be a string`);
      } else if (cleanedName.length > 0) {
        name = cleanedName;
      }
    }

    let task = '';
    if (rawAgent.task !== undefined && rawAgent.task !== null) {
      const cleanedTask = sanitizeText(rawAgent.task, 160);
      if (cleanedTask === null) {
        errors.push(`${prefix}.task must be a string`);
      } else {
        task = cleanedTask;
      }
    }

    let step = '';
    if (rawAgent.step !== undefined && rawAgent.step !== null) {
      const cleanedStep = sanitizeText(rawAgent.step, 160);
      if (cleanedStep === null) {
        errors.push(`${prefix}.step must be a string`);
      } else {
        step = cleanedStep;
      }
    }

    const startedAt = parseOptionalIsoDate(rawAgent.startedAt, `${prefix}.startedAt`, errors);
    const lastSeenAt = parseOptionalIsoDate(rawAgent.lastSeenAt, `${prefix}.lastSeenAt`, errors) ?? nowIso;

    normalizedAgents.push({
      kind,
      name,
      state,
      task,
      step,
      startedAt,
      lastSeenAt,
    });
  }

  const normalizedActivity = [];
  if (payload.activity !== undefined && payload.activity !== null) {
    if (!Array.isArray(payload.activity)) {
      errors.push('activity must be an array');
    } else if (payload.activity.length > LIMITS.MAX_INGEST_ACTIVITY_ITEMS) {
      errors.push(`activity cannot contain more than ${LIMITS.MAX_INGEST_ACTIVITY_ITEMS} items`);
    } else {
      for (let index = 0; index < payload.activity.length; index += 1) {
        const rawEntry = payload.activity[index];
        const prefix = `activity[${index}]`;
        if (!isPlainObject(rawEntry)) {
          errors.push(`${prefix} must be an object`);
          continue;
        }
        const message = sanitizeText(rawEntry.message, 200);
        if (!message) {
          errors.push(`${prefix}.message is required`);
          continue;
        }
        let agentKind = null;
        if (rawEntry.agentKind !== undefined && rawEntry.agentKind !== null && rawEntry.agentKind !== '') {
          const candidate = typeof rawEntry.agentKind === 'string' ? rawEntry.agentKind.trim().toLowerCase() : '';
          if (!AGENT_KIND_SET.has(candidate)) {
            errors.push(`${prefix}.agentKind must be one of: ${AGENT_KINDS.join(', ')}`);
            continue;
          }
          agentKind = candidate;
        }
        let level = 'info';
        if (rawEntry.level !== undefined && rawEntry.level !== null && rawEntry.level !== '') {
          const candidate = typeof rawEntry.level === 'string' ? rawEntry.level.trim().toLowerCase() : '';
          if (!ACTIVITY_LEVEL_SET.has(candidate)) {
            errors.push(`${prefix}.level must be one of: ${ACTIVITY_LEVELS.join(', ')}`);
            continue;
          }
          level = candidate;
        }
        const timestamp = parseOptionalIsoDate(rawEntry.timestamp, `${prefix}.timestamp`, errors) ?? nowIso;
        normalizedActivity.push({
          agentKind,
          message,
          level,
          timestamp,
        });
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      machine: {
        id: machineId,
        name: machineName,
        network,
        platform,
        cpuPercent: cpuPercent ?? 0,
        ramPercent: ramPercent ?? 0,
        ramUsedMb: ramUsedMb ?? 0,
        ramTotalMb: ramTotalMb ?? 0,
      },
      agents: normalizedAgents,
      activity: normalizedActivity,
    },
  };
}
