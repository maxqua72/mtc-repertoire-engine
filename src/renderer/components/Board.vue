<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Chess } from 'chess.js';
import { Chessground } from 'chessground';
import { legalDests, turnOf } from '../lib/position.js';

const props = defineProps({ fen: String, lastMove: Array, shapes: Array, orientation: String, size: { type: Number, default: 320 } });
const emit = defineEmits(['move']);
const element = ref(null);
let board;

function played(from, to) {
  const chess = new Chess(props.fen);
  // Come nella versione precedente, il pedone diventa sempre Donna
  chess.move({ from, to, promotion: 'q' });
  emit('move', { fen: chess.fen(), from, to });
}

function view() {
  const turn = turnOf(props.fen);
  return {
    fen: props.fen,
    lastMove: props.lastMove,
    turnColor: turn,
    check: new Chess(props.fen).isCheck(),
    orientation: props.orientation,
    movable: { free: false, color: turn, dests: legalDests(props.fen), events: { after: played } },
  };
}

onMounted(() => { board = Chessground(element.value, { ...view(), coordinates: true }); });
onBeforeUnmount(() => board?.destroy());

watch(() => [props.fen, props.orientation, props.lastMove], () => board?.set(view()));
// Chessground ricalcola le case quando cambia la dimensione
watch(() => props.size, () => nextTick(() => board?.redrawAll()));
watch(() => props.shapes, (shapes) => board?.setAutoShapes(shapes));
</script>

<template>
  <div class="board" :style="{ width: size + 'px', height: size + 'px' }"><div ref="element" class="ground"></div></div>
</template>

<style scoped>
.board { flex: none; }
.ground { width: 100%; height: 100%; }
.board :deep(cg-board) { background-image: url('../assets/brown.svg'); }
/* coordinate dentro le case, come nell'app web */
.board :deep(coords.files) { left: 0; bottom: 0; align-items: flex-end; }
.board :deep(coords.files coord) { flex-basis: 0; padding-right: 2px; text-align: right; line-height: 1.2; }
.board :deep(coords.ranks) { left: 2px; top: 0; width: auto; }
.board :deep(coords.ranks coord) { flex-basis: 0; transform: none; line-height: 1.4; }
</style>
