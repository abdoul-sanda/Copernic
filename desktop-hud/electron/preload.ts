import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('copernicElectron', {
  getStartupEnabled: (): Promise<boolean> => ipcRenderer.invoke('copernic:get-startup'),
  setStartupEnabled: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('copernic:set-startup', enabled),
  checkMediaAccess: (): Promise<{ microphone: string; camera: string }> =>
    ipcRenderer.invoke('copernic:check-media-access'),
  requestPermissions: (): Promise<{
    microphone: string;
    camera: string;
    screenCapture: boolean;
    notifications: boolean;
    appUserModelId: string;
  }> => ipcRenderer.invoke('copernic:request-permissions'),
  openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke('copernic:open-external', url),
  getAppInfo: (): Promise<{
    platform: string;
    arch: string;
    appVersion: string;
    userDataPath: string;
    isPackaged: boolean;
    appUserModelId: string;
  }> => ipcRenderer.invoke('copernic:get-app-info'),
  windowAction: (action: 'minimize' | 'maximize' | 'fullscreen' | 'close') =>
    ipcRenderer.invoke('copernic:window-action', action),
  onToggleMic: (cb: () => void) => {
    ipcRenderer.on('copernic:toggle-mic', cb);
    return () => ipcRenderer.removeListener('copernic:toggle-mic', cb);
  },
});
