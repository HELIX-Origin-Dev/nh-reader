import { DEV_PORT, log, runCommand } from '../_common.mjs';

log.info('dev::renderer', `Launching Vite dev server on http://localhost:${DEV_PORT}...`);
await runCommand('vite', ['--host', '127.0.0.1', '--port', String(DEV_PORT), '--strictPort']);
