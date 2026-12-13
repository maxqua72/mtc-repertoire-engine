import { defineConfig } from 'vite';

// main.js e server.js vengono compilati con le loro dipendenze: il pacchetto
// non contiene node_modules e tutto il codice sta in app.asar, coperto dal
// controllo di integrità di Electron.
export default defineConfig({
  build: {
    lib: {
      entry: { main: 'src/main/main.js', server: 'src/main/server.js' },
      formats: ['es'],
      fileName: (format, name) => `${name}.js`,
    },
    rolldownOptions: {
      // Componenti facoltativi di ws, non installati
      external: ['bufferutil', 'utf-8-validate'],
      output: {
        // Alcune dipendenze CommonJS usano require, che nei moduli ES non c'è
        banner: "import { createRequire as __mtcRequire } from 'node:module'; const require = __mtcRequire(import.meta.url);",
      },
    },
  },
});
