<script setup>
import { ref } from 'vue';
import { LANGUAGES, locale, t } from './i18n.js';
import { addEngine, currentEngine, setLanguage, store, webInUse } from './store.js';
import EngineBar from './components/EngineBar.vue';
import EngineMenu from './components/EngineMenu.vue';
import Icon from './components/Icon.vue';
import LocalPanel from './components/LocalPanel.vue';
import WebPanel from './components/WebPanel.vue';

const tab = ref('web');

function show(id) {
  tab.value = id;
  store.error = null;
}
</script>

<template>
  <div class="window">
    <div class="top">
      <EngineMenu v-if="currentEngine" class="flex-grow-1" />
      <div v-else class="flex-grow-1"></div>
      <span class="hint version">{{ t('version', { version: store.version }) }}</span>
      <div class="languages" role="group" :aria-label="t('language')">
        <button v-for="l in LANGUAGES" :key="l" type="button" :aria-pressed="locale.language === l"
          :class="{ active: locale.language === l }" @click="setLanguage(l)">{{ l.toUpperCase() }}</button>
      </div>
    </div>
    <EngineBar v-if="currentEngine" />
    <div v-if="currentEngine" role="tablist" class="tabs">
      <button type="button" role="tab" :aria-selected="tab === 'web'" :class="{ active: tab === 'web' }"
        :title="t(webInUse ? 'tab_connected' : 'tab_disconnected')" @click="show('web')">
        <Icon :name="webInUse ? 'connected' : 'disconnected'" :class="{ lit: webInUse }" />
        {{ t('tab_web') }}
        <Icon v-if="store.web.searching" name="working" class="lit" />
      </button>
      <button type="button" role="tab" :aria-selected="tab === 'local'" :class="{ active: tab === 'local' }" @click="show('local')">
        <Icon name="local" /> {{ t('tab_local') }}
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
</template>

<style scoped>
.window { display: flex; flex-direction: column; height: 100%; }
.top { display: flex; align-items: center; gap: 16px; padding: 12px 20px 4px 24px; }
.version { flex: none; }
.languages { display: flex; align-items: center; flex: none; }
.languages button { border: 0; background: none; padding: 2px 6px; color: var(--mtc-text-muted); }
.languages button.active { color: var(--mtc-text); font-weight: 600; }
.tabs { display: flex; padding: 0 12px; border-bottom: 1px solid var(--mtc-border); }
.tabs button { display: flex; align-items: center; gap: 7px; border: 0; background: none; padding: 11px 12px 8px; border-bottom: 3px solid transparent; }
.tabs button.active { border-bottom-color: var(--mtc-select-bg); font-weight: 600; }
.tabs button:focus-visible { outline-offset: -3px; }
.lit { color: var(--mtc-score); }
main { flex: 1; min-height: 0; overflow-y: auto; padding: 20px 24px; }
.none { max-width: 420px; margin: 12vh auto 0; text-align: center; }
.none h1 { font-size: 1.375rem; }
.none .btn { display: inline-flex; align-items: center; gap: 6px; }
</style>
