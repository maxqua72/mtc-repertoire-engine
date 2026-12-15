<script setup>
import { ref } from 'vue';
import { LANGUAGES, locale, t } from './i18n.js';
import { addEngine, currentEngine, setLanguage, store } from './store.js';
import EngineBar from './components/EngineBar.vue';
import EngineList from './components/EngineList.vue';
import Icon from './components/Icon.vue';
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
    <div class="content">
      <div class="top">
        <EngineBar v-if="currentEngine" class="flex-grow-1" />
        <div v-else class="flex-grow-1"></div>
        <div class="languages" role="group" :aria-label="t('language')">
          <button v-for="l in LANGUAGES" :key="l" type="button" :aria-pressed="locale.language === l"
            :class="{ active: locale.language === l }" @click="setLanguage(l)">{{ l.toUpperCase() }}</button>
        </div>
      </div>
      <div v-if="currentEngine" role="tablist" class="tabs">
        <button v-for="[id, label] in TABS" :key="id" type="button" role="tab" :aria-selected="tab === id"
          :class="{ active: tab === id }" @click="show(id)">
          <Icon :name="id" />
          {{ t(label) }}
          <Icon v-if="id === 'web' && store.web.searching" name="working" class="busy" />
        </button>
      </div>
      <main>
        <div v-if="store.error" class="alert alert-warning alert-dismissible" role="alert">
          {{ t(store.error) }}
          <button type="button" class="btn-close" :aria-label="t('close')" @click="store.error = null"></button>
        </div>
        <div v-if="!currentEngine" class="none">
          <h1>{{ t('none_title') }}</h1>
          <p class="muted">{{ t('none_text') }}</p>
          <button type="button" class="btn btn-main" :disabled="store.testing" @click="addEngine">
            <Icon :name="store.testing ? 'working' : 'add'" /> {{ t(store.testing ? 'adding' : 'add_engine') }}</button>
        </div>
        <WebPanel v-else-if="tab === 'web'" />
        <LocalPanel v-else />
      </main>
    </div>
  </div>
</template>

<style scoped>
.window { display: grid; grid-template-columns: 210px minmax(0, 1fr); height: 100%; }
.content { display: flex; flex-direction: column; min-height: 0; }
.top { display: flex; align-items: flex-start; border-bottom: 1px solid var(--mtc-border); }
.top :deep(.bar) { border-bottom: 0; }
.languages { display: flex; align-items: center; padding: 14px 20px 0 8px; }
.languages button { border: 0; background: none; padding: 2px 6px; color: var(--mtc-text-muted); }
.languages button.active { color: var(--mtc-text); font-weight: 600; }
.tabs { display: flex; padding: 0 12px; border-bottom: 1px solid var(--mtc-border); }
.tabs button { display: flex; align-items: center; gap: 7px; border: 0; background: none; padding: 11px 12px 8px; border-bottom: 3px solid transparent; }
.tabs button.active { border-bottom-color: var(--mtc-select-bg); font-weight: 600; }
.tabs button:focus-visible { outline-offset: -3px; }
.busy { color: var(--mtc-score); }
main { flex: 1; overflow-y: auto; padding: 20px 24px; }
.none { max-width: 420px; margin: 12vh auto 0; text-align: center; }
.none h1 { font-size: 1.375rem; }
.none .btn { display: inline-flex; align-items: center; gap: 6px; }
</style>
