import { app, BrowserWindow, ipcMain, dialog, Menu, MenuItem, session, utilityProcess } from 'electron';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import started from 'electron-squirrel-startup';
import Store from 'electron-store';
import { checkForUpdates } from './updater.js';
import { sanitizeConfig } from './policy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Valori inseriti da Electron Forge durante la compilazione
const DEV_SERVER_URL = MAIN_WINDOW_VITE_DEV_SERVER_URL;
const WINDOW_NAME = MAIN_WINDOW_VITE_NAME;
const isDev = !app.isPackaged;

// Codice che distingue la finestra dell'applicazione da ogni altro client del
// server locale. Cambia a ogni avvio e non viene mai scritto su disco.
const serverToken = randomBytes(32).toString('hex');

const store = new Store();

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

function addAboutMenu() {
  const menu = Menu.getApplicationMenu();
  if (!menu) return;
  const about = {
    label: 'About',
    click: () => dialog.showMessageBox({
      type: 'info',
      title: 'About',
      message:
        'MindTheCheck Repertoire Engine is a companion to MindTheCheck Openings Repertoire (OR).\n' +
        'It allows the use of external chess engines (engines other than the one provided internally by OR) in External Usage mode. ' +
        'In Local Usage mode, it analyzes positions provided by FEN strings. Engine options can be modified and saved for future analyses.\n\n' +
        `Version: ${app.getVersion()}`,
    }),
  };
  const help = menu.items.find((item) => item.role === 'help' || item.label === 'Help');
  if (help?.submenu) {
    if (help.submenu.items.length > 0) help.submenu.append(new MenuItem({ type: 'separator' }));
    help.submenu.append(new MenuItem(about));
  } else {
    menu.append(new MenuItem({ label: 'Help', submenu: [about] }));
  }
  Menu.setApplicationMenu(menu);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 650,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.on('closed', () => { mainWindow = null; });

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

handle('open-file-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'All Files', extensions: ['*'] }],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const file = path.normalize(result.filePaths[0]);
  chosenPaths.add(file);
  server?.postMessage({ type: 'approve-path', path: file });
  return { path: file, name: path.basename(file) };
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
      error.code === 'EADDRINUSE'
        ? 'La porta 28080 è già usata da un altro programma.\nPort 28080 is already in use by another program.'
        : error.message
    );
    app.quit();
    return;
  }
  addAboutMenu();
  createWindow();
  if (!isDev) checkForUpdates();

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
