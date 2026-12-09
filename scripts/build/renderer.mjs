import { log, runCommand } from '../_common.mjs';

log.info('build::renderer', 'Building React + Modular SCSS renderer via Vite...');
await runCommand('vite', ['build']);
log.ok('build::renderer', 'Renderer build complete.');
