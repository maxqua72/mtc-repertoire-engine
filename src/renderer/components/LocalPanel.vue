<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { formatNumber, formatSpeed, t } from '../i18n.js';
import { analyze, clearAnalysis, currentEngine, localBusy, releaseEngine, stopAnalysis, store } from '../store.js';
import { START, arrowsFor, ending, formatScore, isValidFen, turnOf, whiteChances } from '../lib/position.js';
import { findOption } from '../lib/uci.js';
import { local } from '../local.js';
import Board from './Board.vue';
import EvalGauge from './EvalGauge.vue';
import Icon from './Icon.vue';
import NumberField from './NumberField.vue';
import PvLine from './PvLine.vue';
import WdlBar from './WdlBar.vue';

const orientation = ref('white');
const typed = ref(local.fen);
const history = shallowRef([]);
const valid = computed(() => isValidFen(typed.value.trim()));
const view = computed(() => store.analysis);
const turn = computed(() => turnOf(local.fen));
const over = computed(() => ending(local.fen));
const lines = computed(() => view.value.lines.filter(Boolean));
const busy = localBusy;
const shapes = computed(() => arrowsFor(lines.value));
const maxLines = computed(() => Math.min(Number(findOption(currentEngine.value.default, 'MultiPV')?.max) || 1, 10));
const score = computed(() => (over.value ? t(over.value) : lines.value[0] ? formatScore(lines.value[0], turn.value) : '–'));
const chances = computed(() => {
  if (over.value === 'checkmate') return turn.value === 'white' ? -1 : 1;
  return lines.value[0] ? whiteChances(lines.value[0], turn.value) : undefined;
});

const wdl = computed(() => {
  const w = view.value.wdl;
  if (!w) return null;
  const [white, black] = turn.value === 'white' ? [w.win, w.loss] : [w.loss, w.win];
  return { white: white / 10, draw: w.draw / 10, black: black / 10 };
});
const details = computed(() => [
  view.value.depth && `${t('depth')} ${view.value.depth}`,
  view.value.nodes && t('positions', { n: formatNumber(view.value.nodes) }),
  view.value.nps && t('speed', { speed: formatSpeed(view.value.nps) }),
].filter(Boolean));

function run() {
  if (over.value) stopAnalysis();
  else analyze(local.fen, local.depth, Math.min(local.lines, maxLines.value));
}

/** Cambia posizione; con `go` la nuova posizione si analizza subito. */
function show(fen, { lastMove, remember = true, go = false } = {}) {
  if (remember) history.value = [...history.value, { fen: local.fen, lastMove: local.lastMove }];
  Object.assign(local, { fen, lastMove });
  typed.value = fen;
  clearAnalysis();
  if (go) run();
  else stopAnalysis();
}
const play = ({ fen, from, to }) => show(fen, { lastMove: [from, to], go: true });

function back() {
  const { fen, lastMove } = history.value.at(-1);
  history.value = history.value.slice(0, -1);
  show(fen, { lastMove, remember: false, go: busy.value });
}

watch(typed, (text) => {
  const fen = text.trim();
  if (fen !== local.fen && isValidFen(fen)) show(fen);
});
// Linee e profondita' nuove si applicano all'analisi in corso
watch(() => [local.depth, local.lines], () => { if (busy.value) run(); });

// La scacchiera segue la finestra, come nella versione 1.0: la larghezza
// lascia posto alla colonna della valutazione, l'altezza ai pulsanti sotto.
const root = ref(null);
const row = ref(null);
const size = ref(320);
function fit() {
  const main = root.value?.closest('main');
  if (!main || !row.value) return;
  const width = root.value.clientWidth - 20 - 24 - 250;
  const top = row.value.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
  const height = main.clientHeight - top - 52;
  size.value = Math.max(240, Math.min(720, Math.floor(Math.min(width, height) / 8) * 8));
}
let observer;
onMounted(() => {
  observer = new ResizeObserver(fit);
  observer.observe(root.value.closest('main'));
  fit();
});
onBeforeUnmount(() => observer?.disconnect());

// Chi torna a "Con MindTheCheck" non ha bisogno che il motore resti acceso
onBeforeUnmount(releaseEngine);
</script>

<template>
  <div ref="root">
    <label class="d-block mb-3">
      <span class="hint">{{ t('fen') }}</span>
      <input v-model="typed" type="text" class="form-control fen" :class="{ 'is-invalid': !valid }" spellcheck="false">
      <span v-if="!valid" class="invalid-feedback">{{ t('fen_invalid') }}</span>
    </label>

    <div class="top">
      <div>
        <div ref="row" class="board-row">
          <Board :fen="local.fen" :last-move="local.lastMove" :shapes="shapes" :orientation="orientation" :size="size" @move="play" />
          <EvalGauge :chances="chances" :orientation="orientation" :label="score" :height="size" />
        </div>
        <div class="tools">
          <button type="button" class="btn btn-plain" :title="t('back')" :aria-label="t('back')" :disabled="!history.length" @click="back">
            <Icon name="back" /></button>
          <button type="button" class="btn btn-plain" :title="t('start_position')" :aria-label="t('start_position')"
            :disabled="local.fen === START" @click="show(START)"><Icon name="start" /></button>
          <button type="button" class="btn btn-plain" :title="t('flip')" :aria-label="t('flip')"
            @click="orientation = orientation === 'white' ? 'black' : 'white'"><Icon name="flip" /></button>
        </div>
      </div>

      <div class="side">
        <div class="score-row">
          <span class="score" :class="{ working: busy }">{{ score }}</span>
          <Icon v-if="busy" name="working" :size="22" class="spinner" />
        </div>
        <div class="hint details"><div v-for="d in details" :key="d">{{ d }}</div></div>
        <WdlBar :wdl="wdl" />
        <label class="setting"><span>{{ t('depth') }}</span><NumberField v-model="local.depth" :max="100" /></label>
        <label v-if="maxLines > 1" class="setting"><span>{{ t('lines') }}</span><NumberField v-model="local.lines" :max="maxLines" /></label>
        <button v-if="busy" type="button" class="btn btn-plain w-100 mt-3 action" @click="stopAnalysis">
          <Icon :name="view.state === 'booting' ? 'working' : 'stop'" /> {{ t(view.state === 'booting' ? 'preparing' : 'stop') }}</button>
        <button v-else type="button" class="btn btn-main w-100 mt-3 action" :disabled="!!over || !valid" @click="run">
          <Icon name="play" /> {{ t('analyze') }}</button>
        <p v-if="!busy && store.web.engine" class="hint mt-2 mb-0">{{ t('takes_engine') }}</p>
      </div>
    </div>

    <div class="lines">
      <PvLine v-for="line in lines" :key="line.multipv" :fen="local.fen" :line="line" @play="play" />
    </div>
  </div>
</template>

<style scoped>
.fen { font-family: ui-monospace, Consolas, monospace; font-size: 0.8125rem; }
.top { display: flex; gap: 24px; }
.board-row { display: flex; gap: 6px; }
.tools { display: flex; gap: 6px; margin-top: 8px; }
.tools .btn { padding: 5px 14px; line-height: 1; }
.side { flex: 1; min-width: 230px; max-width: 320px; }
.score-row { display: flex; align-items: center; gap: 10px; }
.score { font-size: 2.25rem; font-weight: 700; line-height: 1.2; color: var(--mtc-score); font-variant-numeric: tabular-nums; }
.spinner { color: var(--mtc-score); }
.details { min-height: 3.75rem; font-variant-numeric: tabular-nums; }
.action { display: flex; align-items: center; justify-content: center; gap: 8px; }
.lines { margin-top: 16px; }
</style>
