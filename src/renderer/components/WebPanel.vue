<script setup>
import { computed } from 'vue';
import { formatSpeed, t } from '../i18n.js';
import { currentEngine, findingLines, store, valueOf, webInUse as inUse } from '../store.js';
import { MAX_WORKERS, enginesFor } from '../../main/policy.js';
import Icon from './Icon.vue';
import ProcessorMap from './ProcessorMap.vue';

const details = computed(() => {
  const { searching, depth, nps, engines } = store.web;
  if (findingLines.value) return t('searching_lines', { n: engines });
  if (!searching) return t('idle');
  const parts = [depth && t('depth_n', { depth }), nps && t('speed', { speed: formatSpeed(nps) })].filter(Boolean);
  return parts.length ? t('analyzing', { details: parts.join(', ') }) : t('starting');
});
const otherEngine = computed(() =>
  !store.web.live && store.web.engine && store.web.path !== currentEngine.value.path);
// Un numero solo di processori, due usi diversi: si spiega con i valori scelti dall'utente
const uses = computed(() => {
  const threads = Number(valueOf('Threads')) || 1;
  const one = t('use_engine', { threads: threads === 1 ? t('processor') : t('processors', { n: threads }) });
  const n = enginesFor(threads, store.web.available);
  // perche' non sono quanti i processori: il massimo, o la memoria libera
  const many = threads <= n ? 'use_engines' : n < MAX_WORKERS ? 'use_memory' : 'use_max';
  return [
    { name: t('use_one'), text: one, engines: 1, each: threads, now: store.web.searching && !findingLines.value },
    // durante la ricerca contano i motori avviati davvero
    findingLines.value ? { name: t('use_lines'), text: t('use_engines', { n: store.web.engines }), engines: store.web.engines, each: 1, now: true }
    : { name: t('use_lines'), engines: n, each: 1, text: n === 1 ? (threads > 1 ? t('use_single') : one) : t(many, { n }) },
  ];
});
const few = computed(() => enginesFor(valueOf('Threads')) === 1 && store.cpus > 2);
</script>

<template>
  <section class="status" :class="{ on: inUse }" role="status">
    <template v-if="inUse">
      <strong v-if="findingLines" class="finding">{{ t('finding_lines') }}</strong>
      <strong v-else>{{ t('connected', { host: store.web.host }) }}</strong>
      <span class="line">
        <Icon v-if="store.web.searching" name="working" :size="18" />
        <span>{{ details }}</span>
      </span>
      <!-- tra una posizione e l'altra la velocita' manca: la riga resta, il riquadro non cambia altezza -->
      <span v-if="findingLines" class="speed">{{ store.web.searching && store.web.nps ? t('speed_total', { speed: formatSpeed(store.web.nps) }) : '' }}</span>
      <span v-if="otherEngine">{{ t('other_engine', { engine: store.web.engine, chosen: currentEngine.name }) }}</span>
      <span class="hint">{{ t(findingLines ? 'applied_search' : store.web.live ? 'applied_live' : 'applied_later') }}</span>
    </template>
    <template v-else>
      <strong>{{ t('waiting_title') }}</strong>
      <span>{{ t('waiting_text') }}</span>
    </template>
  </section>
  <section v-if="inUse && store.web.pool && !otherEngine" class="uses">
    <h2>{{ t('use_title') }}</h2>
    <dl>
      <template v-for="u in uses" :key="u.name">
        <dt :class="{ now: u.now }">{{ u.name }}</dt>
        <dd>
          <span :class="{ now: u.now }">{{ u.text }}</span>
          <ProcessorMap :engines="u.engines" :each="u.each" :total="store.cpus" :now="u.now" />
        </dd>
      </template>
    </dl>
    <p v-if="store.cpus <= 32" class="hint legend" aria-hidden="true">
      <span><b class="box"></b> {{ t('legend_engine') }}</span>
      <span><b class="used" :class="{ now: uses.some((u) => u.now) }"></b> {{ t('legend_used') }}</span>
      <span><b></b> {{ t('legend_free') }}</span>
    </p>
    <p v-if="few" class="hint">{{ t('use_more') }}</p>
  </section>
</template>

<style scoped>
.status {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 620px;
  padding: 14px 18px;
  background: #f5f5f5;
  border-radius: 4px;
  font-variant-numeric: tabular-nums;
}
.status.on { background: var(--mtc-line-bg); }
.status strong { font-weight: 600; }
.uses { max-width: 620px; padding: 16px 18px 0; }
.uses h2 { margin: 0 0 6px; font-size: 1rem; font-weight: 600; }
.uses dl { display: grid; grid-template-columns: auto 1fr; gap: 12px 20px; margin: 0; }
.uses dt { font-weight: 400; color: var(--mtc-text-muted); }
.uses dd { display: flex; flex-direction: column; gap: 5px; margin: 0; }
.uses .now { font-weight: 600; color: var(--mtc-text); }
.uses .legend { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 14px; }
.legend b { display: inline-block; width: 12px; height: 12px; margin-right: 3px; border: 1px solid #adb5bd; border-radius: 2px; vertical-align: -1px; }
.legend b.used { background: #adb5bd; }
.legend b.used.now { border-color: var(--mtc-score); background: var(--mtc-score); }
.legend b.box { width: 18px; height: 18px; border-color: var(--mtc-text-muted); border-radius: 4px; vertical-align: -5px; }
.finding { font-size: 1.125rem; }
.speed { min-height: 1.5em; }
.uses p { margin: 8px 0 0; }
.line { display: flex; align-items: center; gap: 8px; }
.line .icon { color: var(--mtc-score); }
</style>
