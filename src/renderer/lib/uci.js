/** Lettura delle righe UCI e gestione delle opzioni. Solo funzioni pure. */

const NUMBERS = new Set(['depth', 'seldepth', 'multipv', 'nodes', 'nps', 'time']);
export const MIN_DEPTH = 5;

/** Riga "info ... pv ..." di un motore, oppure null se non e' una valutazione completa. */
export function parseInfo(line) {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info') return null;
  const info = { multipv: 1, moves: [] };
  for (let i = 1; i < tokens.length; i++) {
    const key = tokens[i];
    if (NUMBERS.has(key)) info[key] = parseInt(tokens[++i], 10);
    else if (key === 'cp' || key === 'mate') info[key] = parseInt(tokens[++i], 10);
    else if (key === 'lowerbound' || key === 'upperbound') return null; // valore provvisorio
    else if (key === 'wdl') {
      info.wdl = { win: +tokens[i + 1], draw: +tokens[i + 2], loss: +tokens[i + 3] };
      i += 3;
    } else if (key === 'string') return null;
    else if (key === 'pv') {
      info.moves = tokens.slice(i + 1);
      break;
    }
  }
  if (!(info.depth >= MIN_DEPTH) || (info.cp === undefined && !info.mate) || !info.moves.length) return null;
  return info;
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
export const findOption = (list, name) => (list ?? []).find((o) => same(o.name, name));

/** Valore in uso di un'opzione: quello salvato o quello predefinito del motore. */
export function optionValue(engine, name) {
  return findOption(engine.options, name)?.value ?? findOption(engine.default, name)?.default;
}

/** Nuovo elenco delle opzioni salvate: si tengono solo quelle diverse dal valore predefinito. */
export function withOption(engine, name, value) {
  const def = findOption(engine.default, name);
  const others = (engine.options ?? []).filter((o) => !same(o.name, name));
  if (!def || value === def.default || (def.type === 'string' && value === '')) return others;
  return [...others, { name: def.name, type: def.type, value }];
}

/** Valore intero entro i limiti; `fallback` se non e' un numero. */
export function clampInteger(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (value === '' || value === null || !Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

/** Memoria consigliata, in MB: un ottavo di quella del computer, al massimo 1024. */
export function suggestedHash(memory) {
  return Math.min(1024, 2 ** Math.floor(Math.log2(Math.max(memory / 8, 16))));
}
