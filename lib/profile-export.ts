/** L'export côté navigateur : un seul appel, puis la preuve que le fichier est complet. */
import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";

/** Un refus expliqué par le serveur, à montrer tel quel. */
export class ExportRefused extends Error {}

export async function exportText(me: string, profile: unknown): Promise<string> {
  if (isDemoMode()) {
    const mine = async (table: string, column: string) => (await api.from(table).select("*").eq(column, me)).data ?? [];
    const [publications, commentaires, signets, abonnements] = await Promise.all([
      mine("posts", "author_id"), mine("comments", "author_id"), mine("bookmarks", "user_id"), mine("follows", "follower_id"),
    ]);
    return JSON.stringify({ service: "DevNet, mode démonstration", exporte_le: new Date().toISOString(), profil: [profile], publications, commentaires, signets, abonnements }, null, 1);
  }
  const response = await fetch("/api/account/export", { cache: "no-store" });
  if (!response.ok) {
    const refused = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ExportRefused(refused?.error ?? "L’export est indisponible, réessaie.");
  }
  const text = await response.text();
  // Une lecture coupée en route laisse un fichier mal fermé : il ne se télécharge pas.
  JSON.parse(text);
  return text;
}
