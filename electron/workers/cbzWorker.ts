import { parentPort, workerData } from 'node:worker_threads';
import { writeCbzArchive, type CbzEntry } from '../services/cbzWriter';

interface CbzWorkerPayload {
  outputPath: string;
  entries: Array<{ name: string; data: Uint8Array }>;
}

if (parentPort) {
  try {
    const payload = workerData as CbzWorkerPayload;
    const entries: CbzEntry[] = payload.entries.map((e) => ({
      name: e.name,
      data: Buffer.from(e.data.buffer, e.data.byteOffset, e.data.byteLength),
    }));
    const bytes = writeCbzArchive(payload.outputPath, entries);
    parentPort.postMessage({ ok: true, bytes });
  } catch (err) {
    parentPort.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
