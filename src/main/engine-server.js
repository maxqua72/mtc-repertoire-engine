import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MAX_MESSAGE, isAllowedOrigin, filterExternalCommand, publicEngine,
  textOptionCommands, resolveExternalEngine, parseUciOption, lineSplitter,
} from './policy.js';

const QUIT_TIMEOUT = 2000;
const TEST_TIMEOUT = 15000;

const sameToken = (a, b) => {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return y.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Server WebSocket tra i client e il motore.
 *
 * - client "internal": la finestra dell'applicazione, riconosciuta dal codice
 *   segreto creato a ogni avvio;
 * - client "external": l'app web, riconosciuta dall'origine. Puo' avviare solo
 *   i motori gia' configurati e inviare solo comandi UCI senza effetti sui file.
 *
 * @param getConfig  configurazione corrente ({engines, 'current-engine', ...})
 * @param isApprovedPath  vero se l'utente ha scelto quel file dalla finestra
 */
export function createEngineServer({
  port, token, getConfig, isApprovedPath, dev = false, spawnEngine = spawn,
}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });
  let allowInternalOnly = false;
  let current = null; // { child, owner, engine, expectedExit, exited }
  let queue = Promise.resolve();

  const send = (ws, message) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  };
  const isExternal = (ws) => ws.clientType === 'external';

  // --- Processo del motore ---------------------------------------------

  function startProcess(owner, engine, onLine) {
    // windowsHide: niente finestra nera; cwd: alcuni motori cercano reti e
    // libri nella propria cartella
    const child = spawnEngine(engine.path, [], {
      cwd: path.dirname(engine.path), windowsHide: true, shell: false,
    });
    const run = { child, owner, engine, expectedExit: false };
    run.started = new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    run.exited = new Promise((resolve) => {
      child.once('close', resolve);
      child.once('error', () => { if (child.pid === undefined) resolve(); });
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', lineSplitter(onLine));
    child.stderr.resume();
    child.stdin.on('error', () => {}); // EPIPE: il motore e' gia' uscito
    run.exited.then(() => {
      if (current === run) current = null;
      if (run.expectedExit) return;
      if (isExternal(owner)) owner.close(1011, 'Engine terminated');
      else send(owner, { msgtype: 'setup.engine-exited' });
    });
    current = run;
    return run;
  }

  async function stopCurrent(nextOwner) {
    const run = current;
    if (!run) return;
    run.expectedExit = true;
    run.child.stdin.write('quit\n');
    const timer = setTimeout(() => run.child.kill(), QUIT_TIMEOUT);
    await run.exited;
    clearTimeout(timer);
    if (current === run) current = null;
    // Chi usava il motore non ricevera' piu' risposte: meglio chiudere, cosi'
    // l'app web torna al motore interno
    if (run.owner !== nextOwner && isExternal(run.owner)) {
      run.owner.close(1000, 'Engine taken by another client');
    }
  }

  // Gli avvii vanno uno alla volta, altrimenti partono due motori insieme
  const enqueue = (job) => {
    queue = queue.then(job).catch((err) => console.error('Engine error:', err.message));
    return queue;
  };

  const bootEngine = (ws, engine) => enqueue(async () => {
    await stopCurrent(ws);
    if (ws.readyState !== WebSocket.OPEN) return;
    let run;
    try {
      run = startProcess(ws, engine, (line) => {
        if (isExternal(ws) && line.trim() === 'uciok') {
          for (const cmd of textOptionCommands(engine)) run.child.stdin.write(cmd + '\n');
        }
        send(ws, { msgtype: 'uci.ack', data: line });
      });
      run.started.catch(() => {});
      await run.started;
      send(ws, { msgtype: 'setup.boot-engine-ack' });
    } catch (err) {
      if (run) run.expectedExit = true;
      refuseBoot(ws, err.message);
    }
  });

  function refuseBoot(ws, reason) {
    console.error('Boot refused:', reason);
    // Il dettaglio puo' contenere percorsi: solo alla finestra interna
    send(ws, { msgtype: 'setup.boot-engine-error', data: isExternal(ws) ? null : reason });
    if (isExternal(ws)) ws.close(1000, 'Engine not available');
  }

  /** Avvia un file appena scelto per leggerne nome e opzioni. */
  const testEngine = (ws, { path: file, file: name }) => enqueue(async () => {
    await stopCurrent(ws);
    const data = { path: file, file: name, name: '', default: [] };
    const fail = (reason) => send(ws, { msgtype: 'setup.test-engine-error', data: reason });
    try {
      let onUciok;
      const uciok = new Promise((resolve) => { onUciok = resolve; });
      const run = startProcess(ws, data, (line) => {
        const parts = line.trim().split(/\s+/);
        if (parts[0] === 'uciok') onUciok(true);
        else if (parts[0] === 'id' && parts[1] === 'name') data.name = parts.slice(2).join(' ');
        else if (parts[0] === 'option') {
          const option = parseUciOption(line);
          if (option) data.default.push(option);
        }
      });
      run.expectedExit = true;
      await run.started;
      run.child.stdin.write('uci\n');
      let timer;
      const ok = await Promise.race([
        uciok,
        run.exited.then(() => false),
        new Promise((resolve) => { timer = setTimeout(resolve, TEST_TIMEOUT, false); }),
      ]);
      clearTimeout(timer);
      await stopCurrent(ws);
      if (ok) send(ws, { msgtype: 'setup.test-engine-ack', data: { ...data, name: data.name || name } });
      else fail('not-uci');
    } catch (err) {
      fail(err.message);
    }
  });

  // --- Messaggi --------------------------------------------------------

  const configuredPaths = () => (getConfig().engines ?? []).map((e) => e.path);

  function bootInternal(ws, engine) {
    const known = typeof engine?.path === 'string'
      && (configuredPaths().includes(engine.path) || isApprovedPath(engine.path));
    if (known) bootEngine(ws, engine);
    else refuseBoot(ws, 'engine not configured');
  }

  function onInternalMessage(ws, message) {
    const config = getConfig();
    switch (message.msgtype) {
      case 'setup.get-available-engines':
        return send(ws, { msgtype: 'setup.get-available-engines-ack', data: config.engines });
      case 'setup.get-current-engine': {
        const engine = config.engines?.[config['current-engine'] ?? 0];
        return engine && send(ws, { msgtype: 'setup.get-current-engine-ack', data: engine });
      }
      case 'setup.boot-engine':
        return bootInternal(ws, message.engine);
      case 'setup.reboot-engine':
        allowInternalOnly = message.mode === 'local';
        for (const c of wss.clients) {
          if (isExternal(c)) c.close(1000, 'Disconnected by internal client');
        }
        return bootInternal(ws, message.engine);
      case 'setup.test-engine':
        if (typeof message.data?.path !== 'string' || !isApprovedPath(message.data.path)) {
          return send(ws, { msgtype: 'setup.test-engine-error', data: 'file not chosen by the user' });
        }
        return testEngine(ws, message.data);
      case 'uci':
        if (typeof message.ucicmd === 'string' && current?.owner === ws) {
          current.child.stdin.write(message.ucicmd);
        }
    }
  }

  function onExternalMessage(ws, message) {
    const config = getConfig();
    switch (message.msgtype) {
      case 'setup.get-available-engines':
        return send(ws, {
          msgtype: 'setup.get-available-engines-ack', data: (config.engines ?? []).map(publicEngine),
        });
      case 'setup.get-current-engine': {
        const engine = resolveExternalEngine(config);
        // Nessun motore configurato: la versione in linea dell'app web non sa
        // gestire una risposta vuota, la chiusura la riporta al motore interno
        if (!engine) return ws.close(1000, 'No engine configured');
        return send(ws, { msgtype: 'setup.get-current-engine-ack', data: publicEngine(engine) });
      }
      case 'setup.boot-engine': {
        const engine = resolveExternalEngine(config, message.engine);
        return engine ? bootEngine(ws, engine) : refuseBoot(ws, 'engine not configured');
      }
      case 'uci': {
        if (current?.owner !== ws) return;
        const command = filterExternalCommand(message.ucicmd, current.engine);
        if (command === null) return console.warn('External command ignored');
        if (command === 'quit') current.expectedExit = true;
        current.child.stdin.write(command + '\n');
      }
    }
  }

  wss.on('connection', (ws) => {
    if (isExternal(ws) && allowInternalOnly) {
      ws.close(1000, 'Only internal clients are allowed');
      return;
    }
    ws.on('error', (err) => console.error('Client error:', err.message));
    ws.on('close', () => {
      // Senza questo il motore resterebbe a calcolare per nessuno
      if (current?.owner === ws) enqueue(() => (current?.owner === ws ? stopCurrent(ws) : undefined));
    });
    ws.on('message', (raw) => {
      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
      if (message === null || typeof message !== 'object') return;
      if (isExternal(ws)) onExternalMessage(ws, message);
      else onInternalMessage(ws, message);
    });
    send(ws, { msgtype: 'setup.connected' });
  });

  // --- Connessioni -----------------------------------------------------

  function clientTypeOf(req) {
    const query = new URL(req.url, 'ws://localhost').searchParams;
    const type = query.get('client-type');
    if (type === 'internal') return sameToken(query.get('token'), token) ? type : null;
    if (type === 'external') {
      const extra = getConfig()['allowed-origins'];
      return isAllowedOrigin(req.headers.origin, { extra, dev }) ? type : null;
    }
    return null;
  }

  function onUpgrade(req, socket, head) {
    socket.on('error', () => {});
    let type = null;
    try { type = clientTypeOf(req); } catch { /* indirizzo non valido */ }
    if (!type) {
      console.warn('Connection refused, origin:', JSON.stringify(req.headers.origin ?? null));
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.clientType = type;
      wss.emit('connection', ws, req);
    });
  }

  const servers = [];
  const listenOn = (host, listenPort) => new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => { res.writeHead(426).end(); });
    server.on('upgrade', onUpgrade);
    server.once('error', reject);
    server.listen({ host, port: listenPort }, () => {
      server.off('error', reject);
      server.on('error', (err) => console.error('Server error:', err.message));
      servers.push(server);
      resolve(server.address().port);
    });
  });

  return {
    /** Solo loopback: dalla rete il server non si vede. */
    async listen() {
      const bound = await listenOn('127.0.0.1', port);
      // "localhost" puo' voler dire ::1; se IPv6 manca basta 127.0.0.1
      await listenOn('::1', bound).catch((err) => {
        if (err.code === 'EADDRINUSE') throw err;
      });
      return bound;
    },
    async close() {
      if (current) {
        current.expectedExit = true;
        current.child.kill();
      }
      for (const c of wss.clients) c.terminate();
      await Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
    },
  };
}
