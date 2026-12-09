import { DEV_URL, log, parseFlag, runCommand } from '../_common.mjs';

const isProd = Boolean(parseFlag('prod', false));
const env = isProd ? { NODE_ENV: 'production' } : { VITE_DEV_SERVER_URL: DEV_URL };
log.info('dev::electron', isProd ? 'Starting NH Reader (production bundle)...' : `Starting NH Reader (dev -> ${DEV_URL})...`);
await runCommand('electron', ['.'], { env });
