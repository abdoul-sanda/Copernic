import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('copernicElectron', {
  getStartupEnabled: (): Promise<boolean> => ipcRenderer.invoke('copernic:get-startup'),
  setStartupEnabled: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('copernic:set-startup', enabled),
  checkMediaAccess: (): Promise<{ microphone: string; camera: string }> =>
    ipcRenderer.invoke('copernic:check-media-access'),
  windowAction: (action: 'minimize' | 'maximize' | 'fullscreen' | 'close') =>
    ipcRenderer.invoke('copernic:window-action', action),
  onToggleMic: (cb: () => void) => {
    ipcRenderer.on('copernic:toggle-mic', cb);
    return () => ipcRenderer.removeListener('copernic:toggle-mic', cb);
  },
});
