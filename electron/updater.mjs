import { app, Notification } from "electron";
import updaterPackage from "electron-updater";

const { autoUpdater } = updaterPackage;

const FIRST_CHECK_DELAY_MS = 5_000;
// Alle 30 Minuten und beim Öffnen des Fensters suchen, damit ein neues Release ohne
// manuelles Suchen auftaucht. Schlägt eine Suche fehl (z. B. weil der Installer noch gebaut
// wird), kommt nach fünf Minuten ein neuer Versuch.
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const RETRY_AFTER_ERROR_MS = 5 * 60 * 1000;
const FOCUS_CHECK_MIN_GAP_MS = 10 * 60 * 1000;

/**
 * Updates über die GitHub-Releases (latest.yml aus release.yml). Gesucht wird automatisch,
 * geladen und installiert wird erst, wenn man in der App auf „Installieren“ tippt.
 * electron-updater prüft die SHA-512-Prüfsumme aus latest.yml vor der Installation.
 */
export class AppUpdater {
  constructor(emit, onNotificationClick) {
    this.emit = emit;
    this.onNotificationClick = onNotificationClick;
    this.lastCheckAt = 0;
    this.notifiedVersion = undefined;
    this.retryTimer = undefined;
    this.state = app.isPackaged ? { status: "idle" } : { status: "unsupported" };
    if (!app.isPackaged) return;

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;

    autoUpdater.on("checking-for-update", () => this.set({ status: "checking" }));
    autoUpdater.on("update-available", (info) => {
      this.set({ status: "available", version: info.version });
      this.notify(info.version);
    });
    autoUpdater.on("update-not-available", () => this.set({ status: "current", checkedAt: new Date().toISOString() }));
    autoUpdater.on("download-progress", (progress) => this.set({ ...this.state, status: "downloading", progress: Math.round(progress.percent) }));
    autoUpdater.on("update-downloaded", (info) => this.set({ status: "ready", version: info.version }));
    autoUpdater.on("error", (error) => {
      this.set({ ...this.state, status: "error", error: shortError(error) });
      this.scheduleRetry();
    });
  }

  start() {
    if (!app.isPackaged) return;
    setTimeout(() => void this.check(), FIRST_CHECK_DELAY_MS).unref?.();
    setInterval(() => void this.check(), CHECK_INTERVAL_MS).unref?.();
  }

  /** Beim Öffnen oder Fokussieren des Fensters, höchstens alle zehn Minuten. */
  checkSoon() {
    if (Date.now() - this.lastCheckAt < FOCUS_CHECK_MIN_GAP_MS) return;
    void this.check();
  }

  scheduleRetry() {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.check();
    }, RETRY_AFTER_ERROR_MS);
    this.retryTimer.unref?.();
  }

  /** Windows-Mitteilung, einmal pro neuer Version. */
  notify(version) {
    if (!version || this.notifiedVersion === version || !Notification.isSupported()) return;
    this.notifiedVersion = version;
    const notification = new Notification({
      title: "LunaMail-Update verfügbar",
      body: `Version ${version} ist bereit. Klicke hier, um sie zu installieren.`,
      silent: true
    });
    notification.on("click", () => this.onNotificationClick?.());
    notification.show();
  }

  set(state) {
    this.state = state;
    this.emit("update-status", state);
  }

  async check() {
    if (!app.isPackaged) return this.state;
    if (["checking", "downloading", "ready"].includes(this.state.status)) return this.state;
    this.lastCheckAt = Date.now();
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      this.set({ status: "error", error: shortError(error) });
      this.scheduleRetry();
    }
    return this.state;
  }

  async download() {
    if (this.state.status !== "available" && !(this.state.status === "error" && this.state.version)) return this.state;
    this.set({ status: "downloading", version: this.state.version, progress: 0 });
    try {
      await autoUpdater.downloadUpdate();
    } catch (error) {
      this.set({ status: "error", version: this.state.version, error: shortError(error) });
    }
    return this.state;
  }

  install(prepareQuit) {
    if (this.state.status !== "ready") return false;
    prepareQuit();
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return true;
  }
}

function shortError(error) {
  const message = error instanceof Error ? error.message : String(error);
  // Direkt nach dem Veröffentlichen eines Releases baut GitHub die Installationsdatei noch
  // (rund drei Minuten); bis dahin fehlt latest.yml und der Abruf endet mit 404.
  if (/latest\.yml/.test(message) && /404/.test(message)) {
    return "Die neue Version wird gerade noch gebaut. Bitte in ein paar Minuten erneut suchen.";
  }
  return message.split("\n")[0].slice(0, 200);
}
