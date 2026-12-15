import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Analysis } from '../src/renderer/lib/analysis.js';
import { START, arrowsFor, describeLine, ending, formatScore, isValidFen } from '../src/renderer/lib/position.js';
import { clampInteger, optionValue, parseInfo, suggestedHash, withOption } from '../src/renderer/lib/uci.js';

const engine = {
  name: 'SF', path: 'sf.exe',
  default: [
    { name: 'Threads', type: 'spin', default: 1, min: '1', max: '1024' },
    { name: 'Ponder', type: 'check', default: true },
    { name: 'MultiPV', type: 'spin', default: 1, min: '1', max: '256' },
    { name: 'UCI_ShowWDL', type: 'check', default: false },
    { name: 'Path', type: 'string', default: '<empty>' },
  ],
  options: [{ name: 'Threads', type: 'spin', value: 4 }],
};

test('righe di valutazione', () => {
  assert.deepEqual(parseInfo('info depth 16 seldepth 20 multipv 2 score cp -31 wdl 100 800 100 nodes 5 nps 9 time 1 pv e2e4 e7e5'), {
    depth: 16, seldepth: 20, multipv: 2, cp: -31, wdl: { win: 100, draw: 800, loss: 100 },
    nodes: 5, nps: 9, time: 1, moves: ['e2e4', 'e7e5'],
  });
  assert.equal(parseInfo('info depth 9 score mate -3 pv e2e4').mate, -3);
  for (const l of ['info depth 16 currmove e2e4', 'info string ciao', 'bestmove e2e4',
    'info depth 2 score cp 1 pv e2e4', 'info depth 9 score cp 1 lowerbound pv e2e4', 'info depth 0 score mate 0']) {
    assert.equal(parseInfo(l), null, l);
  }
});

test('opzioni: si salvano solo quelle cambiate', () => {
  assert.equal(optionValue(engine, 'threads'), 4);
  assert.equal(optionValue({ ...engine, options: [{ name: 'Ponder', value: false }] }, 'Ponder'), false);
  assert.deepEqual(withOption(engine, 'Threads', 1), []);
  assert.deepEqual(withOption(engine, 'Ponder', false)[1], { name: 'Ponder', type: 'check', value: false });
  assert.deepEqual(withOption(engine, 'Path', ''), engine.options);
  assert.equal(clampInteger('99', 1, 16, 4), 16);
  assert.equal(clampInteger('', 1, 16, 4), 4);
  assert.deepEqual([512, 4096, 16000, 65536].map(suggestedHash), [64, 512, 1024, 1024]);
});

test('varianti e punteggi', () => {
  assert.deepEqual(describeLine(START, ['e2e4', 'e7e5', 'g1f3']).map((m) => m.label + m.san), ['1.e4', 'e5', '2.Nf3']);
  const castle = 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 7';
  assert.deepEqual(describeLine(castle, ['e8h8', 'e1a1', 'a1a9']).map((m) => m.label + m.san), ['7...O-O', '8.O-O-O']);
  assert.equal(formatScore({ cp: 34 }, 'white'), '+0.3');
  assert.equal(formatScore({ cp: 34 }, 'black'), '-0.3');
  assert.equal(formatScore({ cp: -3 }, 'white'), '0.0');
  assert.equal(formatScore({ mate: -3 }, 'black'), '#3');
  assert.deepEqual(arrowsFor([{ cp: 30, moves: ['e2e4'] }, { cp: 25, moves: ['d2d4'] }, { cp: -900, moves: ['a2a4'] }]).map((a) => a.dest), ['e4', 'd4']);
  assert.ok(isValidFen(START));
  assert.ok(!isValidFen('ciao'));
  assert.equal(ending('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'draw');
  assert.equal(ending('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'), 'checkmate');
});

function setup() {
  const sent = [], seen = [];
  const a = new Analysis((m) => sent.push(m.ucicmd?.trim() ?? m.msgtype), (c) => seen.push(c));
  const reply = (...lines) => lines.forEach((l) => a.receive({ msgtype: 'uci.ack', data: l }));
  const take = () => sent.splice(0);
  return { a, seen, reply, take };
}

test('analisi: una ricerca alla volta, opzioni inviate solo se cambiate', () => {
  const { a, seen, reply, take } = setup();
  a.start({ fen: 'A', depth: 18, lines: 3, engine });
  assert.deepEqual(take(), ['setup.boot-engine']);
  a.receive({ msgtype: 'setup.boot-engine-ack' });
  reply('uciok', 'readyok');
  assert.deepEqual(take(), ['uci', 'isready', 'setoption name Threads value 4', 'setoption name UCI_ShowWDL value true',
    'setoption name MultiPV value 3', 'position fen A', 'go depth 18']);

  a.start({ fen: 'B', depth: 18, lines: 3, engine });
  a.start({ fen: 'C', depth: 18, lines: 1, engine: { ...engine, options: [] } });
  assert.deepEqual(take(), ['stop']);
  seen.length = 0;
  reply('info depth 12 score cp 5 pv e2e4'); // ancora della posizione precedente
  assert.equal(seen.length, 0);
  reply('bestmove e2e4');
  assert.deepEqual(take(), ['setoption name MultiPV value 1', 'setoption name Threads value 1', 'position fen C', 'go depth 18']);
  reply('info depth 12 score cp 5 pv e2e4');
  assert.equal(seen.at(-1).info.cp, 5);

  a.stop();
  reply('bestmove e2e4');
  assert.equal(a.state, 'ready');
  a.release();
  assert.deepEqual(take(), ['stop', 'setup.release-engine']);
  assert.equal(a.state, 'off');
});

test('analisi: altro motore, motore chiuso, avvio non riuscito', () => {
  const { a, seen, take } = setup();
  a.start({ fen: 'A', depth: 5, lines: 1, engine });
  a.receive({ msgtype: 'setup.boot-engine-error' });
  assert.equal(seen.at(-1).error, 'boot');
  a.start({ fen: 'A', depth: 5, lines: 1, engine });
  a.receive({ msgtype: 'setup.engine-exited', data: 'taken' });
  assert.deepEqual(seen.at(-1), { state: 'off', error: 'taken' });
  take();
  a.start({ fen: 'A', depth: 5, lines: 1, engine: { ...engine, path: 'b.exe' } });
  assert.deepEqual(take(), ['setup.boot-engine']);
});

test('analisi: un motore che non risponde si lascia', async () => {
  const sent = [], seen = [];
  const a = new Analysis((m) => sent.push(m.msgtype), (c) => seen.push(c), 20);
  a.start({ fen: 'A', depth: 5, lines: 1, engine });
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(sent, ['setup.boot-engine', 'setup.release-engine']);
  assert.deepEqual(seen.at(-1), { state: 'off', error: 'boot_timeout' });
});
