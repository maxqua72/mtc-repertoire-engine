<script setup>
import { t } from '../i18n.js';

// Vittoria del Bianco, patta e vittoria del Nero, in percentuale
defineProps({ wdl: Object });
const shown = (n) => (n >= 9 ? Math.round(n) + '%' : '');
</script>

<template>
  <div class="wdl" :class="{ empty: !wdl }">
    <div class="track">
      <template v-if="wdl">
        <span class="w" :style="{ width: wdl.white + '%' }">{{ shown(wdl.white) }}</span>
        <span class="d" :style="{ width: wdl.draw + '%' }">{{ shown(wdl.draw) }}</span>
        <span class="b" :style="{ width: wdl.black + '%' }">{{ shown(wdl.black) }}</span>
      </template>
    </div>
    <div v-if="wdl" class="legend hint">
      <span>{{ t('white') }} {{ Math.round(wdl.white) }}%</span>
      <span>{{ t('draw') }} {{ Math.round(wdl.draw) }}%</span>
      <span>{{ t('black') }} {{ Math.round(wdl.black) }}%</span>
    </div>
  </div>
</template>

<style scoped>
.wdl { margin: 10px 0 4px; }
.wdl.empty { visibility: hidden; }
.track { display: flex; height: 22px; border: 1px solid var(--mtc-border-strong); border-radius: 3px; overflow: hidden; font-size: 0.75rem; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
.track span { overflow: hidden; transition: width 0.3s; }
.d { background: #d4d4d4; }
.b { background: #565e64; color: #fff; }
.legend { display: flex; justify-content: space-between; margin-top: 3px; font-variant-numeric: tabular-nums; }
</style>
