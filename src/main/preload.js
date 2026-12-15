// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electron', {
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  saveConfigData: (data) => ipcRenderer.invoke('save-config-data', data),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  getServerToken: () => ipcRenderer.invoke('get-server-token'),
  setActivity: (state) => ipcRenderer.invoke('set-activity', state),
});
