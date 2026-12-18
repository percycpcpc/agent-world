import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const AGENT_KINDS = Object.freeze(['codex', 'agy', 'kimi', 'hermes']);

const COLLECTOR_SELF_RE =
  /(?:^|[\\/\s"'])(?:agent-world[\\/])?collector[\\/]index\.mjs(?:\s|["']|$)|AGENT_WORLD_URL/i;

const LAUNCHER_EXECUTABLES = new Set([
  'node',
  'node.exe',
  'npm',
  'npm.cmd',
  'npx',
  'npx.cmd',
  'pnpm',
  'pnpm.cmd',
  'bun',
  'bun.exe',
  'deno',
  'deno.exe',
  'python',
  'python3',
  'python.exe',
  'pythonw.exe',
  'uv',
  'uv.exe',
  'uvx',
  'uvx.exe',
  'cmd',
  'cmd.exe',
  'powershell',
  'powershell.exe',
  'pwsh',
  'pwsh.exe',
  'sh',
  'bash',
  'zsh',
]);

const AGENT_MATCHERS = Object.freeze({
  codex: {
    execRe: /^codex(?:-(?:cli|agent|tui|rs))?(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
    tokenRe:
      /(?:^|[\\/])(?:@openai[\\/])?codex(?:-(?:cli|agent))?(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
  },
  agy: {
    execRe:
      /^(?:agy|antigravity(?:-cli)?)(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
    tokenRe:
      /(?:^|[\\/])(?:agy|antigravity(?:-cli)?)(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
  },
  kimi: {
    execRe: /^kimi(?:-(?:cli|code|agent))?(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
    tokenRe:
      /(?:^|[\\/])kimi(?:-(?:cli|code|agent))?(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
  },
  hermes: {
    execRe: /^hermes(?:-(?:cli|agent|daemon|bot))?(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
    tokenRe:
      /(?:^|[\\/])hermes(?:-(?:cli|agent|daemon|bot))?(?:\.(?:exe|cmd|bat|ps1|mjs|js|py))?$/i,
  },
});

function tokenizeCommandLine(commandLine) {
  if (typeof commandLine !== 'string' || !commandLine.trim()) {
    return [];
  }
  const tokens = [];
  const re = /"([^"]+)"|'([^']+)'|(\S+)/g;
  let match;
  while ((match = re.exec(commandLine)) !== null) {
    const token = match[1] ?? match[2] ?? match[3] ?? '';
    if (token) {
      tokens.push(token);
    }
  }
  return tokens;
}

function basenameOf(token) {
  const cleaned = token.replace(/[\\/]+$/, '');
  const parts = cleaned.split(/[\\/]/);
  return parts[parts.length - 1] || cleaned;
}

export function classifyProcess(proc, excludedPids = new Set()) {
  if (!proc || typeof proc !== 'object') {
    return null;
  }
  const pid = Number(proc.pid);
  if (Number.isFinite(pid) && excludedPids.has(pid)) {
    return null;
  }

  const name = typeof proc.name === 'string' ? proc.name.trim() : '';
  const commandLine = typeof proc.commandLine === 'string' ? proc.commandLine.trim() : '';

  if (COLLECTOR_SELF_RE.test(commandLine)) {
    return null;
  }

  const tokens = tokenizeCommandLine(commandLine);
  const firstToken = tokens[0] ? basenameOf(tokens[0]) : name;
  const execName = (name || firstToken || '').toLowerCase();

  // 1. Direct executable match (e.g. codex.exe, agy, kimi, hermes)
  for (const kind of AGENT_KINDS) {
    const matcher = AGENT_MATCHERS[kind];
    if (
      (execName && matcher.execRe.test(execName)) ||
      (firstToken && matcher.execRe.test(firstToken))
    ) {
      return kind;
    }
  }

  // 2. Interpreter/launcher running an agent script or package (e.g. node .../codex/bin/codex.js, uvx kimi-cli)
  if (LAUNCHER_EXECUTABLES.has(execName) || LAUNCHER_EXECUTABLES.has(firstToken.toLowerCase())) {
    // Inspect the first few positional arguments (skip flags like -m, --yes, etc.)
    let inspectedArgs = 0;
    for (let i = 1; i < tokens.length && inspectedArgs < 5; i += 1) {
      const token = tokens[i];
      if (!token || token.startsWith('-')) {
        continue;
      }
      inspectedArgs += 1;
      const base = basenameOf(token);
      for (const kind of AGENT_KINDS) {
        const matcher = AGENT_MATCHERS[kind];
        if (matcher.execRe.test(base) || matcher.tokenRe.test(token)) {
          return kind;
        }
      }
      // Also allow explicit sub-path like .../codex/cli.js or .../hermes-agent/main.py
      for (const kind of AGENT_KINDS) {
        const segmentRe = new RegExp(
          `(?:^|[\\\\/])${kind}(?:-(?:cli|agent|code|bot))?[\\\\/][^\\\\/]+\\.(?:mjs|cjs|js|py|ts)$`,
          'i',
        );
        if (segmentRe.test(token)) {
          return kind;
        }
      }
    }
  }

  return null;
}

export function detectAgentsFromProcessList(processes, excludedPids = new Set()) {
  const detected = Object.fromEntries(
    AGENT_KINDS.map((kind) => [kind, { running: false, pids: [], sampleCommand: '' }]),
  );

  for (const proc of processes) {
    const kind = classifyProcess(proc, excludedPids);
    if (!kind) continue;
    const entry = detected[kind];
    entry.running = true;
    const pid = Number(proc.pid);
    if (Number.isFinite(pid)) {
      entry.pids.push(pid);
    }
    if (!entry.sampleCommand && typeof proc.commandLine === 'string') {
      entry.sampleCommand = proc.commandLine.slice(0, 120);
    }
  }

  return detected;
}

async function listWindowsProcesses() {
  const psScript =
    'Get-CimInstance Win32_Process | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress';
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', psScript],
    {
      timeout: 8000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    },
  );
  const trimmed = stdout.trim();
  if (!trimmed) {
    return [];
  }
  const parsed = JSON.parse(trimmed);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  return rows.map((row) => ({
    pid: Number(row.ProcessId),
    name: typeof row.Name === 'string' ? row.Name : '',
    commandLine: typeof row.CommandLine === 'string' ? row.CommandLine : '',
  }));
}

async function listPosixProcesses() {
  const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,comm=,args='], {
    timeout: 8000,
    maxBuffer: 8 * 1024 * 1024,
  });
  const processes = [];
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = /^(\d+)\s+(\S+)\s+(.*)$/.exec(trimmed);
    if (!match) continue;
    processes.push({
      pid: Number(match[1]),
      name: match[2],
      commandLine: match[3],
    });
  }
  return processes;
}

export async function listLocalProcesses() {
  if (process.platform === 'win32') {
    return listWindowsProcesses();
  }
  return listPosixProcesses();
}

export async function detectLocalAgents() {
  const excludedPids = new Set([process.pid]);
  if (process.ppid) {
    // Only exclude parent if it's our own wrapper; kept safe via COLLECTOR_SELF_RE too.
    excludedPids.add(process.pid);
  }
  const processes = await listLocalProcesses();
  return detectAgentsFromProcessList(processes, excludedPids);
}
