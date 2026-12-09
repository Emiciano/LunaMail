const { contextBridge, ipcRenderer } = require("electron");

const allowedEvents = new Set([
  "sync-account-complete",
  "sync-account-error",
  "email-hydrated",
  "snooze-due",
  "window-maximized-changed",
  "update-status"
]);

contextBridge.exposeInMainWorld("electronAPI", {
  invoke: (command, args = {}) => ipcRenderer.invoke("lunamail:invoke", command, args),
  on: (event, callback) => {
    if (!allowedEvents.has(event)) throw new Error(`Unzulässiges Event: ${event}`);
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(event, listener);
    return () => ipcRenderer.removeListener(event, listener);
  },
  updates: {
    status: () => ipcRenderer.invoke("lunamail:update", "status"),
    check: () => ipcRenderer.invoke("lunamail:update", "check"),
    download: () => ipcRenderer.invoke("lunamail:update", "download"),
    install: () => ipcRenderer.invoke("lunamail:update", "install")
  },
  senderLogo: (address) => ipcRenderer.invoke("lunamail:sender-logo", address),
  getVersion: () => ipcRenderer.invoke("lunamail:app-version"),
  setAppIcon: (id) => ipcRenderer.invoke("lunamail:app-icon", id),
  getReleaseHistory: () => ipcRenderer.invoke("lunamail:release-history"),
  openDialog: (options) => ipcRenderer.invoke("lunamail:open-dialog", options),
  saveDialog: (options) => ipcRenderer.invoke("lunamail:save-dialog", options),
  confirm: (message, options) => ipcRenderer.invoke("lunamail:confirm", message, options),
  window: {
    minimize: () => ipcRenderer.invoke("lunamail:window", "minimize"),
    toggleMaximize: () => ipcRenderer.invoke("lunamail:window", "toggle-maximize"),
    isMaximized: () => ipcRenderer.invoke("lunamail:window", "is-maximized"),
    startDragging: () => Promise.resolve(),
    setTheme: (theme) => ipcRenderer.invoke("lunamail:window", "set-theme", theme),
    show: () => ipcRenderer.invoke("lunamail:window", "show"),
    focus: () => ipcRenderer.invoke("lunamail:window", "focus"),
    onMaximizedChange: (callback) => {
      const listener = (_event, maximized) => callback(maximized);
      ipcRenderer.on("window-maximized-changed", listener);
      return () => ipcRenderer.removeListener("window-maximized-changed", listener);
    }
  }
});
