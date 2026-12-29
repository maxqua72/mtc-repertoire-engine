import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MAX_MESSAGE, workersFor, isAllowedOrigin, filterExternalCommand, publicEngine,
  textOptionCommands, optionChanges, resolveExternalEngine, parseUciOption, lineSplitter,
} from './policy.js';

const QUIT_TIMEOUT = 2000;
const TEST_TIMEOUT = 15000;
const STATUS_INTERVAL = 500; // durante l'analisi arrivano decine di righe al secondo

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
 * Una pagina collegata al motore principale puo' aprire altri collegamenti con worker=1: ognuno ha una copia
 * dello stesso motore, fino a MAX_WORKERS se la memoria libera basta. Vivono solo finche' il principale resta alla stessa pagina.
 *
 * @param getConfig  configurazione corrente ({engines, 'current-engine', ...})
 * @param isApprovedPath  vero se l'utente ha scelto quel file dalla finestra
 */
export function createEngineServer({
  port, token, getConfig, isApprovedPath, dev = false, spawnEngine = spawn, freeMemory = os.freemem,
}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });
  let current = null; // { child, owner, engine, expectedExit, exited, searching, depth, nps, pending }
  const workers = new Map(); // ws -> run
  // Si decide prima di avviare il primo: poi la memoria libera cala per colpa loro
  let allowed = 0;
  const capacity = () => (workers.size ? allowed : (allowed = workersFor(freeMemory())));
  const children = new Set();
  let queue = Promise.resolve();

  const send = (ws, message) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  };
  const isExternal = (ws) => ws.clientType === 'external';
  const runOf = (ws) => (ws.worker ? workers.get(ws) : (current?.owner === ws ? current : undefined));

  // --- Stato per la finestra ---------------------------------------------

  function status() {
    const web = [...wss.clients].filter((c) => isExternal(c) && !c.worker && c.readyState === WebSocket.OPEN);
    const run = current && isExternal(current.owner) ? current : null;
    const page = run?.owner ?? web.at(-1);
    // con piu' motori insieme la velocita' e' la somma; la profondita' cambia da uno all'altro e non si dice
    const busy = (run ? [run, ...workers.values()] : []).filter((r) => r.searching);
    const speeds = busy.map((r) => r.nps).filter((n) => n);
    return {
      connected: web.length > 0,
      host: page?.host ?? null,
      // falso: versione dell'app web che legge le impostazioni solo al collegamento
      live: !!page?.live,
      engine: run?.engine.name ?? null,
      path: run?.engine.path ?? null,
      searching: busy.length > 0,
      // la pagina sa usare piu' motori insieme (dalla versione 3), e quanti ne ha avviati oltre al principale
      pool: !!page?.pool,
      engines: run ? workers.size : 0,
      available: capacity(),
      depth: workers.size ? null : run?.depth ?? null,
      nps: speeds.length ? speeds.reduce((a, b) => a + b, 0) : run?.nps ?? null,
    };
  }

  let statusTimer = null;
  let closing = false;
  function pushStatus() {
    clearTimeout(statusTimer);
    statusTimer = null;
    if (closing) return;
    const message = { msgtype: 'setup.status', data: status() };
    for (const c of wss.clients) if (!isExternal(c)) send(c, message);
  }
  function pushStatusSoon() {
    statusTimer ??= setTimeout(pushStatus, STATUS_INTERVAL);
  }

  function trackAnalysis(run, line) {
    if (line.startsWith('bestmove')) {
      run.searching = false;
      pushStatus();
    } else if (run.searching && line.startsWith('info ')) {
      const depth = line.match(/ depth (\d+)/);
      const nps = line.match(/ nps (\d+)/);
      if (depth) run.depth = Number(depth[1]);
      if (nps) run.nps = Number(nps[1]);
      if (depth || nps) pushStatusSoon();
    }
  }

  // --- Processo del motore ---------------------------------------------

  function startProcess(owner, engine, onLine) {
    // windowsHide: niente finestra nera; cwd: alcuni motori cercano reti e
    // libri nella propria cartella
    const child = spawnEngine(engine.path, [], {
      cwd: path.dirname(engine.path), windowsHide: true, shell: false,
    });
    const run = { child, owner, engine, expectedExit: false, searching: false };
    children.add(child);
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
      children.delete(child);
      if (workers.get(owner) === run) {
        workers.delete(owner);
        pushStatusSoon();
      }
      if (current === run) {
        closeWorkers();
        current = null;
        pushStatusSoon(); // non subito: forse ne sta partendo un altro
      }
      if (run.expectedExit) return;
      if (isExternal(owner)) owner.close(1011, 'Engine terminated');
      else send(owner, { msgtype: 'setup.engine-exited' });
    });
    return run;
  }

  async function stopRun(run) {
    run.expectedExit = true;
    run.child.stdin.write('quit\n');
    const timer = setTimeout(() => run.child.kill(), QUIT_TIMEOUT);
    await run.exited;
    clearTimeout(timer);
  }

  // La chiusura del collegamento ferma il suo motore
  function closeWorkers() {
    for (const c of wss.clients) if (c.worker) c.close(1000, 'Engine not available');
  }

  async function stopCurrent(nextOwner, reason = 'Engine taken by another client') {
    const run = current;
    if (!run) return;
    closeWorkers();
    await stopRun(run);
    if (current === run) current = null;
    // Chi usava il motore non ricevera' piu' risposte: meglio chiudere, cosi'
    // l'app web torna al motore interno
    if (run.owner === nextOwner) return;
    if (isExternal(run.owner)) run.owner.close(1000, reason);
    else send(run.owner, { msgtype: 'setup.engine-exited', data: 'taken' });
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
        trackAnalysis(run, line);
        send(ws, { msgtype: 'uci.ack', data: line });
      });
      current = run;
      run.started.catch(() => {});
      await run.started;
      pushStatus();
      send(ws, { msgtype: 'setup.boot-engine-ack' });
      configChanged(); // la scelta puo' essere cambiata durante l'avvio
    } catch (err) {
      if (run) run.expectedExit = true;
      refuseBoot(ws, err.message);
    }
  });

  /** Un motore in piu': una copia di quello che la stessa pagina sta gia' usando */
  const bootWorker = (ws) => enqueue(async () => {
    if (ws.readyState !== WebSocket.OPEN || workers.has(ws)) return;
    const main = current;
    if (!main || !isExternal(main.owner) || main.owner.origin !== ws.origin || workers.size >= capacity()) {
      return refuseBoot(ws, 'no main engine or too many engines');
    }
    let run;
    try {
      run = startProcess(ws, main.engine, (line) => {
        if (line.trim() === 'uciok') {
          for (const cmd of textOptionCommands(run.engine)) run.child.stdin.write(cmd + '\n');
        }
        trackAnalysis(run, line);
        send(ws, { msgtype: 'uci.ack', data: line });
      });
      workers.set(ws, run);
      pushStatusSoon();
      run.started.catch(() => {});
      await run.started;
      if (ws.readyState !== WebSocket.OPEN) return void await stopRun(run);
      send(ws, { msgtype: 'setup.boot-engine-ack' });
    } catch (err) {
      workers.delete(ws);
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

  /**
   * Avvia un file appena scelto per leggerne nome e opzioni. Il motore in uso
   * non si tocca: si puo' aggiungerne uno mentre MindTheCheck analizza.
   */
  const testEngine = async (ws, { path: file, file: name }) => {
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
      await stopRun(run);
      if (ok) send(ws, { msgtype: 'setup.test-engine-ack', data: { ...data, name: data.name || name } });
      else fail('not-uci');
    } catch (err) {
      fail(err.message);
    }
  };

  // --- Messaggi --------------------------------------------------------

  const configuredPaths = () => (getConfig().engines ?? []).map((e) => e.path);

  function bootInternal(ws, engine) {
    const known = typeof engine?.path === 'string'
      && (configuredPaths().includes(engine.path) || isApprovedPath(engine.path));
    if (known) bootEngine(ws, engine);
    else refuseBoot(ws, 'engine not configured');
  }

  function onInternalMessage(ws, message) {
    switch (message.msgtype) {
      case 'setup.boot-engine':
        return bootInternal(ws, message.engine);
      case 'setup.release-engine':
        return enqueue(() => (current?.owner === ws ? stopCurrent(ws) : undefined));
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
    if (ws.worker && message.msgtype === 'setup.boot-engine') return bootWorker(ws);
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
        const run = runOf(ws);
        if (!run) return;
        const command = filterExternalCommand(message.ucicmd, run.engine);
        if (command === null) return console.warn('External command ignored');
        if (command === 'quit') run.expectedExit = true;
        // Le opzioni si cambiano solo a motore fermo
        if (run.pending && !run.searching && command !== 'stop') {
          for (const cmd of run.pending) run.child.stdin.write(cmd + '\n');
          run.pending = null;
        }
        run.child.stdin.write(command + '\n');
        if (command.startsWith('go')) {
          Object.assign(run, { searching: true, depth: null, nps: null });
          pushStatusSoon();
        }
      }
    }
  }

  wss.on('connection', (ws) => {
    ws.on('error', (err) => console.error('Client error:', err.message));
    ws.on('close', () => {
      // Senza questo il motore resterebbe a calcolare per nessuno
      pushStatus();
      const worker = workers.get(ws);
      if (worker) enqueue(() => stopRun(worker));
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
    send(ws, isExternal(ws) ? { msgtype: 'setup.connected', data: { workers: capacity() } } : { msgtype: 'setup.connected' });
    pushStatus();
  });

  /**
   * La finestra ha salvato la configurazione: il motore in uso da MindTheCheck
   * si adegua subito, senza interrompere il collegamento.
   */
  function configChanged() {
    const run = current;
    if (!run || !isExternal(run.owner)) return;
    const config = getConfig();
    const engines = config.engines ?? [];
    const updated = engines.find((e) => e.path === run.engine.path);
    const chosen = engines[config['current-engine'] ?? 0];
    if (updated) {
      const { web, text } = optionChanges(run.engine, updated);
      run.engine = updated;
      if (text.length) run.pending = [...(run.pending ?? []), ...text];
      if (web.length) send(run.owner, { msgtype: 'setup.engine-options', data: { name: updated.name, options: web } });
    }
    if (run.owner.live && chosen && chosen.path !== run.engine.path) {
      send(run.owner, { msgtype: 'setup.current-engine-changed' });
    } else if (!updated) {
      const reason = engines.length ? 'Engine not available' : 'No engine configured';
      enqueue(() => (current === run ? stopCurrent(null, reason) : undefined));
    }
    pushStatus();
  }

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
      if (type === 'external') {
        ws.origin = req.headers.origin;
        ws.worker = new URL(req.url, 'ws://localhost').searchParams.get('worker') === '1';
        ws.host = new URL(req.headers.origin).host.replace(/^www\./, '');
        // Dalla versione 2 l'app web accetta cambi di impostazioni e di motore, dalla 3 usa piu' motori insieme
        const version = Number(new URL(req.url, 'ws://localhost').searchParams.get('v'));
        ws.live = version >= 2;
        ws.pool = version >= 3;
      }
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
    configChanged,
    async close() {
      closing = true;
      clearTimeout(statusTimer);
      if (current) current.expectedExit = true;
      for (const child of children) child.kill();
      for (const c of wss.clients) c.terminate();
      await Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
    },
  };
}
