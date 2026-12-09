import { log, parseFlag, removeDirSafe } from '../_common.mjs';

const all = Boolean(parseFlag('all', false));
const dirs = all ? ['dist', 'dist-electron', 'release', 'book'] : ['dist', 'dist-electron'];
for (const d of dirs) {
  if (removeDirSafe(d)) log.ok('clean', `Removed ${d}/`);
}
log.ok('clean', 'Clean complete.');
