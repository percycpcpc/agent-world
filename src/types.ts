export type AgentKind = 'codex' | 'agy' | 'kimi' | 'hermes';

export type AgentState = 'working' | 'waiting' | 'idle' | 'sleeping' | 'error' | 'offline';

export type ActivityLevel = 'info' | 'success' | 'warn' | 'error';

export interface AgentActivityItem {
  id: string;
  timestamp: string;
  level: ActivityLevel;
  message: string;
}

export interface AgentSnapshot {
  kind: AgentKind;
  name: string;
  state: AgentState;
  task: string;
  step: string;
  startedAt: string | null;
  lastSeenAt: string;
  recentActivity: AgentActivityItem[];
}

export interface MachineSnapshot {
  id: string;
  name: string;
  network: string;
  platform: string;
  online: boolean;
  cpuPercent: number;
  ramPercent: number;
  ramUsedMb: number;
  ramTotalMb: number;
  lastHeartbeatAt: string;
  updatedAt: string;
  agents: AgentSnapshot[];
}

export interface WorldActivityEntry {
  id: string;
  timestamp: string;
  machineId: string | null;
  machineName: string;
  agentKind: AgentKind | null;
  level: ActivityLevel;
  message: string;
}

export interface WorldSummary {
  machinesTotal: number;
  machinesOnline: number;
  machinesOffline: number;
  agentsTotal: number;
  online: number;
  working: number;
  waiting: number;
  idle: number;
  sleeping: number;
  error: number;
  offline: number;
}

export interface WorldStateSnapshot {
  schemaVersion: number;
  source: 'demo' | 'live';
  updatedAt: string;
  generatedAt: string;
  staleThresholdMs: number;
  summary: WorldSummary;
  machines: MachineSnapshot[];
  activity: WorldActivityEntry[];
}

export type ConnectionStatus = 'connecting' | 'live' | 'polling' | 'offline';

export const AGENT_ROLE_LABELS: Record<AgentKind, string> = {
  codex: 'Engineer',
  agy: 'Space Mage',
  kimi: 'Moon Rabbit',
  hermes: 'Messenger',
};

export const AGENT_STATE_LABELS: Record<AgentState, string> = {
  working: 'Working',
  waiting: 'Waiting',
  idle: 'Idle',
  sleeping: 'Sleeping',
  error: 'Error',
  offline: 'Offline',
};
