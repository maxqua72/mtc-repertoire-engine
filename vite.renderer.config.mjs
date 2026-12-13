import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path'

// Solo nel pacchetto: in sviluppo Vite usa script e connessioni proprie
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src ws://127.0.0.1:28080",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const csp = {
  name: 'mtc-csp',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
    injectTo: 'head-prepend',
  }],
};

// https://vitejs.dev/config
export default defineConfig({
  plugins: [vue(), csp],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      'chessground': resolve(import.meta.dirname, 'node_modules/chessground')
    }
  },
  build: {
    outDir: '.vite/renderer/main_window',
  }
});
