<script setup>
import { computed } from 'vue';

// I processori del computer: un riquadro per motore, dentro i processori che usa, poi quelli liberi
const props = defineProps({ engines: Number, each: Number, total: Number, now: Boolean });
const free = computed(() => Math.max(0, props.total - props.engines * props.each));
</script>

<template>
  <!-- con moltissimi processori il disegno non si leggerebbe: resta il testo accanto -->
  <span v-if="total <= 32 && engines * each <= 32" class="map" :class="{ now }" aria-hidden="true">
    <span v-for="e in engines" :key="e" class="engine"><i v-for="p in each" :key="p" class="used"></i></span>
    <i v-for="p in free" :key="'free' + p"></i>
  </span>
</template>

<style scoped>
.map { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.engine { display: inline-flex; gap: 3px; padding: 3px; border: 1px solid var(--mtc-text-muted); border-radius: 4px; }
i { width: 12px; height: 12px; border: 1px solid #adb5bd; border-radius: 2px; }
i.used { background: #adb5bd; }
/* verde solo cio' che lavora adesso */
.now i.used { border-color: var(--mtc-score); background: var(--mtc-score); }
</style>
