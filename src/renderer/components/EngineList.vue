<script setup>
import { ref } from 'vue';
import { t } from '../i18n.js';
import { addEngine, removeEngine, selectEngine, store } from '../store.js';
import Icon from './Icon.vue';

const confirm = ref(null);
const doomed = ref(null);

function ask(index) {
  doomed.value = index;
  confirm.value.showModal();
}
function remove() {
  confirm.value.close();
  removeEngine(doomed.value);
}
</script>

<template>
  <aside class="engines">
    <h2>{{ t('engines') }}</h2>
    <ul>
      <li v-for="(engine, i) in store.engines" :key="engine.path" :class="{ selected: i === store.current }">
        <button type="button" class="pick" :aria-pressed="i === store.current" :title="engine.path" @click="selectEngine(i)">
          <span class="dot" :class="{ on: i === store.current }"></span>
          <span>{{ engine.name }}</span>
          <span v-if="i === store.current" class="visually-hidden">({{ t('in_use') }})</span>
        </button>
        <button type="button" class="remove" :title="t('remove_named', { engine: engine.name })"
          :aria-label="t('remove_named', { engine: engine.name })" @click="ask(i)"><Icon name="remove" /></button>
      </li>
    </ul>
    <button type="button" class="link add" :disabled="store.testing" @click="addEngine">
      <Icon :name="store.testing ? 'working' : 'add'" /> {{ t(store.testing ? 'adding' : 'add_engine') }}
    </button>
    <p class="hint version">{{ t('version', { version: store.version }) }}</p>

    <dialog ref="confirm" class="confirm">
      <template v-if="store.engines[doomed]">
        <header>{{ t('remove_title', { engine: store.engines[doomed].name }) }}</header>
        <p>{{ t('remove_text') }}</p>
      </template>
      <footer class="justify-content-end">
        <button type="button" class="btn btn-plain" @click="confirm.close()">{{ t('cancel') }}</button>
        <button type="button" class="btn btn-danger" @click="remove">{{ t('remove') }}</button>
      </footer>
    </dialog>
  </aside>
</template>

<style scoped>
.engines {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--mtc-bg-subtle);
  border-right: 1px solid var(--mtc-border);
  padding: 14px 0;
}
h2 { margin: 0 16px 8px; font-size: 0.875rem; font-weight: 400; color: var(--mtc-text-muted); }
ul { list-style: none; margin: 0; padding: 0; overflow-y: auto; }
li { display: flex; align-items: stretch; }
li:hover { background: #f0f0ee; }
li.selected { background: var(--mtc-select-bg); }
.pick, .remove { border: 0; background: none; }
.pick { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 8px 4px 8px 14px; text-align: left; overflow-wrap: anywhere; }
.dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.dot.on { background: var(--mtc-score); }
.remove { flex: none; padding: 0 12px; color: var(--mtc-text-muted); opacity: 0; }
li:hover .remove, li.selected .remove, .remove:focus-visible { opacity: 1; }
.remove:hover { color: #b02a37; }
.pick:focus-visible, .remove:focus-visible { outline-offset: -2px; }
.add { display: flex; align-items: center; gap: 6px; margin: 10px 16px; align-self: flex-start; }
.version { margin: auto 16px 0; }
.confirm { width: min(440px, calc(100vw - 48px)); }
.confirm p { margin: 0; padding: 16px 20px; }
</style>
