import 'bootstrap/dist/css/bootstrap.min.css';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './assets/fonts.css';
import './assets/theme.css';

import { createApp } from 'vue';
import App from './App.vue';
import { init } from './store.js';

init().then(() => createApp(App).mount('#app'));
