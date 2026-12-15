<script setup>
import { computed } from 'vue';
import { formatSpeed, t } from '../i18n.js';
import { currentEngine, store } from '../store.js';
import Icon from './Icon.vue';

// Spento "Motore esterno", la pagina resta collegata ma senza motore
const inUse = computed(() => store.web.connected && !!store.web.engine);
const details = computed(() => {
  const { searching, depth, nps } = store.web;
  if (!searching) return t('idle');
  const parts = [depth && t('depth_n', { depth }), nps && t('speed', { speed: formatSpeed(nps) })].filter(Boolean);
  return parts.length ? t('analyzing', { details: parts.join(', ') }) : t('starting');
});
const otherEngine = computed(() =>
  !store.web.live && store.web.engine && store.web.path !== currentEngine.value.path);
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
      <span class="hint">{{ t(store.web.live ? 'applied_live' : 'applied_later') }}</span>
    </template>
    <template v-else>
      <strong>{{ t('waiting_title') }}</strong>
      <span>{{ t('waiting_text') }}</span>
    </template>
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
.line { display: flex; align-items: center; gap: 8px; }
.line .icon { color: var(--mtc-score); }
</style>
