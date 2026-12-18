export function createDemoState(nowMs = Date.now()) {
  const isoAgo = (secondsAgo) => new Date(nowMs - secondsAgo * 1000).toISOString();

  const machineId = 'percy-win';
  const machineName = 'Percy-Win';

  const agents = {
    codex: {
      kind: 'codex',
      name: 'Codex',
      state: 'working',
      task: 'Refining SSE stream reconnect & test suite',
      step: 'Running node:test validation specs',
      startedAt: isoAgo(18 * 60 + 24),
      lastSeenAt: isoAgo(4),
      recentActivity: [
        {
          id: 'demo-codex-3',
          timestamp: isoAgo(95),
          level: 'info',
          message: 'Switched step to node:test validation specs',
        },
        {
          id: 'demo-codex-2',
          timestamp: isoAgo(8 * 60),
          level: 'success',
          message: 'Completed atomic state persistence writer',
        },
        {
          id: 'demo-codex-1',
          timestamp: isoAgo(18 * 60 + 24),
          level: 'info',
          message: 'Started working on SSE stream reconnect',
        },
      ],
    },
    agy: {
      kind: 'agy',
      name: 'Agy',
      state: 'waiting',
      task: 'Awaiting approval on Railpack deploy plan',
      step: 'Confirm INGEST_TOKEN & DATA_DIR values',
      startedAt: isoAgo(6 * 60 + 12),
      lastSeenAt: isoAgo(6),
      recentActivity: [
        {
          id: 'demo-agy-2',
          timestamp: isoAgo(6 * 60 + 12),
          level: 'warn',
          message: 'Waiting for user confirmation on environment checklist',
        },
        {
          id: 'demo-agy-1',
          timestamp: isoAgo(14 * 60),
          level: 'success',
          message: 'Verified zero-DB Railpack startup flow',
        },
      ],
    },
    kimi: {
      kind: 'kimi',
      name: 'Kimi',
      state: 'sleeping',
      task: 'Overnight research digest complete',
      step: 'Resting until next scheduled sweep',
      startedAt: isoAgo(47 * 60),
      lastSeenAt: isoAgo(8),
      recentActivity: [
        {
          id: 'demo-kimi-2',
          timestamp: isoAgo(47 * 60),
          level: 'info',
          message: 'Entered sleep mode after digest export',
        },
        {
          id: 'demo-kimi-1',
          timestamp: isoAgo(58 * 60),
          level: 'success',
          message: 'Compiled 12 benchmark notes for Percy',
        },
      ],
    },
    hermes: {
      kind: 'hermes',
      name: 'Hermes',
      state: 'idle',
      task: 'Standing by for dispatch messages',
      step: 'Coffee break · collector queue clear',
      startedAt: isoAgo(11 * 60 + 40),
      lastSeenAt: isoAgo(5),
      recentActivity: [
        {
          id: 'demo-hermes-2',
          timestamp: isoAgo(11 * 60 + 40),
          level: 'info',
          message: 'Delivered build summary and went idle',
        },
        {
          id: 'demo-hermes-1',
          timestamp: isoAgo(26 * 60),
          level: 'success',
          message: 'Synced status digest across channels',
        },
      ],
    },
    grokbot: {
      kind: 'grokbot',
      name: 'Grok Bot',
      state: 'working',
      task: 'Scanning MCP endpoints & live build diffs',
      step: 'Streaming grokbot-cli-mcp diagnostics',
      startedAt: isoAgo(13 * 60 + 15),
      lastSeenAt: isoAgo(3),
      recentActivity: [
        {
          id: 'demo-grokbot-2',
          timestamp: isoAgo(3 * 60 + 20),
          level: 'info',
          message: 'Streaming grokbot-cli-mcp diagnostics across local tools',
        },
        {
          id: 'demo-grokbot-1',
          timestamp: isoAgo(13 * 60 + 15),
          level: 'success',
          message: 'Connected MCP bridge and started endpoint scan',
        },
      ],
    },
  };

  const machines = {
    [machineId]: {
      id: machineId,
      name: machineName,
      network: 'Tailscale · Home Lab',
      platform: 'win32',
      online: true,
      cpuPercent: 28.4,
      ramPercent: 56.3,
      ramUsedMb: 18432,
      ramTotalMb: 32768,
      lastHeartbeatAt: isoAgo(3),
      updatedAt: isoAgo(3),
      agents,
    },
  };

  const activity = [
    {
      id: 'demo-act-8',
      timestamp: isoAgo(95),
      machineId,
      machineName,
      agentKind: 'codex',
      level: 'info',
      message: 'Codex is working: Running node:test validation specs',
    },
    {
      id: 'demo-act-7',
      timestamp: isoAgo(3 * 60 + 20),
      machineId,
      machineName,
      agentKind: 'grokbot',
      level: 'success',
      message: 'Grok Bot is working: Scanning MCP endpoints & live build diffs',
    },
    {
      id: 'demo-act-6',
      timestamp: isoAgo(6 * 60 + 12),
      machineId,
      machineName,
      agentKind: 'agy',
      level: 'warn',
      message: 'Agy is waiting: Confirm INGEST_TOKEN & DATA_DIR values',
    },
    {
      id: 'demo-act-5',
      timestamp: isoAgo(8 * 60),
      machineId,
      machineName,
      agentKind: 'codex',
      level: 'success',
      message: 'Codex finished atomic JSON persistence check',
    },
    {
      id: 'demo-act-4',
      timestamp: isoAgo(11 * 60 + 40),
      machineId,
      machineName,
      agentKind: 'hermes',
      level: 'info',
      message: 'Hermes is idle: Standing by for dispatch messages',
    },
    {
      id: 'demo-act-3',
      timestamp: isoAgo(13 * 60 + 15),
      machineId,
      machineName,
      agentKind: 'grokbot',
      level: 'info',
      message: 'Grok Bot connected MCP bridge on Percy-Win',
    },
    {
      id: 'demo-act-2',
      timestamp: isoAgo(18 * 60 + 24),
      machineId,
      machineName,
      agentKind: 'codex',
      level: 'info',
      message: 'Codex started working on SSE stream reconnect',
    },
    {
      id: 'demo-act-1',
      timestamp: isoAgo(47 * 60),
      machineId,
      machineName,
      agentKind: 'kimi',
      level: 'info',
      message: 'Kimi went to sleep after overnight research digest',
    },
  ];

  return {
    schemaVersion: 1,
    source: 'demo',
    updatedAt: isoAgo(3),
    machines,
    activity,
  };
}
