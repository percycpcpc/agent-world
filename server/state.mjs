import crypto from 'node:crypto';
import { AGENT_KINDS, LIMITS } from './constants.mjs';
import { createDemoState } from './demo-seed.mjs';

const AGENT_KIND_ORDER = new Map(AGENT_KINDS.map((kind, index) => [kind, index]));

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function levelForState(state) {
  switch (state) {
    case 'error':
      return 'error';
    case 'waiting':
      return 'warn';
    case 'working':
      return 'success';
    case 'offline':
      return 'warn';
    default:
      return 'info';
  }
}

function describeStateChange(agentName, state, task) {
  const detail = task ? `: ${task}` : '';
  switch (state) {
    case 'working':
      return `${agentName} started working${detail}`;
    case 'waiting':
      return `${agentName} is waiting for input${detail}`;
    case 'idle':
      return `${agentName} is idle${detail}`;
    case 'sleeping':
      return `${agentName} went to sleep${detail}`;
    case 'error':
      return `${agentName} hit an error${detail}`;
    case 'offline':
      return `${agentName} went offline`;
    default:
      return `${agentName} is ${state}${detail}`;
  }
}

export class WorldStore {
  constructor({
    persistence,
    staleThresholdMs = LIMITS.DEFAULT_STALE_THRESHOLD_MS,
    now = () => Date.now(),
  }) {
    this.persistence = persistence;
    this.staleThresholdMs = staleThresholdMs;
    this.now = now;
    this.state = null;
    this.listeners = new Set();
  }

  async init() {
    const loaded = await this.persistence.load();
    if (loaded.status === 'loaded') {
      this.state = loaded.state;
      // Normalize stale live machines immediately on restart.
      await this.evaluateStaleness(this.now());
      return { seeded: false, recoveredFromCorrupt: false };
    }

    if (loaded.status === 'corrupt') {
      // Never seed demo over a previously existing file; preserve corrupt backup and start clean live state.
      this.state = {
        schemaVersion: 1,
        source: 'live',
        updatedAt: new Date(this.now()).toISOString(),
        machines: {},
        activity: [
          {
            id: makeId('sys'),
            timestamp: new Date(this.now()).toISOString(),
            machineId: null,
            machineName: 'System',
            agentKind: null,
            level: 'warn',
            message: 'Recovered from unreadable state file; awaiting fresh collector snapshots.',
          },
        ],
      };
      await this.persistence.save(this.state);
      return { seeded: false, recoveredFromCorrupt: true, backupPath: loaded.backupPath };
    }

    this.state = createDemoState(this.now());
    await this.persistence.save(this.state);
    return { seeded: true, recoveredFromCorrupt: false };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  #notify() {
    const snapshot = this.getPublicSnapshot(this.now(), { evaluate: false });
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  #prependGlobalActivity(entry) {
    this.state.activity.unshift(entry);
    if (this.state.activity.length > LIMITS.MAX_ACTIVITY_ENTRIES) {
      this.state.activity.length = LIMITS.MAX_ACTIVITY_ENTRIES;
    }
  }

  #prependAgentActivity(agent, entry) {
    if (!Array.isArray(agent.recentActivity)) {
      agent.recentActivity = [];
    }
    agent.recentActivity.unshift(entry);
    if (agent.recentActivity.length > LIMITS.MAX_AGENT_HISTORY) {
      agent.recentActivity.length = LIMITS.MAX_AGENT_HISTORY;
    }
  }

  async ingest(normalizedPayload) {
    const nowMs = this.now();
    const nowIso = new Date(nowMs).toISOString();
    const { machine: incomingMachine, agents: incomingAgents, activity: incomingActivity } = normalizedPayload;

    let transitionedFromDemo = false;
    if (this.state.source === 'demo') {
      this.state.source = 'live';
      this.state.machines = {};
      this.state.activity = [];
      transitionedFromDemo = true;
    }

    const existingMachine = this.state.machines[incomingMachine.id];
    if (!existingMachine && Object.keys(this.state.machines).length >= LIMITS.MAX_MACHINES) {
      // Evict the stalest offline machine if possible; otherwise reject.
      const offlineCandidates = Object.values(this.state.machines)
        .filter((m) => !m.online)
        .sort((a, b) => Date.parse(a.lastHeartbeatAt) - Date.parse(b.lastHeartbeatAt));
      if (offlineCandidates.length > 0) {
        delete this.state.machines[offlineCandidates[0].id];
      } else {
        return { ok: false, status: 409, error: 'Maximum tracked machine capacity reached' };
      }
    }

    const wasOffline = existingMachine ? !existingMachine.online : false;
    const prevAgents = existingMachine?.agents ?? {};
    const nextAgents = {};
    const reportedKinds = new Set();

    if (transitionedFromDemo) {
      this.#prependGlobalActivity({
        id: makeId('act'),
        timestamp: nowIso,
        machineId: incomingMachine.id,
        machineName: incomingMachine.name,
        agentKind: null,
        level: 'success',
        message: `Live telemetry connected from ${incomingMachine.name}`,
      });
    } else if (!existingMachine) {
      this.#prependGlobalActivity({
        id: makeId('act'),
        timestamp: nowIso,
        machineId: incomingMachine.id,
        machineName: incomingMachine.name,
        agentKind: null,
        level: 'success',
        message: `${incomingMachine.name} joined Agent World`,
      });
    } else if (wasOffline) {
      this.#prependGlobalActivity({
        id: makeId('act'),
        timestamp: nowIso,
        machineId: incomingMachine.id,
        machineName: incomingMachine.name,
        agentKind: null,
        level: 'success',
        message: `${incomingMachine.name} is back online`,
      });
    }

    for (const item of incomingAgents) {
      reportedKinds.add(item.kind);
      const prev = prevAgents[item.kind];
      const stateChanged = !prev || prev.state !== item.state;
      const taskChanged = Boolean(prev && prev.task !== item.task && item.task);

      let startedAt = item.startedAt;
      if (!startedAt) {
        if (prev && prev.state === item.state && prev.task === item.task && prev.startedAt) {
          startedAt = prev.startedAt;
        } else if (item.state !== 'offline') {
          startedAt = nowIso;
        } else {
          startedAt = prev?.startedAt ?? null;
        }
      }

      const nextAgent = {
        kind: item.kind,
        name: item.name,
        state: item.state,
        task: item.task,
        step: item.step,
        startedAt,
        lastSeenAt: item.lastSeenAt || nowIso,
        recentActivity: Array.isArray(prev?.recentActivity) ? [...prev.recentActivity] : [],
      };

      if (stateChanged && !(prev === undefined && item.state === 'offline')) {
        const message = describeStateChange(nextAgent.name, nextAgent.state, nextAgent.task);
        const level = levelForState(nextAgent.state);
        this.#prependAgentActivity(nextAgent, {
          id: makeId('ag'),
          timestamp: nowIso,
          level,
          message,
        });
        this.#prependGlobalActivity({
          id: makeId('act'),
          timestamp: nowIso,
          machineId: incomingMachine.id,
          machineName: incomingMachine.name,
          agentKind: nextAgent.kind,
          level,
          message,
        });
      } else if (taskChanged && nextAgent.state !== 'offline') {
        const message = `${nextAgent.name} updated task: ${nextAgent.task}`;
        this.#prependAgentActivity(nextAgent, {
          id: makeId('ag'),
          timestamp: nowIso,
          level: 'info',
          message,
        });
      }

      nextAgents[item.kind] = nextAgent;
    }

    // Any previously known agent omitted from this snapshot is marked offline.
    for (const [kind, prev] of Object.entries(prevAgents)) {
      if (reportedKinds.has(kind)) {
        continue;
      }
      const nextAgent = {
        ...prev,
        state: 'offline',
        recentActivity: Array.isArray(prev.recentActivity) ? [...prev.recentActivity] : [],
      };
      if (prev.state !== 'offline') {
        const message = `${nextAgent.name} went offline`;
        this.#prependAgentActivity(nextAgent, {
          id: makeId('ag'),
          timestamp: nowIso,
          level: 'warn',
          message,
        });
        this.#prependGlobalActivity({
          id: makeId('act'),
          timestamp: nowIso,
          machineId: incomingMachine.id,
          machineName: incomingMachine.name,
          agentKind: kind,
          level: 'warn',
          message,
        });
      }
      nextAgents[kind] = nextAgent;
    }

    // Append explicit activity items supplied by collector (bounded).
    for (const entry of incomingActivity) {
      const activityItem = {
        id: makeId('act'),
        timestamp: entry.timestamp || nowIso,
        machineId: incomingMachine.id,
        machineName: incomingMachine.name,
        agentKind: entry.agentKind,
        level: entry.level,
        message: entry.message,
      };
      this.#prependGlobalActivity(activityItem);
      if (entry.agentKind && nextAgents[entry.agentKind]) {
        this.#prependAgentActivity(nextAgents[entry.agentKind], {
          id: makeId('ag'),
          timestamp: activityItem.timestamp,
          level: activityItem.level,
          message: activityItem.message,
        });
      }
    }

    this.state.machines[incomingMachine.id] = {
      id: incomingMachine.id,
      name: incomingMachine.name,
      network: incomingMachine.network,
      platform: incomingMachine.platform,
      online: true,
      cpuPercent: incomingMachine.cpuPercent,
      ramPercent: incomingMachine.ramPercent,
      ramUsedMb: incomingMachine.ramUsedMb,
      ramTotalMb: incomingMachine.ramTotalMb,
      lastHeartbeatAt: nowIso,
      updatedAt: nowIso,
      agents: nextAgents,
    };

    this.state.updatedAt = nowIso;
    await this.persistence.save(this.state);
    this.#notify();

    return {
      ok: true,
      status: 200,
      source: this.state.source,
      machineId: incomingMachine.id,
      updatedAt: nowIso,
    };
  }

  async evaluateStaleness(nowMs = this.now()) {
    if (!this.state || this.state.source === 'demo') {
      return { changed: false, staleMachines: [] };
    }

    const nowIso = new Date(nowMs).toISOString();
    const staleMachines = [];

    for (const machine of Object.values(this.state.machines)) {
      if (!machine.online) {
        continue;
      }
      const lastHbMs = Date.parse(machine.lastHeartbeatAt);
      if (!Number.isFinite(lastHbMs) || nowMs - lastHbMs < this.staleThresholdMs) {
        continue;
      }

      machine.online = false;
      machine.updatedAt = nowIso;
      staleMachines.push(machine.id);

      let markedOfflineCount = 0;
      for (const agent of Object.values(machine.agents)) {
        if (agent.state !== 'offline') {
          agent.state = 'offline';
          markedOfflineCount += 1;
          this.#prependAgentActivity(agent, {
            id: makeId('ag'),
            timestamp: nowIso,
            level: 'warn',
            message: `Marked offline (stale heartbeat on ${machine.name})`,
          });
        }
      }

      const suffix =
        markedOfflineCount > 0
          ? ` — ${markedOfflineCount} agent${markedOfflineCount === 1 ? '' : 's'} marked offline`
          : '';
      this.#prependGlobalActivity({
        id: makeId('act'),
        timestamp: nowIso,
        machineId: machine.id,
        machineName: machine.name,
        agentKind: null,
        level: 'warn',
        message: `${machine.name} heartbeat timed out${suffix}`,
      });
    }

    if (staleMachines.length > 0) {
      this.state.updatedAt = nowIso;
      await this.persistence.save(this.state);
      this.#notify();
      return { changed: true, staleMachines };
    }

    return { changed: false, staleMachines: [] };
  }

  getPublicSnapshot(nowMs = this.now(), { evaluate = false } = {}) {
    if (evaluate && this.state?.source === 'live') {
      // Synchronous view evaluation; background interval handles persistence & broadcast.
      this.#markStaleInMemoryIfNeeded(nowMs);
    }

    const machines = Object.values(this.state.machines)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((machine) => {
        const agents = Object.values(machine.agents)
          .sort((a, b) => (AGENT_KIND_ORDER.get(a.kind) ?? 99) - (AGENT_KIND_ORDER.get(b.kind) ?? 99))
          .map((agent) => ({
            kind: agent.kind,
            name: agent.name,
            state: agent.state,
            task: agent.task,
            step: agent.step,
            startedAt: agent.startedAt,
            lastSeenAt: agent.lastSeenAt,
            recentActivity: (agent.recentActivity ?? []).slice(0, LIMITS.MAX_AGENT_HISTORY),
          }));

        return {
          id: machine.id,
          name: machine.name,
          network: machine.network,
          platform: machine.platform,
          online: Boolean(machine.online),
          cpuPercent: machine.cpuPercent,
          ramPercent: machine.ramPercent,
          ramUsedMb: machine.ramUsedMb,
          ramTotalMb: machine.ramTotalMb,
          lastHeartbeatAt: machine.lastHeartbeatAt,
          updatedAt: machine.updatedAt,
          agents,
        };
      });

    const summary = {
      machinesTotal: machines.length,
      machinesOnline: 0,
      machinesOffline: 0,
      agentsTotal: 0,
      online: 0,
      working: 0,
      waiting: 0,
      idle: 0,
      sleeping: 0,
      error: 0,
      offline: 0,
    };

    for (const machine of machines) {
      if (machine.online) {
        summary.machinesOnline += 1;
      } else {
        summary.machinesOffline += 1;
      }

      for (const agent of machine.agents) {
        summary.agentsTotal += 1;
        if (agent.state !== 'offline') {
          summary.online += 1;
        }
        if (agent.state in summary) {
          summary[agent.state] += 1;
        }
      }
    }

    return {
      schemaVersion: this.state.schemaVersion,
      source: this.state.source,
      updatedAt: this.state.updatedAt,
      generatedAt: new Date(nowMs).toISOString(),
      staleThresholdMs: this.staleThresholdMs,
      summary,
      machines,
      activity: this.state.activity.slice(0, LIMITS.MAX_ACTIVITY_ENTRIES),
    };
  }

  #markStaleInMemoryIfNeeded(nowMs) {
    let anyStale = false;
    for (const machine of Object.values(this.state.machines)) {
      if (!machine.online) continue;
      const lastHbMs = Date.parse(machine.lastHeartbeatAt);
      if (!Number.isFinite(lastHbMs) || nowMs - lastHbMs >= this.staleThresholdMs) {
        anyStale = true;
        break;
      }
    }
    if (anyStale) {
      // Trigger async persisted staleness update without blocking snapshot read.
      this.evaluateStaleness(nowMs).catch(() => {});
    }
  }
}
