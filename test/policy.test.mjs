import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedOrigin, filterExternalCommand, publicEngine, textOptionCommands, optionChanges,
  resolveExternalEngine, parseUciOption, lineSplitter, sanitizeConfig, MAX_COMMAND,
} from '../src/main/policy.js';

const engine = {
  name: 'SF', path: 'C:\\motori\\sf.exe', file: 'sf.exe',
  default: [
    { name: 'Threads', type: 'spin', default: 1, min: '1', max: '8' },
    { name: 'Ponder', type: 'check', default: false },
    { name: 'Style', type: 'combo', default: 'Solid', vars: ['Solid', 'Risky'] },
    { name: 'Debug Log File', type: 'string', default: '' },
    { name: 'SyzygyPath', type: 'string', default: '' },
  ],
  options: [
    { name: 'Threads', type: 'spin', value: 4 },
    { name: 'SyzygyPath', type: 'string', value: 'D:\\tb' },
  ],
};

test('origini', () => {
  assert.ok(isAllowedOrigin('https://www.mindthecheck.com'));
  for (const o of [undefined, '', 'null', 'file://', 'http://www.mindthecheck.com',
    'https://www.mindthecheck.com.evil.com', 'https://evil.com', 'http://localhost:5173']) {
    assert.equal(isAllowedOrigin(o), false, String(o));
  }
  assert.ok(isAllowedOrigin('http://localhost:5173', { dev: true }));
  assert.ok(isAllowedOrigin('http://localhost:5174', { extra: ['http://localhost:5174'] }));
  assert.equal(isAllowedOrigin('http://localhost.evil.com', { dev: true }), false);
});

test('comandi ammessi', () => {
  const ok = (c, out = c) => assert.equal(filterExternalCommand(c + '\n', engine), out);
  ok('uci'); ok('stop'); ok('go depth 18'); ok('isready');
  ok('position fen rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1 moves ', 'position fen rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1 moves');
  ok('setoption name Threads value 8'); ok('setoption name Ponder value true');
  ok('setoption name Style value Risky'); ok('setoption name Clear Hash');
  ok('setoption name UCI_ShowWDL value true'); // non dichiarata ma comune
});

test('comandi rifiutati', () => {
  for (const c of [
    'setoption name Debug Log File value C:\\x.bat', 'setoption name debug  log  file value x',
    'setoption name SyzygyPath value \\\\evil\\share', 'setoption name Threads value 999',
    'setoption name Threads value 1 name Debug Log File value x', 'setoption name EvalFile value x',
    'setoption name Style value Altro', 'setoption\tname Debug Log File value x',
    'export_net x.nnue', 'bench 16 1 13 file.txt', 'go\nsetoption name Debug Log File value x',
    'go\rquit', 'go\0', '', 'position ' + 'x'.repeat(MAX_COMMAND), 42, null,
  ]) assert.equal(filterExternalCommand(c, engine), null, String(c).slice(0, 60));
});

test('nessun percorso verso il web', () => {
  const pub = JSON.stringify(publicEngine(engine));
  assert.equal(pub, '{"name":"SF","options":[{"name":"Threads","type":"spin","value":4}]}');
  assert.deepEqual(textOptionCommands(engine), ['setoption name SyzygyPath value D:\\tb']);
});

test('differenze tra le opzioni', () => {
  const after = { ...engine, options: [{ name: 'Ponder', type: 'check', value: true }, engine.options[1]] };
  assert.deepEqual(optionChanges(engine, after), {
    web: [{ name: 'Ponder', type: 'check', value: true }, { name: 'Threads', type: 'spin', value: 1 }], text: [],
  });
  assert.deepEqual(optionChanges(engine, engine), { web: [], text: [] });
});

test('motore solo tra quelli configurati', () => {
  const a = { name: 'X', path: 'a' }, b = { name: 'X', path: 'b' }, c = { name: 'Y', path: 'c' };
  const config = { engines: [a, b, c], 'current-engine': 1 };
  assert.equal(resolveExternalEngine(config, { name: 'X', path: 'calc.exe' }), b);
  assert.equal(resolveExternalEngine(config, { name: 'Y' }), c);
  assert.equal(resolveExternalEngine(config, {}), b);
  assert.equal(resolveExternalEngine(config, { name: 'Z', path: 'calc.exe' }), null);
  assert.equal(resolveExternalEngine({}, undefined), null);
});

test('configurazione dalla finestra', () => {
  const ok = { name: 'A', path: 'scelto' };
  assert.deepEqual(
    sanitizeConfig({ engines: [ok, { name: 'B', path: 'altro' }, null], 'current-engine': 0, 'allowed-origins': ['x'] }, (p) => p === 'scelto'),
    { engines: [ok], 'current-engine': 0 }
  );
  assert.deepEqual(sanitizeConfig({ language: 'en' }, () => false).language, 'en');
  assert.equal('language' in sanitizeConfig({ language: 'xx' }, () => false), false);
});

test('lettura del motore', () => {
  assert.deepEqual(parseUciOption('option name Style type combo default Solid var Solid var Risky').vars, ['Solid', 'Risky']);
  assert.deepEqual(parseUciOption('option name Contempt type spin default -5 min -100 max 100'),
    { name: 'Contempt', type: 'spin', default: -5, min: '-100', max: '100' });
  const lines = [];
  const feed = lineSplitter((l) => lines.push(l));
  feed('uc'); feed('iok\r\nread'); feed('yok\n\n');
  assert.deepEqual(lines, ['uciok', 'readyok']);
});
