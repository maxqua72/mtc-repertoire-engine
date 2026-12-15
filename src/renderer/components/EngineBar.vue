<script setup>
import { computed, ref } from 'vue';
import { t } from '../i18n.js';
import { currentEngine, setOption, store, valueOf } from '../store.js';
import { findOption, suggestedHash } from '../lib/uci.js';
import Icon from './Icon.vue';
import NumberField from './NumberField.vue';
import SettingsDialog from './SettingsDialog.vue';

// Impostazioni del motore scelto: valgono per MindTheCheck e per l'analisi locale
const settings = ref(null);
const has = (name) => !!findOption(currentEngine.value.default, name);
const limit = (name) => Number(findOption(currentEngine.value.default, name)?.max) || undefined;
// Un valore gia' salvato piu' alto dei processori del computer non si tocca
const threadsMax = computed(() =>
  Math.min(limit('Threads') ?? Infinity, Math.max(store.cpus, valueOf('Threads'))));
</script>

<template>
  <div class="bar">
    <strong class="name">{{ currentEngine.name }}</strong>
    <label v-if="has('Threads')" class="field" :title="t('threads_hint', { n: store.cpus })">
      <Icon name="threads" /> {{ t('threads') }}
      <NumberField :model-value="valueOf('Threads')" :max="threadsMax" @update:model-value="setOption('Threads', $event)" />
      <span class="hint">{{ t('threads_short', { n: store.cpus }) }}</span>
    </label>
    <label v-if="has('Hash')" class="field">
      <Icon name="memory" /> {{ t('memory') }}
      <NumberField :model-value="valueOf('Hash')" :max="limit('Hash')" @update:model-value="setOption('Hash', $event)" />
      <span class="hint">{{ t('memory_short', { n: suggestedHash(store.memory) }) }}</span>
    </label>
    <button type="button" class="link" @click="settings.open()"><Icon name="settings" /> {{ t('all_settings') }}</button>
    <SettingsDialog ref="settings" />
  </div>
</template>

<style scoped>
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 22px; padding: 12px 24px; border-bottom: 1px solid var(--mtc-border); }
.name { font-weight: 600; font-size: 1rem; }
.field { display: flex; align-items: center; gap: 6px; }
.field .form-control { width: 84px; padding: 3px 6px; }
.link { display: flex; align-items: center; gap: 6px; }
</style>
