<script setup>
import { ref } from 'vue';
import { LANGUAGES, locale, t } from './i18n.js';
import { addEngine, currentEngine, setLanguage, store } from './store.js';
import EngineList from './components/EngineList.vue';
import LocalPanel from './components/LocalPanel.vue';
import WebPanel from './components/WebPanel.vue';

const TABS = [['web', 'tab_web'], ['local', 'tab_local']];
const tab = ref('web');

function show(id) {
  tab.value = id;
  store.error = null;
}
</script>

<template>
  <div class="window">
    <EngineList />
    <header>
      <div role="tablist" class="tabs">
        <template v-if="currentEngine">
          <button v-for="[id, label] in TABS" :key="id" type="button" role="tab" :aria-selected="tab === id"
            :class="{ active: tab === id }" @click="show(id)">{{ t(label) }}</button>
        </template>
      </div>
      <div class="languages" role="group" :aria-label="t('language')">
        <button v-for="l in LANGUAGES" :key="l" type="button" :aria-pressed="locale.language === l"
          :class="{ active: locale.language === l }" @click="setLanguage(l)">{{ l.toUpperCase() }}</button>
      </div>
    </header>
    <main>
      <div v-if="store.error" class="alert alert-warning alert-dismissible" role="alert">
        {{ t(store.error) }}
        <button type="button" class="btn-close" :aria-label="t('close')" @click="store.error = null"></button>
      </div>
      <div v-if="!currentEngine" class="none">
        <h1>{{ t('none_title') }}</h1>
        <p class="muted">{{ t('none_text') }}</p>
        <button type="button" class="btn btn-main" :disabled="store.testing" @click="addEngine">{{ t(store.testing ? 'adding' : 'add_engine') }}</button>
      </div>
      <WebPanel v-else-if="tab === 'web'" />
      <LocalPanel v-else />
    </main>
  </div>
</template>

<style scoped>
.window { display: grid; grid-template: auto minmax(0, 1fr) / 210px minmax(0, 1fr); height: 100%; }
.window > aside { grid-row: 1 / 3; }
header { display: flex; justify-content: space-between; align-items: stretch; min-height: 48px; padding: 0 20px 0 12px; border-bottom: 1px solid var(--mtc-border); }
header button { border: 0; background: none; }
.tabs button { height: 100%; padding: 0 12px; border-bottom: 3px solid transparent; border-top: 3px solid transparent; }
.tabs button.active { border-bottom-color: var(--mtc-select-bg); font-weight: 600; }
.tabs button:focus-visible { outline-offset: -3px; }
.languages { display: flex; align-items: center; }
.languages button { padding: 4px 6px; color: var(--mtc-text-muted); }
.languages button.active { color: var(--mtc-text); font-weight: 600; }
main { overflow-y: auto; padding: 20px 24px; }
.none { max-width: 420px; margin: 12vh auto 0; text-align: center; }
.none h1 { font-size: 1.375rem; }
</style>
