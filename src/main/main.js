import { app, BrowserWindow, ipcMain, dialog, Menu, nativeImage, session, utilityProcess } from 'electron';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import started from 'electron-squirrel-startup';
import Store from 'electron-store';
import { checkForUpdates } from './updater.js';
import { sanitizeConfig } from './policy.js';
import { text } from './texts.js';
import { DOT, GEAR_FRAMES } from './icons.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Valori inseriti da Electron Forge durante la compilazione
const DEV_SERVER_URL = MAIN_WINDOW_VITE_DEV_SERVER_URL;
const WINDOW_NAME = MAIN_WINDOW_VITE_NAME;
const isDev = !app.isPackaged;

// Codice che distingue la finestra dell'applicazione da ogni altro client del
// server locale. Cambia a ogni avvio e non viene mai scritto su disco.
const serverToken = randomBytes(32).toString('hex');

const store = new Store();

const language = () => store.get('language') ?? (app.getLocale().startsWith('it') ? 'it' : 'en');
const t = (key) => text(language(), key);

let mainWindow = null;
let server = null;
let stopping = false;

// File scelti dall'utente con la finestra di apertura, in questa sessione
const chosenPaths = new Set();
const isApprovedPath = (file) =>
  chosenPaths.has(file) || (store.get('engines') ?? []).some((e) => e.path === file);

function startServer() {
  return new Promise((resolve, reject) => {
    server = utilityProcess.fork(path.join(__dirname, 'server.js'), [], {
      serviceName: 'MTC engine server', stdio: 'inherit',
    });
    server.on('message', (message) => {
      if (message.type === 'server-up') resolve();
      else if (message.type === 'server-error') {
        reject(Object.assign(new Error(message.message), { code: message.code }));
      }
    });
    server.once('exit', (code) => {
      server = null;
      reject(new Error('Server exited with code ' + code));
    });
    server.postMessage({ type: 'start', config: store.store, token: serverToken, dev: isDev });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'MindTheCheck Repertoire Engine',
    icon: image(GEAR_FRAMES[0]),
    width: 1020,
    height: 760,
    minWidth: 720,
    minHeight: 520,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.on('closed', () => { clearInterval(spinner); spinner = null; mainWindow = null; });
  mainWindow.on('page-title-updated', (event) => event.preventDefault());

  // La finestra mostra solo la propria pagina
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());

  if (DEV_SERVER_URL) mainWindow.loadURL(DEV_SERVER_URL);
  else mainWindow.loadFile(path.join(__dirname, `../renderer/${WINDOW_NAME}/index.html`));
}

// --- Richieste della finestra ------------------------------------------------

const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
  if (!mainWindow || event.senderFrame !== mainWindow.webContents.mainFrame) {
    throw new Error('Not allowed');
  }
  return fn(...args);
});

handle('get-server-token', () => serverToken);

handle('get-app-info', () => ({
  version: app.getVersion(),
  language: language(),
  cpus: os.availableParallelism(),
  memory: Math.round(os.totalmem() / 2 ** 20), // MB
  engines: store.get('engines') ?? [],
  current: store.get('current-engine') ?? 0,
}));

handle('open-file-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    title: t('choose_engine'),
    filters: [
      ...(process.platform === 'win32' ? [{ name: t('programs'), extensions: ['exe'] }] : []),
      { name: t('all_files'), extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const file = path.normalize(result.filePaths[0]);
  chosenPaths.add(file);
  server?.postMessage({ type: 'approve-path', path: file });
  return { path: file, name: path.basename(file) };
});

// --- Stato visibile con la finestra ridotta a icona ---------------------------

const APP_TITLE = 'MindTheCheck Repertoire Engine';

/** Immagine con le versioni per schermi normali e ad alta densita'. */
function image([normal, double]) {
  const img = nativeImage.createFromDataURL(normal);
  img.addRepresentation({ scaleFactor: 2, dataURL: double });
  return img;
}
let gears = null;
let connectedDot = null;
let spinner = null;

/** L'ingranaggio dell'icona gira mentre il motore calcola. */
function spin(on) {
  gears ??= GEAR_FRAMES.map(image);
  if (on && !spinner) {
    let frame = 0;
    spinner = setInterval(() => {
      frame = (frame + 1) % gears.length;
      mainWindow?.setIcon(gears[frame]);
    }, 90);
  } else if (!on && spinner) {
    clearInterval(spinner);
    spinner = null;
    mainWindow?.setIcon(gears[0]);
  }
}

handle('set-activity', (state) => {
  const connected = state?.connected === true;
  const working = state?.working === true;
  const parts = [connected && t('title_connected'), working && t('title_working')].filter(Boolean);
  mainWindow.setTitle(parts.length ? `${APP_TITLE} — ${parts.join(', ')}` : APP_TITLE);
  spin(working);
  if (process.platform !== 'win32') return;
  connectedDot ??= image(DOT);
  mainWindow.setOverlayIcon(connected ? connectedDot : null, connected ? t('title_connected') : '');
});

handle('save-config-data', (data) => {
  if (typeof data !== 'string') return;
  store.set(sanitizeConfig(JSON.parse(data), isApprovedPath));
  server?.postMessage({ type: 'config', config: store.store });
});

// --- Ciclo di vita -------------------------------------------------------------

async function start() {
  if (store.get('current-engine') === undefined) store.set('current-engine', 0);

  // Nessun permesso (microfono, notifiche, ...) serve a questa pagina
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => callback(false));

  try {
    await startServer();
  } catch (error) {
    console.error('Failed to start server:', error);
    dialog.showErrorBox(
      'MindTheCheck Repertoire Engine',
      error.code === 'EADDRINUSE' ? t('port_busy') : error.message
    );
    app.quit();
    return;
  }
  // Su macOS il menu serve per le scorciatoie di copia e incolla
  if (!isDev && process.platform !== 'darwin') Menu.setApplicationMenu(null);
  createWindow();
  if (!isDev) checkForUpdates(t);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Prima di uscire il server chiude il motore, che altrimenti resterebbe attivo
app.on('before-quit', (event) => {
  if (!server || stopping) return;
  event.preventDefault();
  stopping = true;
  const done = () => app.quit();
  const timer = setTimeout(() => { server?.kill(); done(); }, 3000);
  server.once('exit', () => { clearTimeout(timer); done(); });
  server.postMessage({ type: 'stop' });
});

// `started`: avvio da parte dell'installer, solo per creare i collegamenti
if (started || !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(start);
}
