<script setup>
import { computed, ref } from 'vue';
import { t } from '../i18n.js';
import { describeLine, formatScore, turnOf } from '../lib/position.js';

const props = defineProps({ fen: String, line: Object });
const emit = defineEmits(['play']);
const open = ref(false);
const moves = computed(() => describeLine(props.fen, props.line.moves));
</script>

<template>
  <div class="pv" :class="{ open }">
    <span class="score">{{ formatScore(line, turnOf(fen)) }}</span>
    <span class="moves">
      <template v-for="(m, i) in moves" :key="i">
        <span v-if="m.label" class="num">{{ m.label }}</span>
        <button type="button" class="move" :class="{ first: i === 0 }" @click="emit('play', m)">{{ m.san }}</button>{{ ' ' }}
      </template>
    </span>
    <button type="button" class="toggle" :aria-expanded="open" :title="t(open ? 'collapse' : 'expand')"
      :aria-label="t(open ? 'collapse' : 'expand')" @click="open = !open">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path :d="open ? 'm3 10 5-5 5 5' : 'm3 6 5 5 5-5'" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
    </button>
  </div>
</template>

<style scoped>
.pv { display: flex; align-items: flex-start; gap: 8px; border-top: 1px solid var(--mtc-border); line-height: 28px; font-size: 0.875rem; }
.score { flex: none; min-width: 42px; font-weight: 700; color: var(--mtc-score); font-variant-numeric: tabular-nums; }
.moves { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.open .moves { white-space: normal; line-height: 22px; padding: 3px 0; }
.num { margin-right: 2px; color: var(--mtc-text-muted); }
.move { border: 0; padding: 0 2px; background: none; line-height: inherit; border-radius: 3px; font-family: chess, system-ui, "Segoe UI", sans-serif; }
.move.first { font-weight: 700; }
.move:hover { background: var(--mtc-select-bg); }
.toggle { flex: none; border: 0; background: none; color: var(--mtc-text-muted); height: 28px; }
</style>
