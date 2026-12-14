<script setup>
import { t } from '../i18n.js';
import { addEngine, selectEngine, store } from '../store.js';
</script>

<template>
  <aside class="engines">
    <h2>{{ t('engines') }}</h2>
    <ul>
      <li v-for="(engine, i) in store.engines" :key="engine.path">
        <button type="button" :aria-pressed="i === store.current" :title="engine.path"
          :class="{ selected: i === store.current }" @click="selectEngine(i)">{{ engine.name }}</button>
      </li>
    </ul>
    <button type="button" class="link add" :disabled="store.testing" @click="addEngine">
      {{ t(store.testing ? 'adding' : 'add_engine') }}
    </button>
    <p class="hint version">{{ t('version', { version: store.version }) }}</p>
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
li button { display: block; width: 100%; border: 0; background: none; padding: 8px 16px; text-align: left; overflow-wrap: anywhere; }
li button:hover { background: #f0f0ee; }
li button.selected { background: var(--mtc-select-bg); }
li button:focus-visible { outline-offset: -2px; }
.add { margin: 10px 16px; align-self: flex-start; }
.version { margin: auto 16px 0; }
</style>
