import { log, parseFlag, runCommand } from '../_common.mjs';

const target = parseFlag('target', 'all');
if (target === 'all' || target === 'renderer') {
  log.info('check::type', 'Type-checking renderer (tsconfig.json)...');
  await runCommand('tsc', ['--noEmit', '-p', 'tsconfig.json']);
}
if (target === 'all' || target === 'electron') {
  log.info('check::type', 'Type-checking Electron + shared (tsconfig.electron.json)...');
  await runCommand('tsc', ['--noEmit', '-p', 'tsconfig.electron.json']);
}
log.ok('check::type', 'TypeScript checks passed with zero errors.');
