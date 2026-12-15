import { reactive } from 'vue';
import { START } from './lib/position.js';

// Resta anche cambiando scheda
export const local = reactive({ fen: START, lastMove: undefined, depth: 18, lines: 3 });
