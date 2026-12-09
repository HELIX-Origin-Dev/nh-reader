import { DEV_URL, killProcessTree, log, runCommand, spawnProcess } from '../_common.mjs';

log.info('dev::start', 'Building Electron main & preload bundle...');
await runCommand('tsc', ['-p', 'tsconfig.electron.json']);

log.info('dev::start', `Starting Vite (${DEV_URL}) + Electron...`);
const viteProc = spawnProcess(process.execPath, ['scripts/dev/renderer.mjs']);
const electronProc = spawnProcess(process.execPath, ['scripts/dev/wait-and-electron.mjs']);

let shuttingDown = false;
function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  killProcessTree(electronProc);
  killProcessTree(viteProc);
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

electronProc.on('exit', (code) => {
  log.info('dev::start', `Electron closed (code ${code ?? 0}). Stopping Vite dev server...`);
  shutdown(code ?? 0);
});

viteProc.on('exit', (code) => {
  if (!shuttingDown) {
    log.error('dev::start', `Vite dev server exited unexpectedly (code ${code ?? 1}).`);
    shutdown(code ?? 1);
  }
});
