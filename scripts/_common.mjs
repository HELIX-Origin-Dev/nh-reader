import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const IS_WIN = process.platform === 'win32';
export const DEV_PORT = 5174;
export const DEV_URL = `http://localhost:${DEV_PORT}`;

const ANSI = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
};

function ts() {
  return new Date().toISOString().slice(11, 19);
}

export const log = {
  info(scope, msg) {
    console.log(`${ANSI.dim}[${ts()}]${ANSI.reset} ${ANSI.cyan}[${scope}]${ANSI.reset} ${msg}`);
  },
  ok(scope, msg) {
    console.log(`${ANSI.dim}[${ts()}]${ANSI.reset} ${ANSI.green}[${scope}]${ANSI.reset} ${msg}`);
  },
  warn(scope, msg) {
    console.warn(`${ANSI.dim}[${ts()}]${ANSI.reset} ${ANSI.yellow}[${scope}]${ANSI.reset} ${msg}`);
  },
  error(scope, msg) {
    console.error(`${ANSI.dim}[${ts()}]${ANSI.reset} ${ANSI.red}[${scope}]${ANSI.reset} ${msg}`);
  },
};

/**
 * Resolves a Node CLI tool directly to its `.js` entrypoint inside `node_modules`
 * so we NEVER need `cmd.exe` or `shell: true` on Windows (zero DEP0190 warnings,
 * zero orphaned grandchild processes on Ctrl+C / window close).
 */
const DIRECT_JS_BINS = {
  tsc: 'typescript/bin/tsc',
  vite: 'vite/bin/vite.js',
  electron: 'electron/cli.js',
  'electron-builder': 'electron-builder/cli.js',
};

export function resolveInvocation(toolOrCmd, args = []) {
  if (DIRECT_JS_BINS[toolOrCmd]) {
    const scriptPath = path.join(ROOT_DIR, 'node_modules', DIRECT_JS_BINS[toolOrCmd]);
    if (fs.existsSync(scriptPath)) {
      return { command: process.execPath, finalArgs: [scriptPath, ...args] };
    }
  }
  return { command: toolOrCmd, finalArgs: args };
}

export function spawnProcess(toolOrCmd, args = [], opts = {}) {
  const { command, finalArgs } = resolveInvocation(toolOrCmd, args);
  return spawn(command, finalArgs, {
    cwd: opts.cwd || ROOT_DIR,
    stdio: opts.stdio || 'inherit',
    shell: false,
    env: { ...process.env, ...(opts.env || {}) },
  });
}

export function killProcessTree(child) {
  if (!child || !child.pid || child.killed) return;
  try {
    if (IS_WIN) {
      spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // process already exited
  }
}

export function runCommand(toolOrCmd, args = [], opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawnProcess(toolOrCmd, args, opts);
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve(code);
      else reject(new Error(`Command "${toolOrCmd} ${args.join(' ')}" exited with code ${code}`));
    });
  });
}

export function parseFlag(name, fallback = undefined) {
  const argv = process.argv.slice(2);
  const prefix = `--${name}=`;
  const hit = argv.find((a) => a.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);

  const exactIdx = argv.indexOf(`--${name}`);
  if (exactIdx !== -1) {
    const next = argv[exactIdx + 1];
    if (next !== undefined && !next.startsWith('--')) {
      return next;
    }
    return true;
  }

  const npmConfigKey = `npm_config_${name.replace(/-/g, '_')}`;
  if (process.env[npmConfigKey]) {
    return process.env[npmConfigKey];
  }

  return fallback;
}

export function removeDirSafe(relPath) {
  const full = path.join(ROOT_DIR, relPath);
  if (fs.existsSync(full)) {
    fs.rmSync(full, { recursive: true, force: true });
    return true;
  }
  return false;
}
