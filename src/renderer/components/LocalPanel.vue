<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { formatNumber, formatSpeed, t } from '../i18n.js';
import { analyze, clearAnalysis, currentEngine, releaseEngine, stopAnalysis, store } from '../store.js';
import { START, arrowsFor, ending, formatScore, isValidFen, turnOf } from '../lib/position.js';
import { findOption } from '../lib/uci.js';
import { local } from '../local.js';
import Board from './Board.vue';
import NumberField from './NumberField.vue';
import PvLine from './PvLine.vue';

const orientation = ref('white');
const typed = ref(local.fen);
const history = shallowRef([]);
const valid = computed(() => isValidFen(typed.value.trim()));
const view = computed(() => store.analysis);
const turn = computed(() => turnOf(local.fen));
const over = computed(() => ending(local.fen));
const lines = computed(() => view.value.lines.filter(Boolean));
const busy = computed(() => ['booting', 'searching'].includes(view.value.state));
const shapes = computed(() => arrowsFor(lines.value));
const maxLines = computed(() => Math.min(Number(findOption(currentEngine.value.default, 'MultiPV')?.max) || 1, 10));

const wdl = computed(() => {
  const w = view.value.wdl;
  if (!w) return null;
  const [white, black] = turn.value === 'white' ? [w.win, w.loss] : [w.loss, w.win];
  return { white: white / 10, draw: w.draw / 10, black: black / 10 };
});
const percent = (n) => (n >= 9 ? Math.round(n) : '');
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

// Chi torna a "Con MindTheCheck" non ha bisogno che il motore resti acceso
onBeforeUnmount(releaseEngine);
</script>

<template>
  <div>
    <label class="d-block mb-3">
      <span class="hint">{{ t('fen') }}</span>
      <input v-model="typed" type="text" class="form-control fen" :class="{ 'is-invalid': !valid }" spellcheck="false">
      <span v-if="!valid" class="invalid-feedback">{{ t('fen_invalid') }}</span>
    </label>

    <div class="top">
      <div>
        <Board :fen="local.fen" :last-move="local.lastMove" :shapes="shapes" :orientation="orientation" @move="play" />
        <div class="tools">
          <button type="button" class="btn btn-plain" :title="t('back')" :aria-label="t('back')" :disabled="!history.length" @click="back">
            <svg viewBox="0 0 16 16"><path d="m10 3-5 5 5 5"/></svg></button>
          <button type="button" class="btn btn-plain" :title="t('start_position')" :aria-label="t('start_position')"
            :disabled="local.fen === START" @click="show(START)">
            <svg viewBox="0 0 16 16"><path d="M4 3v10M12 3 6.5 8l5.5 5"/></svg></button>
          <button type="button" class="btn btn-plain" :title="t('flip')" :aria-label="t('flip')"
            @click="orientation = orientation === 'white' ? 'black' : 'white'">
            <svg viewBox="0 0 16 16"><path d="M5 13V3M2.5 5.5 5 3l2.5 2.5M11 3v10M8.5 10.5 11 13l2.5-2.5"/></svg></button>
        </div>
      </div>

      <div class="side">
        <div class="score">{{ over ? t(over) : lines[0] ? formatScore(lines[0], turn) : '–' }}</div>
        <div class="hint details"><div v-for="d in details" :key="d">{{ d }}</div></div>
        <div class="wdl" :class="{ empty: !wdl }"
          :title="wdl ? t('wdl', { w: Math.round(wdl.white), d: Math.round(wdl.draw), b: Math.round(wdl.black) }) : ''">
          <template v-if="wdl">
            <span :style="{ width: wdl.white + '%' }">{{ percent(wdl.white) }}</span>
            <span class="draw" :style="{ width: wdl.draw + '%' }">{{ percent(wdl.draw) }}</span>
            <span class="black" :style="{ width: wdl.black + '%' }">{{ percent(wdl.black) }}</span>
          </template>
        </div>
        <label class="setting"><span>{{ t('depth') }}</span><NumberField v-model="local.depth" :max="100" /></label>
        <label v-if="maxLines > 1" class="setting"><span>{{ t('lines') }}</span><NumberField v-model="local.lines" :max="maxLines" /></label>
        <button v-if="busy" type="button" class="btn btn-plain w-100 mt-3" @click="stopAnalysis">
          {{ t(view.state === 'booting' ? 'preparing' : 'stop') }}</button>
        <button v-else type="button" class="btn btn-main w-100 mt-3" :disabled="!!over || !valid" @click="run">{{ t('analyze') }}</button>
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
.tools { display: flex; gap: 6px; margin-top: 8px; }
.tools .btn { padding: 4px 14px; line-height: 1; }
.tools svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; }
.side { flex: 1; min-width: 0; max-width: 320px; }
.score { font-size: 2.25rem; font-weight: 700; line-height: 1.2; color: var(--mtc-score); font-variant-numeric: tabular-nums; }
.details { min-height: 3.75rem; font-variant-numeric: tabular-nums; }
.wdl { display: flex; height: 20px; margin: 8px 0; border: 1px solid var(--mtc-border-strong); font-size: 0.75rem; line-height: 18px; text-align: center; }
.wdl.empty { visibility: hidden; }
.wdl span { overflow: hidden; transition: width 0.3s; }
.wdl .draw { background: #d4d4d4; }
.wdl .black { background: #565e64; color: #fff; }
.lines { margin-top: 16px; }
</style>
