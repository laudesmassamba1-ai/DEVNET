/**
 * La ligne d'aperçu d'une conversation.
 *
 * Un sticker, une photo ou une note vocale n'ont pas de texte : sans mot à
 * leur place, la liste affichait « Nouveau fil » sur une discussion en cours.
 */
import { objectsIn, onlyObject, type ObjectKind } from "@/lib/object-links";

/** Une adresse de DevNet envoyée seule se nomme, elle ne s'épelle pas. */
const SHARED: Record<ObjectKind, string> = {
  direct: "Direct partagé", publication: "Publication partagée", projet: "Projet partagé", lecon: "Leçon partagée",
  chapitre: "Chapitre partagé", membre: "Profil partagé", communaute: "Communauté partagée",
};

export function messagePreview(message: {
  text?: string | null;
  sticker_id?: string | null;
  media_type?: string | null;
  media_url?: string | null;
  media_name?: string | null;
  poll?: string | null;
}): string {
  const text = message.text?.trim();
  if (message.poll && text) return `Sondage : ${text.split("\n")[0]}`;
  if (text) return onlyObject(text) ? SHARED[objectsIn(text)[0].kind] : text;
  if (message.sticker_id) return "Sticker";
  if (message.media_type === "audio") return "Note vocale";
  if (message.media_type === "video") return "Vidéo";
  if (message.media_type === "file") return message.media_name || "Fichier";
  if (message.media_type === "image" || message.media_url) return "Photo";
  return "";
}
