/**
 * Regole di sicurezza del server locale. Solo funzioni pure: niente rete,
 * niente processi, cosi' si possono provare con `npm test`.
 *
 * Il server e' raggiungibile da qualunque pagina web aperta nel browser
 * dell'utente: tutto quello che arriva da un client "external" va trattato
 * come non fidato, anche quando l'origine e' quella giusta.
 */

// Siti che possono collegarsi. Altre origini si aggiungono a mano in
// config.json con la chiave "allowed-origins" (utile per lo sviluppo).
export const DEFAULT_ORIGINS = [
  'https://www.mindthecheck.com',
  'https://mindthecheck.com',
];

// Motori in piu' che una pagina puo' avviare, oltre al principale: Cerca linee analizza piu' posizioni insieme
export const MAX_WORKERS = 8;

const GB = 1024 ** 3;
const WORKER_MEMORY = 0.6 * GB; // Stockfish 19 con 128 MB di memoria per le posizioni ne occupa circa 530
const KEEP_FREE = 2 * GB;       // per il resto del computer

/** Quanti motori in piu' si possono avviare con questa memoria libera (in byte) */
export const workersFor = (free) => Math.max(0, Math.min(MAX_WORKERS, Math.floor((free - KEEP_FREE) / WORKER_MEMORY)));

/**
 * Come Cerca linee usa i processori scelti: un motore per posizione, un processore ciascuno (stessa regola dell'app web).
 * available: quanti motori permette la memoria; uno solo non serve, c'e' gia' il principale.
 */
export const enginesFor = (threads, available = MAX_WORKERS) => Math.max(1, Math.min(Number(threads) || 1, available, MAX_WORKERS));

// Dimensione massima di un messaggio e di un singolo comando UCI
export const MAX_MESSAGE = 64 * 1024;
export const MAX_COMMAND = 16 * 1024;

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function isAllowedOrigin(origin, { extra = [], dev = false } = {}) {
  if (typeof origin !== 'string' || !origin) return false;
  if (DEFAULT_ORIGINS.includes(origin)) return true;
  if (Array.isArray(extra) && extra.includes(origin)) return true;
  return dev && LOCAL_ORIGIN.test(origin);
}

// Comandi UCI che una pagina web puo' inviare. Restano fuori quelli non
// standard che leggono o scrivono file (bench, export_net, ...).
const EXTERNAL_COMMANDS = new Set([
  'uci', 'isready', 'ucinewgame', 'position', 'go', 'stop', 'ponderhit', 'quit',
]);

// Opzioni che l'app web invia sempre, anche se il motore non le dichiara
const COMMON_OPTIONS = new Set([
  'threads', 'hash', 'multipv', 'use nnue', 'uci_analysemode', 'uci_showwdl',
]);

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

function isAllowedOption(name, value, engine) {
  if (same(name, 'Clear Hash')) return value === undefined;
  if (value === undefined) return false;
  const def = (engine?.default ?? []).find((d) => same(d.name, name));
  if (!def) {
    return COMMON_OPTIONS.has(name.toLowerCase()) && /^(true|false|\d{1,9})$/.test(value);
  }
  switch (def.type) {
    case 'check':
      return /^(true|false)$/.test(value);
    case 'spin': {
      if (!/^-?\d{1,15}$/.test(value)) return false;
      const n = Number(value);
      const min = def.min === undefined ? -Infinity : Number(def.min);
      const max = def.max === undefined ? Infinity : Number(def.max);
      return n >= min && n <= max;
    }
    case 'combo':
      return (def.vars ?? []).some((v) => same(v, value));
    default:
      // Le opzioni di testo sono percorsi di file (log, tablebase, reti):
      // le imposta il server con i valori salvati dall'utente.
      return false;
  }
}

/**
 * Restituisce il comando da passare al motore, ripulito, oppure null se una
 * pagina web non puo' inviarlo.
 */
export function filterExternalCommand(raw, engine) {
  if (typeof raw !== 'string' || raw.length > MAX_COMMAND) return null;
  const line = raw.replace(/[\r\n]+$/, '');
  // Un solo comando per messaggio, solo ASCII stampabile
  if (!/^[\x20-\x7e]+$/.test(line)) return null;
  const cmd = line.trim().replace(/ +/g, ' ');
  const verb = cmd.split(' ', 1)[0];
  if (EXTERNAL_COMMANDS.has(verb)) return cmd;
  if (verb !== 'setoption') return null;
  const match = cmd.match(/^setoption name (.+?)(?: value (.+))?$/);
  if (!match || !isAllowedOption(match[1], match[2], engine)) return null;
  return cmd;
}

const optionType = (engine, opt) =>
  (engine.default ?? []).find((d) => same(d.name, opt.name))?.type ?? opt.type;

/** Quello che una pagina web puo' sapere di un motore: niente percorsi. */
export function publicEngine(engine) {
  return {
    name: engine.name,
    options: (engine.options ?? []).filter((o) => optionType(engine, o) !== 'string'),
  };
}

/** Comandi per le opzioni di testo salvate, che il server imposta da solo. */
export function textOptionCommands(engine) {
  return (engine.options ?? [])
    .filter((o) => optionType(engine, o) === 'string')
    .map((o) => `setoption name ${o.name} value ${o.value}`)
    .filter((c) => !/[\r\n]/.test(c));
}

/**
 * Differenza tra le opzioni salvate prima e dopo una modifica. Un'opzione tolta
 * e' tornata al valore predefinito del motore, che va inviato.
 * `web`: opzioni per la pagina web; `text`: comandi che il server invia da solo.
 */
export function optionChanges(before, after) {
  const value = (o) => JSON.stringify(o?.value);
  const list = [];
  for (const o of after.options ?? []) {
    const old = (before.options ?? []).find((b) => same(b.name, o.name));
    if (value(old) !== value(o)) list.push(o);
  }
  for (const o of before.options ?? []) {
    if ((after.options ?? []).some((a) => same(a.name, o.name))) continue;
    const def = (after.default ?? []).find((d) => same(d.name, o.name));
    if (def) list.push({ name: o.name, type: def.type, value: def.default });
  }
  const changed = { ...after, options: list };
  return { web: publicEngine(changed).options, text: textOptionCommands(changed) };
}

const LANGUAGES = ['it', 'en'];

/**
 * Motore scelto da una pagina web: solo tra quelli configurati e solo per
 * nome. Un percorso inviato dal client viene ignorato. A parita' di nome
 * vince il motore corrente.
 */
export function resolveExternalEngine(config, requested) {
  const engines = config?.engines ?? [];
  const current = engines[config?.['current-engine'] ?? 0];
  const name = requested?.name;
  if (!name) return current ?? null;
  if (current?.name === name) return current;
  return engines.find((e) => e.name === name) ?? null;
}

/** Legge una riga "option name ..." del motore. */
export function parseUciOption(line) {
  const match = line.match(
    /option name ([\w\s]+) type (\w+) default (\S*)(?: min (-?\w*) max (-?\w*))?(?: (var .*))?/
  );
  if (!match) return null;
  let value = match[3];
  if (match[2] === 'spin') value = Number(value);
  else if (match[2] === 'check') value = value === 'true';
  const option = { name: match[1], type: match[2], default: value, min: match[4], max: match[5] };
  if (match[2] === 'combo' && match[6]) {
    option.vars = match[6].match(/var (\S+)/g).map((v) => v.replace('var ', ''));
  }
  return option;
}

/**
 * Ricompone le righe: un blocco letto da stdout puo' finire a meta' riga.
 */
export function lineSplitter(onLine) {
  let rest = '';
  return (chunk) => {
    const parts = (rest + chunk).split(/\r?\n/);
    rest = parts.pop();
    for (const line of parts) if (line) onLine(line);
  };
}

/**
 * Controlla la configurazione inviata dalla finestra: passano solo le chiavi
 * previste e i motori scelti dall'utente con la finestra di apertura file.
 */
export function sanitizeConfig(data, isApprovedPath) {
  const result = {};
  if (Array.isArray(data?.engines)) {
    result.engines = data.engines.filter(
      (e) => e && typeof e.name === 'string' && typeof e.path === 'string' && isApprovedPath(e.path)
    );
  }
  if (Number.isInteger(data?.['current-engine']) && data['current-engine'] >= 0) {
    result['current-engine'] = data['current-engine'];
  }
  if (LANGUAGES.includes(data?.language)) result.language = data.language;
  return result;
}
