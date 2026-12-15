<script setup>
// Icone Lucide, come nell'app web
import {
  ArrowUpDown, ChessKnight, ChevronDown, ChevronLeft, ChevronUp, ChevronsLeft, Cpu, LoaderCircle,
  MemoryStick, Play, Plug, PlugZap, Plus, SlidersHorizontal, Square, Trash2, Unplug,
} from '@lucide/vue';

const ICONS = {
  flip: ArrowUpDown, local: ChessKnight, expand: ChevronDown, back: ChevronLeft, collapse: ChevronUp,
  start: ChevronsLeft, threads: Cpu, working: LoaderCircle, memory: MemoryStick, play: Play, web: Plug,
  add: Plus, connected: PlugZap, disconnected: Unplug, settings: SlidersHorizontal, stop: Square, remove: Trash2,
};
defineProps({ name: String, size: { type: Number, default: 16 } });
</script>

<template>
  <component :is="ICONS[name]" :size="size" :stroke-width="1.75" class="icon" :class="{ spin: name === 'working' }" aria-hidden="true" />
</template>

<style scoped>
.icon { flex: none; vertical-align: -0.15em; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 3s; } }
</style>
