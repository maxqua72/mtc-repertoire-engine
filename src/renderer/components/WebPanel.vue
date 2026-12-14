<script setup>
import { computed, ref } from 'vue';
import { formatSpeed, t } from '../i18n.js';
import { currentEngine, removeEngine, setOption, store, valueOf } from '../store.js';
import { findOption, suggestedHash } from '../lib/uci.js';
import NumberField from './NumberField.vue';
import SettingsDialog from './SettingsDialog.vue';

const settings = ref(null);
const confirm = ref(null);

const details = computed(() => {
  const { searching, depth, nps } = store.web;
  if (!searching) return t('idle');
  const parts = [depth && t('depth_n', { depth }), nps && t('speed', { speed: formatSpeed(nps) })].filter(Boolean);
  return parts.length ? t('analyzing', { details: parts.join(', ') }) : t('starting');
});
// Spento "Motore esterno", la pagina resta collegata ma senza motore
const inUse = computed(() => store.web.connected && !!store.web.engine);
const otherEngine = computed(() =>
  !store.web.live && store.web.engine && store.web.path !== currentEngine.value.path);

const limit = (name) => Number(findOption(currentEngine.value.default, name)?.max) || undefined;
// Un valore gia' salvato piu' alto dei processori del computer non si tocca
const threadsMax = computed(() =>
  Math.min(limit('Threads') ?? Infinity, Math.max(store.cpus, valueOf('Threads'))));

function remove() {
  confirm.value.close();
  removeEngine(store.current);
}
</script>

<template>
  <div class="panel">
    <section class="status" :class="{ on: inUse }" role="status">
      <template v-if="inUse">
        <strong>{{ t('connected', { host: store.web.host }) }}</strong>
        <span>{{ details }}</span>
        <span v-if="otherEngine">{{ t('other_engine', { engine: store.web.engine, chosen: currentEngine.name }) }}</span>
      </template>
      <template v-else>
        <strong>{{ t('waiting_title') }}</strong>
        <span>{{ t('waiting_text') }}</span>
      </template>
    </section>

    <label v-if="findOption(currentEngine.default, 'Threads')" class="setting">
      <span>{{ t('threads') }}<span class="hint d-block">{{ t('threads_hint', { n: store.cpus }) }}</span></span>
      <NumberField :model-value="valueOf('Threads')" :max="threadsMax" @update:model-value="setOption('Threads', $event)" />
    </label>
    <label v-if="findOption(currentEngine.default, 'Hash')" class="setting">
      <span>{{ t('memory') }}<span class="hint d-block">{{ t('memory_hint', { n: suggestedHash(store.memory) }) }}</span></span>
      <NumberField :model-value="valueOf('Hash')" :max="limit('Hash')" @update:model-value="setOption('Hash', $event)" />
    </label>
    <p v-if="inUse" class="hint mt-2 mb-0">{{ t(store.web.live ? 'applied_live' : 'applied_later') }}</p>

    <div class="d-flex justify-content-between mt-3">
      <button type="button" class="link" @click="settings.open()">{{ t('all_settings') }}</button>
      <button type="button" class="link" @click="confirm.showModal()">{{ t('remove_engine') }}</button>
    </div>

    <SettingsDialog ref="settings" />
    <dialog ref="confirm" class="confirm">
      <header>{{ t('remove_title', { engine: currentEngine.name }) }}</header>
      <p>{{ t('remove_text') }}</p>
      <footer class="justify-content-end">
        <button type="button" class="btn btn-plain" @click="confirm.close()">{{ t('cancel') }}</button>
        <button type="button" class="btn btn-danger" @click="remove">{{ t('remove') }}</button>
      </footer>
    </dialog>
  </div>
</template>

<style scoped>
.panel { max-width: 620px; }
.status {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 12px;
  padding: 12px 16px;
  background: #f5f5f5;
  border-radius: 4px;
  font-variant-numeric: tabular-nums;
}
.status.on { background: var(--mtc-line-bg); }
.status strong { font-weight: 600; }
.confirm { width: min(440px, calc(100vw - 48px)); }
.confirm p { margin: 0; padding: 16px 20px; }
</style>
