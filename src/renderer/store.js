import { computed, reactive, toRaw, watch } from 'vue';
import { locale } from './i18n.js';
import { Analysis } from './lib/analysis.js';
import { Link } from './lib/link.js';
import { optionValue, withOption } from './lib/uci.js';

const PORT = 28080;

export const store = reactive({
  ready: false,
  version: '',
  cpus: 1,
  memory: 0,
  engines: [],
  current: 0,
  testing: false,
  error: null, // chiave del messaggio da mostrare
  web: { connected: false }, // stato del collegamento con MindTheCheck
  analysis: { state: 'off', lines: [], depth: 0, nodes: 0, nps: 0, wdl: null },
});

export const currentEngine = computed(() => store.engines[store.current] ?? null);
// Spento "Motore esterno", la pagina resta collegata ma senza motore
export const webInUse = computed(() => store.web.connected && !!store.web.engine);
// Cerca linee: piu' motori insieme, ognuno con un processore. Il numero scelto non e' quello in uso
export const findingLines = computed(() => webInUse.value && store.web.engines > 1);
export const localBusy = computed(() => ['booting', 'searching'].includes(store.analysis.state));

const plain = (value) => JSON.parse(JSON.stringify(value));
let link;

const send = (message) => link?.send(message);

const analysis = new Analysis(send, ({ state, info, error }) => {
  const view = store.analysis;
  if (state === 'searching' && !info) clearAnalysis();
  view.state = state;
  if (error) store.error = 'error_' + error;
  if (!info) return;
  view.lines[info.multipv - 1] = info;
  if (info.multipv === 1) {
    view.depth = info.depth;
    view.wdl = info.wdl ?? null;
  }
  view.nodes = info.nodes ?? view.nodes;
  view.nps = info.nps ?? view.nps;
});

export function clearAnalysis() {
  Object.assign(store.analysis, { lines: [], depth: 0, nodes: 0, nps: 0, wdl: null });
}

export function analyze(fen, depth, lines) {
  store.error = null;
  clearAnalysis();
  analysis.start({ fen, depth, lines, engine: plain(currentEngine.value) });
}
export const stopAnalysis = () => analysis.stop();
export const releaseEngine = () => analysis.release();

// --- Motori ------------------------------------------------------------------

function save() {
  return window.electron.saveConfigData(JSON.stringify({
    engines: toRaw(store.engines), 'current-engine': store.current, language: locale.language,
  }));
}

export function selectEngine(index) {
  if (index === store.current) return;
  analysis.release();
  clearAnalysis();
  store.error = null;
  store.current = index;
  save();
}

export async function addEngine() {
  const file = await window.electron.openFileDialog();
  if (!file) return;
  store.error = null;
  const known = store.engines.findIndex((e) => e.path === file.path);
  if (known >= 0) {
    selectEngine(known);
    return;
  }
  store.testing = true;
  send({ msgtype: 'setup.test-engine', data: { path: file.path, file: file.name } });
}

function engineTested({ name, path, file, default: defaults }) {
  store.testing = false;
  // Due motori con lo stesso nome non si distinguerebbero
  const names = new Set(store.engines.map((e) => e.name));
  let unique = name;
  for (let i = 2; names.has(unique); i++) unique = `${name} (${i})`;
  store.engines.push({ name: unique, path, file, default: defaults, options: [] });
  selectEngine(store.engines.length - 1);
  save();
}

export function removeEngine(index) {
  if (index === store.current) {
    analysis.release();
    clearAnalysis();
  }
  store.engines.splice(index, 1);
  if (store.current > index || store.current >= store.engines.length) {
    store.current = Math.max(0, store.current - 1);
  }
  save();
}

export const valueOf = (name) => optionValue(currentEngine.value, name);

export function setOptions(options) {
  currentEngine.value.options = options;
  save();
}
export const setOption = (name, value) => setOptions(withOption(currentEngine.value, name, value));

export function setLanguage(language) {
  locale.language = language;
  document.documentElement.lang = language;
  save();
}

// Le prime versioni potevano salvare elenchi mancanti o con voci vuote
const normalize = (engine) => ({
  ...engine,
  default: (engine.default ?? []).filter((o) => o?.name),
  options: (engine.options ?? []).filter((o) => o?.name),
});

// --- Avvio -------------------------------------------------------------------

export async function init() {
  const info = await window.electron.getAppInfo();
  locale.language = info.language;
  document.documentElement.lang = info.language;
  Object.assign(store, {
    version: info.version, cpus: info.cpus, memory: info.memory,
    engines: info.engines.map(normalize), current: Math.min(info.current, Math.max(0, info.engines.length - 1)),
  });

  // Il codice distingue questa finestra dalle pagine web
  const token = await window.electron.getServerToken();
  // Appena collegata, la finestra riceve dal server lo stato di MindTheCheck
  link = new Link(`ws://127.0.0.1:${PORT}?client-type=internal&token=${token}`, {
    onMessage: receive,
    onDown: () => {
      store.web = { connected: false };
      store.testing = false;
      analysis.reset();
    },
    onSilent: () => { store.error = 'error_server'; },
    onUp: () => { if (store.error === 'error_server') store.error = null; },
  });
  // Dopo una sospensione l'utente torna alla finestra: si riprova senza aspettare
  window.addEventListener('focus', () => link.check());
  store.ready = true;

  // Titolo e icona nella barra delle applicazioni, utili con la finestra ridotta
  watch(() => [webInUse.value, !!store.web.searching || localBusy.value, locale.language], ([connected, working]) => {
    window.electron.setActivity({ connected, working });
  }, { immediate: true });
}

function receive(message) {
  if (message.msgtype === 'setup.status') store.web = message.data;
  else if (message.msgtype === 'setup.test-engine-ack') engineTested(message.data);
  else if (message.msgtype === 'setup.test-engine-error') {
    store.testing = false;
    store.error = message.data === 'not-uci' ? 'error_not_uci' : 'error_test';
  } else analysis.receive(message);
}
