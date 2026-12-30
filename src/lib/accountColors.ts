/** Kontofarben aus der AS-Palette, wenn in den Einstellungen keine eigene Farbe gewählt ist. */
export const ACCOUNT_COLORS = ["#568A99", "#FF914D", "#E85E5E", "#7A6FD0", "#3F9D6B"];

export function accountColor(index: number, custom?: string) {
  if (custom) return custom;
  return ACCOUNT_COLORS[(index < 0 ? 0 : index) % ACCOUNT_COLORS.length];
}
