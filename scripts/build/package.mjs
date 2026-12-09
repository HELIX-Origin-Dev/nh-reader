import fs from 'node:fs';
import path from 'node:path';
import { log, parseFlag, runCommand } from '../_common.mjs';

const target = String(parseFlag('target', 'win')).toLowerCase();

const TARGET_ARGS = {
  win: ['--win'],
  mac: ['--mac'],
  linux: ['--linux'],
  all: ['--win', '--mac', '--linux'],
};

if (!TARGET_ARGS[target]) {
  log.error('build:package', `Unknown target "${target}". Use --target=win|mac|linux|all`);
  process.exit(1);
}

function parseEnvFileInto(filePath, targetMap) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (val) targetMap[key] = val;
  }
}

/**
 * Loads optional local HELIX Origin Windows signing credentials strictly in-memory
 * from `--signing-env=<path>` or `HELIX_SIGNING_ENV_FILE` (never logged or written to disk).
 */
function loadOptionalSigningEnv() {
  const extraEnv = {};
  const flagVal = parseFlag('signing-env', '');
  const rawInput = String(
    (typeof flagVal === 'string' ? flagVal : '') || process.env.HELIX_SIGNING_ENV_FILE || ''
  ).trim();
  if (!rawInput) {
    if (process.env.WIN_CSC_LINK || process.env.CSC_LINK) {
      log.info('build:package', 'Using Windows code signing certificate from environment variables.');
    } else {
      log.warn(
        'build:package',
        'No Windows signing env configured. Pass --signing-env <path-to-.env-or-folder> or set HELIX_SIGNING_ENV_FILE.'
      );
    }
    return extraEnv;
  }

  if (!fs.existsSync(rawInput)) {
    throw new Error(`Signing env path not found: ${rawInput}`);
  }

  const stat = fs.statSync(rawInput);
  const baseDir = stat.isDirectory() ? rawInput : path.dirname(rawInput);
  const parsed = {};

  if (stat.isDirectory()) {
    parseEnvFileInto(path.join(baseDir, '.env'), parsed);
    parseEnvFileInto(path.join(baseDir, '.env.secrets'), parsed);
  } else {
    parseEnvFileInto(rawInput, parsed);
    parseEnvFileInto(path.join(baseDir, '.env.secrets'), parsed);
  }

  let pfxPath = '';
  if (parsed.WINDOWS_CODESIGN_PFX_PATH) {
    const candidate = path.isAbsolute(parsed.WINDOWS_CODESIGN_PFX_PATH)
      ? parsed.WINDOWS_CODESIGN_PFX_PATH
      : path.resolve(baseDir, parsed.WINDOWS_CODESIGN_PFX_PATH);
    if (fs.existsSync(candidate)) pfxPath = candidate;
  }
  if (!pfxPath) {
    const pfxFile = fs.readdirSync(baseDir).find((f) => f.toLowerCase().endsWith('.pfx'));
    if (pfxFile) pfxPath = path.join(baseDir, pfxFile);
  }

  const password =
    process.env.WIN_CSC_KEY_PASSWORD ||
    parsed.WINDOWS_CODESIGN_PFX_PASSWORD ||
    parsed.WINDOWS_CERTIFICATE_PASSWORD ||
    '';

  if (!pfxPath) throw new Error(`No .pfx certificate file found for signing input: ${rawInput}`);
  if (!password) throw new Error('Windows signing certificate password was not found in .env / .env.secrets.');

  extraEnv.WIN_CSC_LINK = pfxPath;
  extraEnv.WIN_CSC_KEY_PASSWORD = password;
  log.ok('build:package', `Loaded HELIX Origin signing certificate (${path.basename(pfxPath)}) in-memory.`);
  return extraEnv;
}

if (!parseFlag('skip-build', false)) {
  await runCommand('node', ['scripts/build/all.mjs']);
}

const releaseDir = path.join(process.cwd(), 'release');
if (fs.existsSync(releaseDir)) {
  for (const entry of fs.readdirSync(releaseDir)) {
    if (entry.endsWith('.nsis.7z') || entry.includes('__uninstaller')) {
      try {
        fs.rmSync(path.join(releaseDir, entry), { force: true, maxRetries: 3, retryDelay: 200 });
      } catch {
        // ignore if locked
      }
    }
  }
}

const signingEnv = target === 'win' || target === 'all' ? loadOptionalSigningEnv() : {};
log.info('build:package', `Packaging NH Reader for target="${target}"...`);
await runCommand('electron-builder', [...TARGET_ARGS[target], '--publish', 'never'], { env: signingEnv });
log.ok('build:package', `Packaging complete for target="${target}".`);
