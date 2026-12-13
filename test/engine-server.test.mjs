import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createEngineServer } from '../src/main/engine-server.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const fake = path.join(dir, 'fake-engine.mjs');
const missing = path.join(dir, 'missing.exe');
const ORIGIN = 'https://www.mindthecheck.com';
const TOKEN = 'segreto';

let server, port, config, spawned, clients;

beforeEach(async () => {
  spawned = []; clients = [];
  config = {
    engines: [{
      name: 'Fake 1.0', path: fake, file: 'fake-engine.mjs',
      default: [{ name: 'Threads', type: 'spin', min: '1', max: '8' }],
      options: [{ name: 'SyzygyPath', type: 'string', value: 'D:\\tb' }],
    }, { name: 'Rotto', path: missing, default: [], options: [] }],
    'current-engine': 0,
  };
  server = createEngineServer({
    port: 0, token: TOKEN, getConfig: () => config, isApprovedPath: (p) => p === fake,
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

function connect({ type = 'external', origin = ORIGIN, token, host = '127.0.0.1' } = {}) {
  const ws = new WebSocket(`ws://${host}:${port}?client-type=${type}${token ? '&token=' + token : ''}`, origin ? { origin } : {});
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

  const web = await connect();
  win.send({ msgtype: 'setup.reboot-engine', engine: { path: fake }, mode: 'local' });
  assert.equal(await web.closed, 'Disconnected by internal client');
  await win.until(type('setup.boot-engine-ack'));
  const late = await connect();
  assert.equal(await late.closed, 'Only internal clients are allowed');
});

test('messaggi troppo grandi', async () => {
  const web = await connect();
  web.ws.send('x'.repeat(70000));
  await web.closed;
  assert.ok(await connect());
});
