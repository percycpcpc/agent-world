import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const AGENT_KINDS = Object.freeze(['codex', 'agy', 'kimi', 'hermes', 'grokbot']);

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
  'python3.exe',
  'pythonw',
  'pythonw.exe',
  'py',
  'py.exe',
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

const PYTHON_EXECUTABLES = new Set([
  'python',
  'python3',
  'python.exe',
  'python3.exe',
  'pythonw',
  'pythonw.exe',
  'py',
  'py.exe',
]);

const NODE_LIKE_EXECUTABLES = new Set([
  'node',
  'node.exe',
  'bun',
  'bun.exe',
  'deno',
  'deno.exe',
]);

const CMD_EXECUTABLES = new Set(['cmd', 'cmd.exe']);
const POWERSHELL_EXECUTABLES = new Set(['powershell', 'powershell.exe', 'pwsh', 'pwsh.exe']);
const POSIX_SHELL_EXECUTABLES = new Set(['sh', 'bash', 'zsh']);
const NODE_INLINE_EVAL_FLAGS = new Set(['-e', '--eval', '-p', '--print']);

const VERSIONED_PYTHON_RE = /^pythonw?3(?:\.\d+)?(?:\.exe)?$/i;

const NODE_IMPORT_FLAG_RE = /^--(?:import|loader|require)=(.+)$/i;
const UNQUOTED_LEADING_EXE_RE =
  /^(?:(?:[a-z]:[\\/]|\\\\)[^"'*?<>|\r\n]*?\.exe|grok\s+bot\.exe)(?=\s|$)/i;

const TEST_OR_CONFIG_FILE_RE = /(?:^test_|\.(?:test|spec|config)\.[^.]+$)/i;
const IGNORED_PATH_SEGMENT_RE = /(?:^|[\\/])(?:test|tests|__tests__|spec|specs|docs)(?:[\\/]|$)/i;
const TEST_MODULE_SEGMENT_RE = /\.(?:test|tests|__tests__|spec|specs)(?:\.|$)|\.test_/i;
const NON_MODULE_SUFFIX_RE =
  /\.(?:log|json|ya?ml|toml|ini|cfg|conf|config|txt|md|rst|csv|tsv|xml|html|css|map|db|sqlite3?|lock|pid|sock|env|bak|tmp|temp|zip|tar|gz|tgz|bz2|xz|7z|rar|png|jpe?g|gif|svg|ico|pdf|test|spec|local|internal|lan|home|com|net|org|io|dev|example)$/i;

const HERMES_QUALIFIED_MODULE_RE = /^hermes[_-](?:cli|agent|daemon|bot)(?:\.[a-z_][a-z0-9_]*)+$/i;
const HERMES_BARE_PYTHON_MODULE_RE = /^hermes(?:\.[a-z_][a-z0-9_]*)+$/i;
const HERMES_BARE_ENTRY_MODULE_RE =
  /^hermes\.(?:main|__main__|cli|agent|daemon|bot|gateway|server|worker|run|runner)(?:\.[a-z_][a-z0-9_]*)*$/i;
const HERMES_DOTTED_SCRIPT_RE =
  /^hermes(?:[_-](?:cli|agent|daemon|bot)(?:\.[a-z_][a-z0-9_]*)+|\.(?:main|__main__|cli|agent|daemon|bot|gateway|server|worker|run|runner)(?:\.[a-z_][a-z0-9_]*)*)\.(?:mjs|cjs|js|ts|py)$/i;
const HERMES_DOTTED_ENTRY_BASENAME_RE =
  /^hermes[_-](?:cli|agent|daemon|bot)\.(?:main|__main__|index|cli|gateway|daemon|agent|bot|app|server|worker|run|runner)$/i;
const HERMES_BARE_SUBPATH_RE = /(?:^|[\\/])hermes[\\/][^\\/]+\.(?:mjs|cjs|js|py|ts)$/i;
const HERMES_QUALIFIED_SUBPATH_MATCH_RE = /(?:^|[\\/])hermes[_-](?:cli|agent|daemon|bot)[\\/](.+)$/i;
const HERMES_ENTRY_SUBPATH_RE =
  /^(?:(?:src|dist|bin|lib|cli|app|gateway|daemon|agent)[\\/])?(?:main|__main__|index|cli|gateway|daemon|agent|bot|app|server|worker|run|runner)$/i;
const SCRIPT_EXT_RE = /\.(?:mjs|cjs|js|py|ts)$/i;
const ANY_SCRIPT_EXT_RE = /\.(?:mjs|cjs|js|ts|py|ps1|cmd|bat|sh)$/i;
const GROKBOT_SUBPATH_MATCH_RE =
  /(?:^|[\\/])(?:grok[_-]?bot(?:[_-](?:cli(?:[_-]mcp)?|mcp|agent))?|gbot)[\\/](.+)$/i;
const GROKBOT_ENTRY_SUBPATH_RE =
  /^(?:(?:src|dist|build|bin|lib|cli)[\\/]){0,2}(?:cli|index|main|bin|grokbot|gbot|app|server|mcp)(?:\.(?:mjs|cjs|js|ts|py))?$/i;

function isPythonExecutable(execName) {
  return Boolean(execName) && (PYTHON_EXECUTABLES.has(execName) || VERSIONED_PYTHON_RE.test(execName));
}

function isLauncherExecutable(execName) {
  return Boolean(execName) && (LAUNCHER_EXECUTABLES.has(execName) || VERSIONED_PYTHON_RE.test(execName));
}

function isHermesModuleToken(token, base, afterPythonModuleFlag) {
  if (!token) {
    return false;
  }

  // Dotted module specifiers (e.g. python -m hermes_cli.main, node hermes_cli.main)
  if (!/[\\/]/.test(token) && !TEST_MODULE_SEGMENT_RE.test(token) && !NON_MODULE_SUFFIX_RE.test(token)) {
    if (HERMES_QUALIFIED_MODULE_RE.test(token)) {
      return true;
    }
    const bareModuleRe = afterPythonModuleFlag
      ? HERMES_BARE_PYTHON_MODULE_RE
      : HERMES_BARE_ENTRY_MODULE_RE;
    if (bareModuleRe.test(token)) {
      return true;
    }
  }

  if (TEST_OR_CONFIG_FILE_RE.test(base)) {
    return false;
  }

  if (HERMES_DOTTED_SCRIPT_RE.test(base) || HERMES_DOTTED_ENTRY_BASENAME_RE.test(base)) {
    return true;
  }

  const qualifiedSubpathMatch = HERMES_QUALIFIED_SUBPATH_MATCH_RE.exec(token);
  if (qualifiedSubpathMatch) {
    const subPath = qualifiedSubpathMatch[1];
    if (IGNORED_PATH_SEGMENT_RE.test(subPath)) {
      return false;
    }
    return SCRIPT_EXT_RE.test(base) || HERMES_ENTRY_SUBPATH_RE.test(subPath);
  }

  return HERMES_BARE_SUBPATH_RE.test(token);
}

function isGrokbotSubpathToken(token, base) {
  if (!token || TEST_OR_CONFIG_FILE_RE.test(base)) {
    return false;
  }

  const match = GROKBOT_SUBPATH_MATCH_RE.exec(token);
  if (!match) {
    return false;
  }

  const subPath = match[1];
  if (IGNORED_PATH_SEGMENT_RE.test(subPath)) {
    return false;
  }

  return GROKBOT_ENTRY_SUBPATH_RE.test(subPath);
}

function extractLeadingUnquotedExe(commandLine) {
  if (!commandLine || commandLine.startsWith('"') || commandLine.startsWith("'")) {
    return '';
  }
  const match = UNQUOTED_LEADING_EXE_RE.exec(commandLine);
  return match ? basenameOf(match[0]) : '';
}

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
    execRe: /^hermes(?:[_-](?:cli|agent|daemon|bot))?(?:\.(?:exe|cmd|bat|ps1|mjs|cjs|js|ts|py))?$/i,
    tokenRe:
      /(?:^|[\\/])hermes(?:[_-](?:cli|agent|daemon|bot))?(?:\.(?:exe|cmd|bat|ps1|mjs|cjs|js|ts|py))?$/i,
  },
  grokbot: {
    execRe:
      /^(?:grok\s+bot(?:\.exe)?|(?:grok[_-]?bot(?:[_-](?:cli(?:[_-]mcp)?|mcp|agent))?|gbot)(?:\.(?:exe|cmd|bat|ps1|mjs|cjs|js|ts|py))?)$/i,
    tokenRe:
      /(?:^|[\\/])(?:grok\s+bot(?:\.exe)?|(?:grok[_-]?bot(?:[_-](?:cli(?:[_-]mcp)?|mcp|agent))?|gbot)(?:\.(?:exe|cmd|bat|ps1|mjs|cjs|js|ts|py))?)$/i,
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

function classifyProcessInternal(proc, excludedPids = new Set(), depth = 0) {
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
  const leadingUnquotedExe = extractLeadingUnquotedExe(commandLine);
  const firstToken = leadingUnquotedExe || (tokens[0] ? basenameOf(tokens[0]) : name);
  const execName = (name || firstToken || '').toLowerCase();

  // 1. Direct executable match (e.g. codex.exe, agy, kimi, hermes, Grok Bot.exe, grokbot, gbot)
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
  const firstTokenLower = firstToken.toLowerCase();
  if (isLauncherExecutable(execName) || isLauncherExecutable(firstTokenLower)) {
    const launcher = isLauncherExecutable(execName) ? execName : firstTokenLower;
    let isPythonLauncher = isPythonExecutable(launcher);
    let isNodeLikeLauncher = NODE_LIKE_EXECUTABLES.has(launcher);
    const isCmdLauncher = CMD_EXECUTABLES.has(launcher);
    const isPowerShellLauncher = POWERSHELL_EXECUTABLES.has(launcher);
    const isPosixShellLauncher = POSIX_SHELL_EXECUTABLES.has(launcher);

    // Inspect the first few positional arguments (skip flags like -m, --yes, etc.)
    let inspectedArgs = 0;
    let afterPythonModuleFlag = false;
    let afterNodePreloadFlag = false;
    let afterShellCommandFlag = false;

    for (let i = 1; i < tokens.length && inspectedArgs < 5; i += 1) {
      const rawToken = tokens[i];
      if (!rawToken) {
        continue;
      }

      const lowerRaw = rawToken.toLowerCase();

      if (isCmdLauncher && !afterShellCommandFlag && /^\/[a-z]$/i.test(rawToken)) {
        if (lowerRaw === '/c' || lowerRaw === '/k') {
          afterShellCommandFlag = true;
        }
        continue;
      }

      if (isPowerShellLauncher && !afterShellCommandFlag) {
        if (lowerRaw === '-encodedcommand' || lowerRaw === '-enc') {
          break;
        }
        if (lowerRaw === '-command' || lowerRaw === '-c') {
          afterShellCommandFlag = true;
          continue;
        }
      }

      if (
        isPosixShellLauncher &&
        !afterShellCommandFlag &&
        (lowerRaw === '-c' || lowerRaw === '-lc')
      ) {
        afterShellCommandFlag = true;
        continue;
      }

      if (isPythonLauncher && lowerRaw === '-c') {
        break;
      }

      if (isNodeLikeLauncher && NODE_INLINE_EVAL_FLAGS.has(lowerRaw)) {
        break;
      }

      if (
        isNodeLikeLauncher &&
        (lowerRaw === '-r' ||
          lowerRaw === '--require' ||
          lowerRaw === '--import' ||
          lowerRaw === '--loader')
      ) {
        afterNodePreloadFlag = true;
        continue;
      }

      let token = rawToken;
      let isPythonModuleArg = afterPythonModuleFlag;
      let isLoaderFlag = afterNodePreloadFlag;
      const isShellCommandArg = afterShellCommandFlag;
      afterPythonModuleFlag = false;
      afterNodePreloadFlag = false;
      afterShellCommandFlag = false;

      if (rawToken === '-m') {
        afterPythonModuleFlag = true;
        continue;
      }

      if (rawToken.startsWith('-') && !isShellCommandArg) {
        if (
          isPythonLauncher &&
          rawToken.startsWith('-m') &&
          !rawToken.startsWith('--') &&
          rawToken.length > 2
        ) {
          token = rawToken.slice(2);
          isPythonModuleArg = true;
        } else {
          const importFlagMatch = NODE_IMPORT_FLAG_RE.exec(rawToken);
          if (!importFlagMatch) {
            continue;
          }
          token = importFlagMatch[1];
          isPythonModuleArg = false;
          isLoaderFlag = true;
        }
      }

      inspectedArgs += 1;
      const base = basenameOf(token);
      for (const kind of AGENT_KINDS) {
        const matcher = AGENT_MATCHERS[kind];
        if (matcher.execRe.test(base) || matcher.tokenRe.test(token)) {
          return kind;
        }
      }
      if (isHermesModuleToken(token, base, isPythonModuleArg)) {
        return 'hermes';
      }
      if (isGrokbotSubpathToken(token, base)) {
        return 'grokbot';
      }
      // Also allow explicit sub-path like .../codex/cli.js
      for (const kind of AGENT_KINDS) {
        if (kind === 'hermes' || kind === 'grokbot') {
          continue;
        }
        const segmentRe = new RegExp(
          `(?:^|[\\\\/])${kind}(?:-(?:cli|agent|code|bot))?[\\\\/][^\\\\/]+\\.(?:mjs|cjs|js|py|ts)$`,
          'i',
        );
        if (segmentRe.test(token)) {
          return kind;
        }
      }

      if (isShellCommandArg) {
        if (depth === 0 && /\s/.test(token)) {
          return classifyProcessInternal(
            { pid: NaN, name: '', commandLine: token },
            excludedPids,
            depth + 1,
          );
        }
        const baseLower = base.toLowerCase();
        if (isLauncherExecutable(baseLower)) {
          isPythonLauncher = isPythonExecutable(baseLower);
          isNodeLikeLauncher = NODE_LIKE_EXECUTABLES.has(baseLower);
          continue;
        }
        break;
      }

      const baseLower = base.toLowerCase();
      if (isLauncherExecutable(baseLower)) {
        if (isPythonExecutable(baseLower)) {
          isPythonLauncher = true;
        }
        if (NODE_LIKE_EXECUTABLES.has(baseLower)) {
          isNodeLikeLauncher = true;
        }
        continue;
      }

      if (isPythonModuleArg || (!isLoaderFlag && ANY_SCRIPT_EXT_RE.test(base))) {
        break;
      }
    }
  }

  return null;
}

export function classifyProcess(proc, excludedPids = new Set()) {
  return classifyProcessInternal(proc, excludedPids, 0);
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
