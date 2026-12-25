import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Link, PATIENCE } from '../src/renderer/lib/link.js';
import { createEngineServer } from '../src/main/engine-server.js';

const wait = async (condition, text) => {
  for (let i = 0; i < 300; i++) {
    if (condition()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('timeout: ' + text);
};

test('la finestra si ricollega da sola e ritrova lo stato di MindTheCheck', async () => {
  const token = 'segreto';
  const server = createEngineServer({ port: 0, token, getConfig: () => ({ engines: [] }), isApprovedPath: () => false });
  const port = await server.listen();
  const seen = [];
  const events = [];
  const link = new Link(`ws://127.0.0.1:${port}?client-type=internal&token=${token}`, {
    onMessage: (m) => { if (m.msgtype === 'setup.status') seen.push(m.data.connected); },
    onDown: () => events.push('down'), onUp: () => events.push('up'), onSilent: () => events.push('silent'),
  }, WebSocket);
  await wait(() => seen.length, 'primo stato');
  assert.equal(seen.at(-1), false);
  // cade come durante una sospensione, e intanto MindTheCheck si collega
  link.socket.terminate();
  const web = new WebSocket(`ws://127.0.0.1:${port}?client-type=external&v=2`, { origin: 'https://www.mindthecheck.com' });
  await wait(() => seen.at(-1) === true, 'stato dopo il ricollegamento');
  assert.deepEqual(events, ['up', 'down', 'up']);
  web.terminate();
  await wait(() => seen.at(-1) === false, 'MindTheCheck scollegato');
  clearTimeout(link.retry);
  link.connect = () => {};
  await server.close();
  clearTimeout(link.retry);
  clearTimeout(link.silence);
});

/** Socket finti, comandati dal test */
class Fake {
  static all = [];
  constructor() { this.readyState = 0; this.sent = []; Fake.all.push(this); }
  open() { this.readyState = 1; this.onmessage({ data: '{"msgtype":"setup.connected"}' }); }
  drop() { this.readyState = 3; this.onclose(); }
  send(data) { this.sent.push(JSON.parse(data)); }
}

test('avvisa solo se il server non risponde per davvero, e continua a provare', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    Fake.all = [];
    const events = [];
    const link = new Link('x', { onMessage: () => {}, onDown: () => events.push('down'), onUp: () => events.push('up'), onSilent: () => events.push('silent') }, Fake);
    const last = () => Fake.all.at(-1);
    link.send({ a: 1 }); // non ancora collegata: non va in errore
    last().open();
    link.send({ a: 2 });
    assert.deepEqual(last().sent, [{ a: 2 }]);
    // un'interruzione breve non si nota
    last().drop();
    mock.timers.tick(0);
    last().open();
    mock.timers.tick(PATIENCE * 2);
    assert.deepEqual(events, ['up', 'down', 'up']);
    // il server e' fermo
    last().drop();
    for (let t = 0; t < 20000; t += 100) {
      if (last().readyState === 0) last().drop();
      mock.timers.tick(100);
    }
    assert.deepEqual(events.slice(3), ['down', 'silent']);
    assert.ok(Fake.all.length > 8 && Fake.all.length < 20, String(Fake.all.length));
    // riparte
    if (last().readyState !== 0) mock.timers.tick(2000);
    last().open();
    assert.equal(events.at(-1), 'up');
  } finally {
    mock.timers.reset();
  }
});

test('un server che accetta e chiude subito non viene tempestato', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    Fake.all = [];
    const events = [];
    new Link('x', { onMessage: () => {}, onDown: () => events.push('down'), onUp: () => events.push('up'), onSilent: () => events.push('silent') }, Fake);
    for (let t = 0; t < 10000; t += 50) {
      const socket = Fake.all.at(-1);
      if (socket.readyState === 0) { socket.readyState = 1; socket.onopen?.(); socket.drop(); }
      mock.timers.tick(50);
    }
    assert.deepEqual(events, ['silent']);
    assert.ok(Fake.all.length < 12, String(Fake.all.length));
  } finally {
    mock.timers.reset();
  }
});

test('tornando alla finestra riprova subito, senza aprire due collegamenti', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    Fake.all = [];
    const link = new Link('x', { onMessage: () => {}, onDown: () => {}, onUp: () => {}, onSilent: () => {} }, Fake);
    link.check();
    assert.equal(Fake.all.length, 1); // si sta gia' collegando
    Fake.all[0].open();
    link.check();
    assert.equal(Fake.all.length, 1); // gia' collegata
    Fake.all[0].drop();
    link.check();
    assert.equal(Fake.all.length, 2);
    mock.timers.tick(10000);
    assert.equal(Fake.all.length, 2);
  } finally {
    mock.timers.reset();
  }
});
