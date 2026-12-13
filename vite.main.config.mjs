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
    rollupOptions: {
      // Componenti facoltativi di ws, non installati
      external: ['bufferutil', 'utf-8-validate'],
    },
  },
});
