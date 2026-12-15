<script setup>
import { ref, watch } from 'vue';
import { clampInteger } from '../lib/uci.js';

// Il valore vale quando si esce dal campo, si preme Invio o si usano le
// frecce, sempre entro i limiti.
const props = defineProps({ modelValue: Number, min: { type: Number, default: 1 }, max: Number });
const emit = defineEmits(['update:modelValue']);
const text = ref(props.modelValue);
watch(() => props.modelValue, (v) => { text.value = v; });

function commit() {
  const value = clampInteger(text.value, props.min, props.max ?? Infinity, props.modelValue);
  text.value = value;
  if (value !== props.modelValue) emit('update:modelValue', value);
}
</script>

<template>
  <input v-model="text" type="number" class="form-control text-center" :min="min" :max="max" step="1"
    @change="commit">
</template>
