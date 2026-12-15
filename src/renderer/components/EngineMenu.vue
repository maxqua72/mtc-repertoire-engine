<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { t } from '../i18n.js';
import { addEngine, currentEngine, removeEngine, selectEngine, store } from '../store.js';
import Icon from './Icon.vue';

// Il motore si sceglie da un menu: l'elenco serve solo quando lo si cambia
const open = ref(false);
const root = ref(null);
const confirm = ref(null);
const doomed = ref(null);

function pick(index) {
  open.value = false;
  selectEngine(index);
}
function add() {
  open.value = false;
  addEngine();
}
function ask(index) {
  open.value = false;
  doomed.value = index;
  confirm.value.showModal();
}
function remove() {
  confirm.value.close();
  removeEngine(doomed.value);
}

const outside = (event) => { if (!root.value?.contains(event.target)) open.value = false; };
const escape = (event) => { if (event.key === 'Escape') open.value = false; };
onMounted(() => { document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape); });
onBeforeUnmount(() => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); });

// Percorso accorciato nel mezzo: restano l'unita' e il nome del file
function shortPath(file) {
  if (!file || file.length <= 60) return file;
  return `${file.slice(0, 22)}…${file.slice(-36)}`;
}
</script>

<template>
  <div ref="root" class="engine-menu">
    <button type="button" class="current" :aria-expanded="open" aria-haspopup="true" @click="open = !open">
      <span class="dot on"></span>
      <span class="name">{{ currentEngine.name }}</span>
      <Icon name="expand" />
    </button>
    <span class="path" :title="currentEngine.path">{{ shortPath(currentEngine.path) }}</span>

    <div v-if="open" class="menu">
      <ul>
        <li v-for="(engine, i) in store.engines" :key="engine.path" :class="{ selected: i === store.current }">
          <button type="button" class="pick" :title="engine.path" @click="pick(i)">
            <span class="dot" :class="{ on: i === store.current }"></span>
            <span>{{ engine.name }}</span>
            <span v-if="i === store.current" class="visually-hidden">({{ t('in_use') }})</span>
          </button>
          <button type="button" class="remove" :title="t('remove_named', { engine: engine.name })"
            :aria-label="t('remove_named', { engine: engine.name })" @click="ask(i)"><Icon name="remove" /></button>
        </li>
      </ul>
      <button type="button" class="link add" :disabled="store.testing" @click="add">
        <Icon name="add" /> {{ t('add_engine') }}
      </button>
    </div>
    <span v-if="store.testing" class="hint adding"><Icon name="working" /> {{ t('adding') }}</span>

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
  </div>
</template>

<style scoped>
.engine-menu { position: relative; display: flex; align-items: center; gap: 14px; min-width: 0; }
.current {
  display: flex; align-items: center; gap: 8px; flex: none;
  padding: 5px 10px; border: 1px solid var(--mtc-border-strong); border-radius: 4px; background: #fff;
  font-size: 1rem; font-weight: 600;
}
.current:hover { border-color: var(--mtc-btn-bg); }
.path { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--mtc-text-muted);
  font-family: ui-monospace, Consolas, monospace; font-size: 0.75rem; }
.dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.dot.on { background: var(--mtc-score); }
.menu {
  position: absolute; top: calc(100% + 4px); left: 0; z-index: 10; min-width: 280px; max-width: 420px;
  padding: 4px 0; background: #fff; border: 1px solid var(--mtc-border-strong); border-radius: 6px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12);
}
ul { list-style: none; margin: 0; padding: 0; max-height: 50vh; overflow-y: auto; }
li { display: flex; align-items: stretch; }
li:hover { background: #f0f0ee; }
li.selected { background: var(--mtc-select-bg); }
.pick, .remove { border: 0; background: none; }
.pick { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 8px 4px 8px 12px; text-align: left; overflow-wrap: anywhere; }
.remove { flex: none; padding: 0 12px; color: var(--mtc-text-muted); }
.remove:hover { color: #b02a37; }
.pick:focus-visible, .remove:focus-visible { outline-offset: -2px; }
.add { display: flex; align-items: center; gap: 6px; width: 100%; padding: 9px 12px 6px; border-top: 1px solid var(--mtc-border); text-align: left; }
.adding { display: flex; align-items: center; gap: 6px; flex: none; }
.confirm { width: min(440px, calc(100vw - 48px)); }
.confirm p { margin: 0; padding: 16px 20px; }
</style>
