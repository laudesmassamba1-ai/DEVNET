/** Un message commencé attend dans sa conversation, sur cet appareil. */
const PREFIX = "devnet:brouillon:";

export function readDraft(place: string): string {
  try { return window.localStorage.getItem(PREFIX + place) ?? ""; } catch { return ""; }
}
export function writeDraft(place: string, text: string): void {
  try {
    if (text.trim()) window.localStorage.setItem(PREFIX + place, text.slice(0, 4_000));
    else window.localStorage.removeItem(PREFIX + place);
  } catch { /* stockage fermé : le brouillon vit le temps de l'écran */ }
}
