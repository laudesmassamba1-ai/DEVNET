/**
 * La ligne d'aperçu d'une conversation.
 *
 * Un sticker, une photo ou une note vocale n'ont pas de texte : sans mot à
 * leur place, la liste affichait « Nouveau fil » sur une discussion en cours.
 */
export function messagePreview(message: {
  text?: string | null;
  sticker_id?: string | null;
  media_type?: string | null;
  media_url?: string | null;
}): string {
  const text = message.text?.trim();
  if (text) return text;
  if (message.sticker_id) return "Sticker";
  if (message.media_type === "audio") return "Note vocale";
  if (message.media_type === "video") return "Vidéo";
  if (message.media_type === "image" || message.media_url) return "Photo";
  return "";
}
