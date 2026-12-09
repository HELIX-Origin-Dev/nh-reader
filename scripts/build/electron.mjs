import { log, runCommand } from '../_common.mjs';

log.info('build::electron', 'Compiling Electron main & preload TypeScript...');
await runCommand('tsc', ['-p', 'tsconfig.electron.json']);
log.ok('build::electron', 'Electron build complete.');
