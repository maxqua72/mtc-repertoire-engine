<script setup>
import { computed } from 'vue';
import { formatSpeed, t } from '../i18n.js';
import { currentEngine, store, valueOf, webInUse as inUse } from '../store.js';
import { MAX_WORKERS, enginesFor } from '../../main/policy.js';
import Icon from './Icon.vue';

const details = computed(() => {
  const { searching, depth, nps, engines } = store.web;
  if (engines > 1 && searching) {
    const lines = t('searching_lines', { n: engines });
    return nps ? `${lines} (${t('speed_total', { speed: formatSpeed(nps) })})` : lines;
  }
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
    { name: t('use_one'), text: one },
    { name: t('use_lines'), text: n === 1 ? (threads > 1 ? t('use_single') : one) : t(many, { n }) },
  ];
});
const few = computed(() => enginesFor(valueOf('Threads')) === 1 && store.cpus > 2);
</script>

<template>
  <section class="status" :class="{ on: inUse }" role="status">
    <template v-if="inUse">
      <strong>{{ t('connected', { host: store.web.host }) }}</strong>
      <span class="line">
        <Icon v-if="store.web.searching" name="working" :size="18" />
        <span>{{ details }}</span>
      </span>
      <span v-if="otherEngine">{{ t('other_engine', { engine: store.web.engine, chosen: currentEngine.name }) }}</span>
      <span class="hint">{{ t(store.web.engines > 1 ? 'applied_search' : store.web.live ? 'applied_live' : 'applied_later') }}</span>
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
        <dt>{{ u.name }}</dt>
        <dd>{{ u.text }}</dd>
      </template>
    </dl>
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
.uses dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 20px; margin: 0; }
.uses dt { font-weight: 400; color: var(--mtc-text-muted); }
.uses dd { margin: 0; }
.uses p { margin: 8px 0 0; }
.line { display: flex; align-items: center; gap: 8px; }
.line .icon { color: var(--mtc-score); }
</style>
