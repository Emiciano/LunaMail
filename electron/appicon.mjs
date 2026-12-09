// App-Symbol zum Umschalten wie in AS-Cloud und AS-Management: Fenster (Taskleiste),
// Infobereich und unter Windows auch die Verknüpfungen im Startmenü, auf dem Desktop
// und in der Taskleiste. Ein angehefteter Taskleisten-Knopf zeigt immer das Symbol
// seiner Verknüpfung, darum werden die .lnk-Dateien mit umgestellt.
import { nativeImage, shell } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const iconDir = path.join(here, "appicons");

/** „streifen-creme“ ist auch das Symbol der .exe. */
export const DEFAULT_APP_ICON = "streifen-creme";
export const APP_ICON_IDS = ["streifen-creme", "streifen-dunkel", "bogen-creme", "bogen-dunkel", "klassisch"];

export function isAppIcon(id) {
  return typeof id === "string" && APP_ICON_IDS.includes(id);
}

function iconFile(id, ext) {
  return path.join(iconDir, `${isAppIcon(id) ? id : DEFAULT_APP_ICON}.${ext}`);
}

/** Symbol für Fenster und Infobereich. */
export function appIconImage(id) {
  return nativeImage.createFromPath(iconFile(id, process.platform === "win32" ? "ico" : "png"));
}

export function applyAppIcon(id, window, tray) {
  const image = appIconImage(id);
  if (image.isEmpty()) return;
  if (window && !window.isDestroyed()) window.setIcon(image);
  tray?.setImage(image);
}

async function lnkFiles(dirs) {
  const found = [];
  for (const dir of dirs) {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".lnk")) found.push(path.join(dir, entry.name));
    }
  }
  return found;
}

/**
 * Verknüpfungen, die auf diese .exe zeigen, auf das gewählte Symbol stellen (nur Windows).
 * Die .ico liegt dafür als echte Datei im Benutzerordner, weil Windows nicht in app.asar lesen kann.
 */
export async function updateShortcutIcons(id, { userData, desktop }) {
  if (process.platform !== "win32" || !isAppIcon(id)) return;
  const exe = process.execPath;
  let icon = exe;
  if (id !== DEFAULT_APP_ICON) {
    const target = path.join(userData, "icons", `${id}.ico`);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, await fs.readFile(iconFile(id, "ico")));
    icon = target;
  }
  const appData = process.env.APPDATA;
  if (!appData) return;
  const dirs = [
    path.join(appData, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar"),
    path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs"),
    desktop
  ].filter(Boolean);
  const exeNorm = exe.toLowerCase();
  for (const lnk of await lnkFiles(dirs)) {
    try {
      const link = shell.readShortcutLink(lnk);
      if (String(link.target || "").toLowerCase() !== exeNorm) continue;
      if (String(link.icon || "").toLowerCase() === icon.toLowerCase() && (link.iconIndex || 0) === 0) continue;
      shell.writeShortcutLink(lnk, "update", { icon, iconIndex: 0 });
    } catch {
      // Fremde oder kaputte Verknüpfung: überspringen.
    }
  }
}
