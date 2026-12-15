/**
 * Processo del server WebSocket (utilityProcess di Electron). Configurazione,
 * codice della finestra e file scelti dall'utente arrivano solo dal processo
 * principale, mai dai client.
 */
import { createEngineServer } from './engine-server.js';

const PORT = 28080;
const parent = process.parentPort;

let config = {};
const approved = new Set();
let server = null;

parent.on('message', async ({ data }) => {
  if (data.type === 'config') {
    config = data.config;
    server?.configChanged();
  } else if (data.type === 'approve-path') {
    approved.add(data.path);
  } else if (data.type === 'start') {
    config = data.config;
    server = createEngineServer({
      port: PORT,
      token: data.token,
      dev: data.dev,
      getConfig: () => config,
      isApprovedPath: (p) => approved.has(p),
    });
    try {
      await server.listen();
      parent.postMessage({ type: 'server-up' });
    } catch (err) {
      parent.postMessage({ type: 'server-error', code: err.code, message: err.message });
    }
  } else if (data.type === 'stop') {
    await server?.close();
    process.exit(0);
  }
});
