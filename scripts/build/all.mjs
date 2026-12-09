import { log, runCommand } from '../_common.mjs';

log.info('build:all', 'Running full Electron + Renderer build...');
await runCommand('node', ['scripts/build/electron.mjs']);
await runCommand('node', ['scripts/build/renderer.mjs']);
log.ok('build:all', 'All bundles built cleanly.');
