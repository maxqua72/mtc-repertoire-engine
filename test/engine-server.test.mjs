import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createEngineServer } from '../src/main/engine-server.js';
import { MAX_WORKERS, enginesFor, workersFor } from '../src/main/policy.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const fake = path.join(dir, 'fake-engine.mjs');
const missing = path.join(dir, 'missing.exe');
const ORIGIN = 'https://www.mindthecheck.com';
const TOKEN = 'segreto';

let server, port, config, spawned, clients, free;

beforeEach(async () => {
  spawned = []; clients = []; free = 32 * 1024 ** 3;
  config = {
    engines: [{
      name: 'Fake 1.0', path: fake, file: 'fake-engine.mjs',
      default: [{ name: 'Threads', type: 'spin', min: '1', max: '8' }],
      options: [{ name: 'SyzygyPath', type: 'string', value: 'D:\\tb' }],
    }, { name: 'Rotto', path: missing, default: [], options: [] }],
    'current-engine': 0,
  };
  server = createEngineServer({
    port: 0, token: TOKEN, getConfig: () => config, isApprovedPath: (p) => p === fake, freeMemory: () => free,
    spawnEngine: (file, args, opts) => {
      const child = file === missing ? spawn(file, args, opts) : spawn(process.execPath, [file], opts);
      spawned.push({ file, child });
      return child;
    },
  });
  port = await server.listen();
});
afterEach(async () => {
  await server.close();
});

function connect({ type = 'external', origin = ORIGIN, token, host = '127.0.0.1', v, worker } = {}) {
  const ws = new WebSocket(`ws://${host}:${port}?client-type=${type}${token ? '&token=' + token : ''}${v ? '&v=' + v : ''}${worker ? '&worker=1' : ''}`, origin ? { origin } : {});
  const seen = [];
  const client = {
    ws, seen,
    closed: new Promise((resolve) => ws.on('close', (code, reason) => resolve(String(reason)))),
    send: (m) => ws.send(JSON.stringify(m)),
    uci: (c) => client.send({ msgtype: 'uci', ucicmd: c + '\n' }),
    until: async (test) => {
      for (let i = 0; i < 300; i++) {
        const hit = seen.find(test);
        if (hit) return hit;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('timeout, ricevuti: ' + JSON.stringify(seen));
    },
  };
  ws.on('message', (d) => seen.push(JSON.parse(d)));
  ws.on('error', () => {});
  clients.push(client);
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(client));
    ws.once('error', reject);
  });
}
const type = (t) => (m) => m.msgtype === t;
const line = (l) => (m) => m.msgtype === 'uci.ack' && m.data === l;

test('rifiuta siti estranei e finte finestre interne', async () => {
  await assert.rejects(connect({ origin: 'https://evil.com' }), /403/);
  await assert.rejects(connect({ origin: null }), /403/);
  await assert.rejects(connect({ type: 'internal' }), /403/);
  await assert.rejects(connect({ type: 'internal', token: 'altro' }), /403/);
  await assert.rejects(connect({ type: 'altro' }), /403/);
});

test('non si raggiunge dalla rete', async () => {
  const lan = Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal);
  if (!lan) return;
  await assert.rejects(connect({ host: lan.address }), /ECONNREFUSED|ETIMEDOUT/);
});

test('flusso completo della versione web in linea', async () => {
  const web = await connect();
  web.send({ msgtype: 'setup.get-current-engine' });
  const { data } = await web.until(type('setup.get-current-engine-ack'));
  assert.deepEqual(data, { name: 'Fake 1.0', options: [] });
  web.send({ msgtype: 'setup.boot-engine', engine: { ...data, path: 'C:\\Windows\\System32\\calc.exe' } });
  await web.until(type('setup.boot-engine-ack'));
  assert.deepEqual(spawned.map((s) => s.file), [fake]);
  web.uci('uci');
  await web.until(line('uciok')); // arrivata spezzata
  await web.until(line('info string got setoption name SyzygyPath value D:\\tb'));
  web.uci('setoption name Debug Log File value x');
  web.uci('go depth 5');
  await web.until(line('info string got go depth 5'));
  assert.ok(!web.seen.some((m) => String(m.data).includes('Debug Log File value')));
});

test('i comandi riservati alla finestra non valgono per il web', async () => {
  const web = await connect();
  web.send({ msgtype: 'setup.test-engine', data: { path: fake, file: 'x' } });
  web.send({ msgtype: 'setup.reboot-engine', engine: { path: fake }, mode: 'local' });
  web.send({ msgtype: 'setup', cmd: 'start-engine', engine: { path: fake } });
  web.ws.send('non json'); web.ws.send('null'); web.ws.send('"start"');
  web.send({ msgtype: 'setup.get-available-engines' });
  const list = await web.until(type('setup.get-available-engines-ack'));
  assert.ok(!JSON.stringify(list).includes('fake-engine'));
  assert.equal(spawned.length, 0);
});

test('motore assente o sconosciuto: chiude senza cadere', async () => {
  for (const name of ['Rotto', 'Sconosciuto']) {
    const web = await connect();
    web.send({ msgtype: 'setup.boot-engine', engine: { name } });
    assert.equal(await web.closed, 'Engine not available');
  }
  config.engines = undefined;
  const web = await connect();
  web.send({ msgtype: 'setup.get-current-engine' });
  assert.equal(await web.closed, 'No engine configured');
});

test('chiusa la pagina il motore si ferma', async () => {
  const web = await connect();
  web.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  await web.until(type('setup.boot-engine-ack'));
  const exited = new Promise((r) => spawned[0].child.once('close', r));
  web.ws.close();
  await exited;
});

test('un solo motore alla volta, il client escluso viene avvisato', async () => {
  const a = await connect(), b = await connect();
  a.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  await a.until(type('setup.boot-engine-ack'));
  a.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  b.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  await b.until(type('setup.boot-engine-ack'));
  assert.equal(await a.closed, 'Engine taken by another client');
  assert.equal(spawned.filter((s) => s.child.exitCode === null).length, 1);
});

test('finestra interna: prova, avvio e uso locale', async () => {
  const win = await connect({ type: 'internal', origin: 'file://', token: TOKEN });
  win.send({ msgtype: 'setup.test-engine', data: { path: 'C:\\altro.exe', file: 'altro.exe' } });
  await win.until(type('setup.test-engine-error'));
  win.send({ msgtype: 'setup.test-engine', data: { path: fake, file: 'f' } });
  const { data } = await win.until(type('setup.test-engine-ack'));
  assert.equal(data.name, 'Fake 1.0');
  assert.deepEqual(data.default.map((o) => o.name), ['Threads', 'Debug Log File']);

  // L'analisi dalla finestra prende il motore, ma il web puo' riprenderselo
  const web = await connect();
  web.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  await web.until(type('setup.boot-engine-ack'));
  win.send({ msgtype: 'setup.boot-engine', engine: { path: fake } });
  assert.equal(await web.closed, 'Engine taken by another client');
  await win.until(type('setup.boot-engine-ack'));
  const late = await connect();
  late.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  await late.until(type('setup.boot-engine-ack'));
  assert.equal((await win.until(type('setup.engine-exited'))).data, 'taken');
});

const openWindow = () => connect({ type: 'internal', origin: 'file://', token: TOKEN });
const bootWeb = async (options) => {
  const web = await connect(options);
  web.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  await web.until(type('setup.boot-engine-ack'));
  return web;
};
const state = (test) => (m) => m.msgtype === 'setup.status' && test(m.data);

test('la finestra conosce lo stato del collegamento, il web no', async () => {
  const win = await openWindow();
  await win.until(state((s) => !s.connected));
  const web = await bootWeb({ v: 2 });
  await win.until(state((s) => s.connected && s.live && s.host === 'mindthecheck.com' && s.engine === 'Fake 1.0' && !s.searching));
  web.uci('go depth 20');
  await win.until(state((s) => s.searching && s.depth === 12 && s.nps === 4100000));
  web.uci('stop');
  await win.until(state((s) => s.engine && !s.searching && s.depth === 12));
  win.seen.length = 0;
  web.ws.close();
  await win.until(state((s) => !s.connected && !s.engine));
  assert.ok(!web.seen.some(type('setup.status')));
});

test('impostazioni cambiate con MindTheCheck collegato', async () => {
  const web = await bootWeb({ v: 2 });
  web.uci('go infinite');
  await web.until(line('info string got go infinite'));
  config = structuredClone(config);
  config.engines[0].options = [
    { name: 'SyzygyPath', type: 'string', value: 'E:\\tb' }, { name: 'Threads', type: 'spin', value: 4 },
  ];
  server.configChanged();
  const { data } = await web.until(type('setup.engine-options'));
  assert.deepEqual(data, { name: 'Fake 1.0', options: [{ name: 'Threads', type: 'spin', value: 4 }] });
  // I percorsi li invia il server, ma solo a motore fermo
  const changed = line('info string got setoption name SyzygyPath value E:\\tb');
  web.uci('stop');
  await web.until(line('bestmove e2e4'));
  assert.ok(!web.seen.some(changed));
  web.uci('isready');
  await web.until(changed);
  assert.equal(spawned.length, 1);
});

test('motore cambiato o rimosso con MindTheCheck collegato', async () => {
  const web = await bootWeb({ v: 2 });
  config = { ...config, 'current-engine': 1 };
  server.configChanged();
  await web.until(type('setup.current-engine-changed'));
  web.ws.close();

  // La versione precedente dell'app web continua finche' il motore esiste
  const old = await bootWeb();
  server.configChanged();
  assert.equal(old.ws.readyState, WebSocket.OPEN);
  config = { engines: [], 'current-engine': 0 };
  server.configChanged();
  assert.equal(await old.closed, 'No engine configured');
  assert.ok(!old.seen.some(type('setup.current-engine-changed')));
});

test('provare un nuovo motore non interrompe MindTheCheck', async () => {
  const win = await openWindow(), web = await bootWeb();
  win.send({ msgtype: 'setup.test-engine', data: { path: fake, file: 'f' } });
  await win.until(type('setup.test-engine-ack'));
  web.uci('isready');
  await web.until(line('info string got isready'));
});

test('la finestra lascia il motore', async () => {
  const win = await openWindow();
  win.send({ msgtype: 'setup.boot-engine', engine: { path: fake } });
  await win.until(type('setup.boot-engine-ack'));
  const exited = new Promise((r) => spawned[0].child.once('close', r));
  win.send({ msgtype: 'setup.release-engine' });
  await exited;
  assert.ok(!win.seen.some(type('setup.engine-exited')));
});

test('messaggi troppo grandi', async () => {
  const web = await connect();
  web.ws.send('x'.repeat(70000));
  await web.closed;
  assert.ok(await connect());
});

const bootWorker = async () => {
  const w = await connect({ worker: true });
  w.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  return w;
};
const running = () => spawned.filter((s) => s.child.exitCode === null).length;

test('motori in piu\' per la stessa pagina', async () => {
  const web = await bootWeb();
  assert.equal((await web.until(type('setup.connected'))).data.workers, MAX_WORKERS);
  const pool = await Promise.all(Array.from({ length: 3 }, bootWorker));
  for (const w of pool) await w.until(type('setup.boot-engine-ack'));
  assert.equal(running(), 4);
  // ognuno risponde al suo collegamento
  pool[0].uci('position fen uno'); pool[1].uci('position fen due');
  await pool[0].until(line('info string got position fen uno'));
  await pool[1].until(line('info string got position fen due'));
  assert.ok(!pool[0].seen.some(line('info string got position fen due')));
  assert.ok(!web.seen.some(line('info string got position fen uno')));
  // stesse regole del principale
  pool[0].uci('setoption name Debug Log File value C:\\x');
  pool[0].uci('setoption name Threads value 1');
  await pool[0].until(line('info string got setoption name Threads value 1'));
  assert.ok(!pool[0].seen.some((m) => String(m.data).includes('Debug Log File value')));
  // chiuso uno, si ferma solo il suo
  const gone = new Promise((r) => spawned[1].child.once('close', r));
  pool[0].ws.close();
  await gone;
  assert.equal(running(), 3);
  // chiusa la pagina si fermano tutti
  const all = Promise.all(spawned.slice(2).map((s) => new Promise((r) => s.child.once('close', r))));
  web.ws.close();
  await Promise.all([pool[1].closed, pool[2].closed, all]);
  assert.equal(running(), 0);
});

test('la finestra sa quanti motori lavorano insieme', async () => {
  const win = await openWindow();
  await bootWeb({ v: 2 });
  await win.until(state((d) => d.engine && d.live && !d.pool && d.engines === 0));
  const web = await bootWeb({ v: 3 });
  await win.until(state((d) => d.pool && d.engines === 0));
  const pool = await Promise.all([bootWorker(), bootWorker()]);
  for (const w of pool) { await w.until(type('setup.boot-engine-ack')); w.uci('go depth 5'); }
  await win.until(state((d) => d.engines === 2 && d.nps === 8200000 && d.depth === null));
  win.seen.length = 0;
  for (const w of pool) w.ws.close();
  await win.until(state((d) => d.engines === 0 && !d.searching));
  web.ws.close();
  assert.deepEqual([undefined, 1, 4, 11].map((n) => enginesFor(n)), [1, 1, 4, 8]);
});

test('con poca memoria libera partono meno motori', async () => {
  const gb = 1024 ** 3;
  assert.deepEqual([1, 2, 3.3, 5, 32].map((n) => workersFor(n * gb)), [0, 0, 2, 5, 8]);
  assert.deepEqual([enginesFor(11, 5), enginesFor(4, 5), enginesFor(11, 0)], [5, 4, 1]);
  free = 3.3 * gb;
  const win = await openWindow();
  const web = await bootWeb({ v: 3 });
  assert.equal((await web.until(type('setup.connected'))).data.workers, 2);
  await win.until(state((d) => d.available === 2));
  const a = await bootWorker();
  await a.until(type('setup.boot-engine-ack'));
  free = 2.5 * gb; // l'ha occupata il primo: il secondo parte lo stesso
  const b = await bootWorker();
  await b.until(type('setup.boot-engine-ack'));
  assert.equal(await (await bootWorker()).closed, 'Engine not available');
});

test('i motori in piu\' hanno un limite e servono solo a chi usa il principale', async () => {
  const early = await bootWorker();
  assert.equal(await early.closed, 'Engine not available');
  const web = await bootWeb();
  const other = await connect({ worker: true, origin: 'https://mindthecheck.com' });
  other.send({ msgtype: 'setup.boot-engine', engine: { name: 'Fake 1.0' } });
  assert.equal(await other.closed, 'Engine not available');
  const pool = await Promise.all(Array.from({ length: MAX_WORKERS + 1 }, bootWorker));
  assert.equal(await Promise.race(pool.map((w) => w.closed)), 'Engine not available');
  assert.equal(running(), MAX_WORKERS + 1);
  assert.ok(!web.seen.some(type('setup.boot-engine-error')));
});

test('se la finestra prende il motore si chiudono anche quelli in piu\'', async () => {
  const win = await openWindow();
  const web = await bootWeb();
  const w = await bootWorker();
  await w.until(type('setup.boot-engine-ack'));
  const gone = new Promise((r) => spawned[1].child.once('close', r));
  w.uci('go depth 5');
  await win.until(state((d) => d.searching && d.nps === 4100000));
  win.send({ msgtype: 'setup.boot-engine', engine: { path: fake } });
  await win.until(type('setup.boot-engine-ack'));
  await Promise.all([web.closed, w.closed, gone]);
  assert.equal(running(), 1);
});
