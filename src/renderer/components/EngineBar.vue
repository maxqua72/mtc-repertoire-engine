<script setup>
import { computed, ref } from 'vue';
import { optionHelp, t } from '../i18n.js';
import { currentEngine, findingLines, setOption, store, valueOf } from '../store.js';
import { findOption, suggestedHash } from '../lib/uci.js';
import Icon from './Icon.vue';
import NumberField from './NumberField.vue';
import SettingsDialog from './SettingsDialog.vue';

// Impostazioni del motore scelto: valgono per MindTheCheck e per l'analisi locale
const settings = ref(null);
const def = (name) => findOption(currentEngine.value.default, name);
const limit = (name) => Number(def(name)?.max) || undefined;
const changed = (name) => valueOf(name) !== def(name)?.default;
// Un valore gia' salvato piu' alto dei processori del computer non si tocca
const threadsMax = computed(() =>
  Math.min(limit('Threads') ?? Infinity, Math.max(store.cpus, valueOf('Threads'))));
const fields = computed(() => [
  def('Threads') && { name: 'Threads', label: t('threads'), icon: 'threads', max: threadsMax.value, note: t('threads_short', { n: store.cpus }),
    // tutti i processori meno uno: il computer resta reattivo
    suggest: Math.min(Math.max(1, store.cpus - 1), threadsMax.value), use: 'use_suggested_threads' },
  def('Hash') && { name: 'Hash', label: t('memory_mb'), icon: 'memory', max: limit('Hash'), suggest: Math.min(suggestedHash(store.memory), limit('Hash') ?? Infinity), use: 'use_suggested' },
].filter(Boolean));
</script>

<template>
  <div class="bar">
    <div v-for="f in fields" :key="f.name" class="field">
      <label :for="'opt-' + f.name" :title="optionHelp(f.name)"><Icon :name="f.icon" /> {{ f.name === 'Threads' && findingLines ? t('threads_in_use') : f.label }}</label>
      <!-- durante Cerca linee: i processori davvero in uso, non il numero scelto -->
      <div v-if="f.name === 'Threads' && findingLines" class="value">
        <input :id="'opt-' + f.name" type="text" class="form-control text-center" :value="store.web.engines" disabled>
        <span class="hint">{{ f.note }}</span>
        <span class="hint">{{ t('threads_lines', { n: valueOf(f.name) }) }}</span>
      </div>
      <div v-else class="value">
        <NumberField :id="'opt-' + f.name" :model-value="valueOf(f.name)" :max="f.max" :class="{ changed: changed(f.name) }"
          @update:model-value="setOption(f.name, $event)" />
        <span v-if="f.note" class="hint">{{ f.note }}</span>
        <span v-if="f.suggest && valueOf(f.name) === f.suggest" class="hint">{{ t('suggested', { n: f.suggest }) }}</span>
        <button v-else-if="f.suggest" type="button" class="link hint-link" :title="t(f.use, { n: f.suggest })"
          @click="setOption(f.name, f.suggest)">{{ t('suggested', { n: f.suggest }) }}</button>
        <button v-if="changed(f.name)" type="button" class="link hint-link" :title="t('default_value', { value: def(f.name).default })"
          @click="setOption(f.name, def(f.name).default)">{{ t('use_default') }}</button>
      </div>
    </div>
    <button type="button" class="link all" @click="settings.open()"><Icon name="settings" /> {{ t('all_settings') }}</button>
    <SettingsDialog ref="settings" />
  </div>
</template>

<style scoped>
.bar { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px 32px; padding: 10px 24px 14px; border-bottom: 1px solid var(--mtc-border); }
.field label { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: 0.875rem; color: var(--mtc-text-muted); }
.value { display: flex; align-items: center; gap: 8px; }
.value .form-control { width: 84px; padding: 3px 6px; }
.hint-link { font-size: 0.8125rem; }
.all { display: flex; align-items: center; gap: 6px; padding-bottom: 5px; }
</style>
