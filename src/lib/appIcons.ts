import type { AppIconId } from "../types";

/** Wählbare App-Symbole (Dateien in public/appicons und electron/appicons, Entwürfe in /design). */
export const DEFAULT_APP_ICON: AppIconId = "streifen-creme";
export const APP_ICONS: { id: AppIconId; label: string }[] = [
  { id: "streifen-creme", label: "Streifen-Brief hell" },
  { id: "streifen-dunkel", label: "Streifen-Brief dunkel" },
  { id: "bogen-creme", label: "Bogen-Brief hell" },
  { id: "bogen-dunkel", label: "Bogen-Brief dunkel" },
  { id: "klassisch", label: "Klassisch blau" }
];

export function appIconSrc(id?: AppIconId) {
  const known = APP_ICONS.some((icon) => icon.id === id);
  return `./appicons/${known ? id : DEFAULT_APP_ICON}.png`;
}
