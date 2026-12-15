<script setup>
import { computed } from 'vue';
import { t } from '../i18n.js';

// Barra verticale come nell'app web: la parte grigia e' il vantaggio del Nero.
// `chances`: vantaggio del Bianco tra -1 e 1 (formula di Lichess)
const props = defineProps({ height: { type: Number, default: 320 }, chances: Number, orientation: String, label: String });
const black = computed(() => (props.chances === undefined ? 50 : 50 - props.chances * 50));
</script>

<template>
  <div class="gauge" :style="{ height: height + 'px' }" :class="{ reverse: orientation === 'black' }" role="img" :aria-label="`${t('gauge')}: ${label}`" :title="label">
    <div class="black" :style="{ height: black + '%' }"></div>
    <div v-for="n in 7" :key="n" class="tick" :class="{ zero: n === 4 }" :style="{ top: n * 12.5 + '%' }"></div>
  </div>
</template>

<style scoped>
.gauge { position: relative; flex: none; width: 14px; overflow: hidden; background: #fff; border: 1px solid rgba(77, 77, 77, 0.17); }
.gauge.reverse { transform: rotate(180deg); }
.black { position: absolute; top: 0; left: 0; width: 100%; background: #888; transition: height 1s; }
.tick { position: absolute; left: 0; width: 100%; border-top: 2px ridge #eee; opacity: 0.4; }
.tick.zero { border-top: 5px solid rgba(214, 79, 0, 0.4); margin-top: -2px; opacity: 1; }
</style>
