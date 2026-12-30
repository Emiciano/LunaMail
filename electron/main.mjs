import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell, Tray } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LunaBackend } from "./backend.mjs";
import { SenderLogos } from "./sender-logos.mjs";
import { AppUpdater } from "./updater.mjs";
import { applyAppIcon, appIconImage, isAppIcon, updateShortcutIcons } from "./appicon.mjs";

app.commandLine.appendSwitch("js-flags", "--max-old-space-size=128");
app.commandLine.appendSwitch("disable-features", "HardwareMediaKeyHandling");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const isDev = !app.isPackaged;
let mainWindow;
let tray;
let quitting = false;
let backend;
let senderLogos;
let updater;

// Nur eine LunaMail darf laufen. Mehrere Prozesse schreiben sonst gleichzeitig in dieselbe
// lunamail.json und zerstören sie. Ein weiterer Start holt nur das vorhandene Fenster nach vorne.
const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());
}

function emit(event, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(event, payload);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "LunaMail",
    width: 1320,
    height: 860,
    minWidth: 1040,
    minHeight: 680,
    frame: false,
    backgroundColor: "#0f1216",
    show: false,
    icon: appIconImage(backend?.settings.appIcon),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: true
    }
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || "http://localhost:1420");
  } else {
    mainWindow.loadFile(path.join(root, "dist", "index.html"));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (["http:", "https:", "mailto:"].includes(parsed.protocol)) {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed popup URLs.
    }
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url === mainWindow.webContents.getURL()) return;
    try {
      const parsed = new URL(url);
      if (["http:", "https:", "mailto:"].includes(parsed.protocol)) {
        event.preventDefault();
        void shell.openExternal(parsed.toString());
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("focus", () => updater?.checkSoon());
  mainWindow.on("maximize", () => emit("window-maximized-changed", true));
  mainWindow.on("unmaximize", () => emit("window-maximized-changed", false));
  mainWindow.on("close", (event) => {
    if (quitting || !backend?.settings.runInBackground) return;
    event.preventDefault();
    mainWindow.hide();
  });
}

function createTray() {
  tray = new Tray(appIconImage(backend?.settings.appIcon));
  tray.setToolTip("LunaMail");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "LunaMail öffnen", click: showWindow },
    { label: "Jetzt synchronisieren", click: () => void backend.invoke("sync_all_messages", {}).catch(() => undefined) },
    { type: "separator" },
    { label: "Beenden", click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on("double-click", showWindow);
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

async function getReleaseHistory() {
  try {
    const response = await fetch("https://api.github.com/repos/Emiciano/LunaMail/releases?per_page=10", {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "LunaMail"
      }
    });
    if (!response.ok) return [];
    const releases = await response.json();
    if (!Array.isArray(releases)) return [];
    return releases.map((release) => ({
      version: String(release.tag_name || release.name || "").replace(/^v/i, ""),
      name: release.name || release.tag_name || "Release",
      notes: typeof release.body === "string" ? release.body : "",
      publishedAt: release.published_at || "",
      url: release.html_url || "https://github.com/Emiciano/LunaMail/releases"
    }));
  } catch {
    return [];
  }
}

function registerIpc() {
  ipcMain.handle("lunamail:invoke", async (_event, command, args) => {
    if (command === "show_main_window_cmd") return showWindow();
    if (command === "request_close") {
      if (backend.settings.runInBackground) mainWindow.hide();
      else mainWindow.close();
      return;
    }
    if (command === "open_external_link") {
      const url = new URL(String(args.url));
      if (!["http:", "https:", "mailto:"].includes(url.protocol)) throw new Error("Link-Schema ist nicht erlaubt.");
      await shell.openExternal(url.toString());
      return;
    }
    return backend.invoke(command, args || {});
  });
  ipcMain.handle("lunamail:sender-logo", async (_event, address) => {
    if (typeof address !== "string" || address.length > 320 || backend.settings.senderLogos === false) return null;
    senderLogos ??= new SenderLogos(path.join(app.getPath("userData"), "sender-logos"));
    return senderLogos.get(address);
  });
  ipcMain.handle("lunamail:update", async (_event, action) => {
    if (action === "status") return updater.state;
    if (action === "check") return updater.check();
    if (action === "download") return updater.download();
    if (action === "install") return updater.install(() => { quitting = true; });
    throw new Error("Unbekannte Update-Aktion.");
  });
  ipcMain.handle("lunamail:app-version", () => app.getVersion());
  ipcMain.handle("lunamail:app-icon", async (_event, id) => {
    if (!isAppIcon(id)) throw new Error("Unbekanntes App-Symbol.");
    // Gespeichert wird über save_settings; hier nur sofort anzeigen.
    applyAppIcon(id, mainWindow, tray);
    // Verknüpfungen im Hintergrund umstellen; die Taskleiste braucht dafür ein paar Sekunden.
    void updateShortcutIcons(id, { userData: app.getPath("userData"), desktop: app.getPath("desktop") }).catch(() => undefined);
    return id;
  });
  ipcMain.handle("lunamail:open-dialog", async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options.title,
      properties: options.multiple ? ["openFile", "multiSelections"] : ["openFile"],
      filters: options.filters
    });
    if (result.canceled) return null;
    return options.multiple ? result.filePaths : result.filePaths[0] || null;
  });
  ipcMain.handle("lunamail:save-dialog", async (_event, options = {}) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: options.title,
      defaultPath: options.defaultPath,
      filters: options.filters
    });
    return result.canceled ? null : result.filePath || null;
  });
  ipcMain.handle("lunamail:confirm", async (_event, message, options = {}) => {
    const result = await dialog.showMessageBox(mainWindow, {
      type: options.kind === "warning" ? "warning" : "question",
      title: options.title || "LunaMail",
      message,
      buttons: [options.okLabel || "OK", options.cancelLabel || "Abbrechen"],
      defaultId: 0,
      cancelId: 1
    });
    return result.response === 0;
  });
  ipcMain.handle("lunamail:release-history", async () => {
    return getReleaseHistory();
  });
  ipcMain.handle("lunamail:window", (_event, action, value) => {
    if (!mainWindow) return false;
    if (action === "minimize") mainWindow.minimize();
    if (action === "toggle-maximize") mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    if (action === "set-theme") {
      // Nur bekannte Designs annehmen; „silver“ ist ein dunkles Design.
      const light = value === "light";
      if (!light && value !== "dark" && value !== "silver") return false;
      nativeTheme.themeSource = light ? "light" : "dark";
      mainWindow.setBackgroundColor(light ? "#FFFFFF" : value === "silver" ? "#2D2E32" : "#000000");
    }
    if (action === "show") mainWindow.show();
    if (action === "focus") mainWindow.focus();
    return action === "is-maximized" ? mainWindow.isMaximized() : true;
  });
}

app.whenReady().then(async () => {
  if (!isPrimaryInstance) return;
  app.setAppUserModelId("com.lunamail.app");
  backend = new LunaBackend({
    dataDir: app.getPath("userData"),
    emit,
    showWindow,
    openExternal: (url) => shell.openExternal(url)
  });
  await backend.init();
  updater = new AppUpdater(emit, showWindow);
  registerIpc();
  createWindow();
  createTray();
  void updateShortcutIcons(backend.settings.appIcon, { userData: app.getPath("userData"), desktop: app.getPath("desktop") }).catch(() => undefined);
  updater.start();
});

app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", (event) => {
  event?.preventDefault?.();
});
app.on("activate", showWindow);
