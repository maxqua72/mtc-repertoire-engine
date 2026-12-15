<script setup>
import { ref } from 'vue';
import { optionHelp, t } from '../i18n.js';
import { currentEngine, setOptions } from '../store.js';
import { clampInteger, optionValue, withOption } from '../lib/uci.js';

const dialog = ref(null);
const fields = ref([]);
// Le imposta l'applicazione, oppure hanno un campo proprio nell'analisi locale
const hidden = (o) => o.name.startsWith('UCI_') || ['MultiPV', 'Ponder'].includes(o.name);
const shown = (def) => (def.type === 'string' && def.default === '<empty>' ? '' : def.default);

function open() {
  const engine = currentEngine.value;
  fields.value = engine.default.filter((o) => !hidden(o)).map((def) => {
    const value = optionValue(engine, def.name);
    return { def, value: value === def.default ? shown(def) : value };
  });
  dialog.value.showModal();
}
defineExpose({ open });

const describe = (def) =>
  def.type === 'check' ? '' : t('default_value', { value: shown(def) === '' ? t('no_value') : shown(def) });
const changed = (f) => String(f.value) !== String(shown(f.def));

function restore() {
  for (const f of fields.value) f.value = shown(f.def);
}

function save() {
  const engine = { ...currentEngine.value };
  for (const { def, value } of fields.value) {
    const clean = def.type === 'spin'
      ? clampInteger(value, Number(def.min ?? -Infinity), Number(def.max ?? Infinity), def.default)
      : value;
    engine.options = withOption(engine, def.name, clean);
  }
  setOptions(engine.options ?? []);
  dialog.value.close();
}
</script>

<template>
  <dialog ref="dialog">
    <form @submit.prevent="save">
      <header>{{ t('settings_of', { engine: currentEngine?.name }) }}</header>
      <div class="fields">
        <label v-for="f in fields" :key="f.def.name" class="setting">
          <span>
            <span :class="{ changed: changed(f) }">{{ f.def.name }}</span>
            <span v-if="optionHelp(f.def.name)" class="help d-block">{{ optionHelp(f.def.name) }}</span>
            <span class="hint d-block">{{ describe(f.def) }}<template v-if="changed(f)"> · {{ t('changed_hint') }}</template></span>
          </span>
          <input v-if="f.def.type === 'check'" v-model="f.value" type="checkbox" class="form-check-input" :class="{ changed: changed(f) }">
          <select v-else-if="f.def.type === 'combo'" v-model="f.value" class="form-select" :class="{ changed: changed(f) }">
            <option v-for="v in f.def.vars" :key="v">{{ v }}</option>
          </select>
          <input v-else-if="f.def.type === 'spin'" v-model="f.value" type="number" step="1" :min="f.def.min" :max="f.def.max"
            class="form-control text-center" :class="{ changed: changed(f) }">
          <input v-else v-model.trim="f.value" type="text" class="form-control text" :class="{ changed: changed(f) }" spellcheck="false">
        </label>
      </div>
      <footer>
        <button type="button" class="link me-auto" @click="restore">{{ t('restore_defaults') }}</button>
        <button type="button" class="btn btn-plain" @click="dialog.close()">{{ t('cancel') }}</button>
        <button type="submit" class="btn btn-main">{{ t('save') }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.fields { max-height: 60vh; overflow-y: auto; padding: 4px 20px; }
.setting:last-child { border-bottom: 0; }
span.changed { font-weight: 600; }
.help { font-size: 0.8125rem; max-width: 330px; margin: 2px 0; }
.setting .text { width: 260px; }
.form-check-input { flex: none; margin: 0; }
</style>
