import type { AppIconId } from "../types";

/** Wählbare App-Symbole (Dateien in public/appicons und electron/appicons, Entwürfe in /design). */
export const DEFAULT_APP_ICON: AppIconId = "brief-creme";
export const APP_ICONS: { id: AppIconId; label: string }[] = [
  { id: "brief-creme", label: "Brief hell" },
  { id: "brief-dunkel", label: "Brief dunkel" },
  { id: "mond-creme", label: "Mond hell" },
  { id: "mond-dunkel", label: "Mond dunkel" },
  { id: "klassisch", label: "Klassisch blau" }
];

export function appIconSrc(id?: AppIconId) {
  const known = APP_ICONS.some((icon) => icon.id === id);
  return `./appicons/${known ? id : DEFAULT_APP_ICON}.png`;
}
