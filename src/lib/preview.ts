/**
 * Macht aus dem Textauszug einer Mail eine ruhige Vorschauzeile: Links, Bildverweise wie
 * „[https://…/logo.png]“ oder „[image: Logo]“ und Trennlinien fallen weg, Leerraum wird
 * zusammengezogen. Reiner Text, es wird nichts als HTML ausgewertet.
 */
export function cleanPreview(text: string | undefined | null) {
  if (!text) return "";
  return text
    .replace(/\[(?:image|bild|cid):[^\]]*\]/gi, " ")
    .replace(/[[(<]\s*(?:https?:\/\/|www\.|mailto:)[^\])>]*[\])>]/gi, " ")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, " ")
    .replace(/[-_=*~]{3,}/g, " ")
    .replace(/\(\s*\)|\[\s*\]|<\s*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
