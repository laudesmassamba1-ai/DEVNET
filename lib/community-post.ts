import { api } from "@/lib/api/client";
import { plainError } from "@/lib/api/call";
import { domainOf, fetchLinkPreview, firstUrl, normalizeUrl, type LinkPreview } from "@/lib/link-preview";
import { createPoll, pollProblem, type PollDraft } from "@/lib/polls";
import { parseVideoUrl } from "@/lib/video-embed";

/** Une publication en cours d'écriture dans une communauté. */
export interface PostSheet {
  title: string; text: string; flair: string | null;
  image: { url: string } | null; gif: { url: string; alt: string } | null;
  link: string | null; preview: LinkPreview | null; poll: PollDraft | null;
  code: { text: string; lang: string } | null; warning: string | null;
}
export const BLANK: PostSheet = { title: "", text: "", flair: null, image: null, gif: null, link: null, preview: null, poll: null, code: null, warning: null };

/** Ce qui manque encore, ou `null`. */
export function sheetProblem(sheet: PostSheet, needsFlair: boolean): string | null {
  if (!sheet.title.trim() && !sheet.text.trim() && !sheet.image && !sheet.gif && !sheet.link?.trim() && !sheet.code?.text.trim() && !sheet.poll?.question.trim()) return "Écris un titre ou un texte";
  if (sheet.link?.trim() && !normalizeUrl(sheet.link)) return "L'adresse du lien n'est pas valide";
  if (needsFlair && !sheet.flair) return "Choisis une étiquette";
  return sheet.poll ? pollProblem(sheet.poll) : null;
}

const bare = (url: string): LinkPreview => ({ url, title: domainOf(url), description: "", image: "", site: domainOf(url) });

/** Publie. Rend l'identifiant et si l'équipe doit d'abord la relire. */
export async function publishIn(community: string, me: string, sheet: PostSheet, quoted?: string): Promise<{ id?: string; waiting?: boolean; error?: string; note?: string }> {
  const typed = sheet.link ? normalizeUrl(sheet.link) : null;
  const inText = typed ? null : firstUrl(sheet.text);
  const link = typed ? sheet.preview ?? (await fetchLinkPreview(typed)).preview ?? bare(typed) : inText && parseVideoUrl(inText) ? bare(inText) : null;
  const { data, error } = await api.from("posts").insert({
    author_id: me, community_id: community, flair_id: sheet.flair, title: sheet.title.trim(), text: sheet.text.trim(), content_warning: sheet.warning?.trim() ?? "",
    has_code: Boolean(sheet.code?.text.trim()), code: sheet.code?.text.trim() ?? "", lang: sheet.code?.lang ?? "",
    media_url: sheet.image?.url ?? "", media_type: sheet.image ? "image" : "", gif_url: sheet.gif?.url ?? "", gif_alt: sheet.gif?.alt ?? "",
    link_url: link?.url ?? "", link_title: link?.title ?? "", link_description: link?.description ?? "", link_image: link?.image ?? "", link_site: link?.site ?? "",
    ...(quoted ? { quoted_post_id: quoted } : {}),
  }).select("id, state").single();
  const row = data as { id: string; state?: string } | null;
  if (error || !row) return { error: plainError(error?.message ?? null, "Ta publication n'est pas partie, réessaie") };
  const failed = sheet.poll ? await createPoll(row.id, sheet.poll) : null;
  return { id: row.id, waiting: row.state === "attente", note: failed ? "Publié, mais le sondage n'a pas été ajouté" : undefined };
}

/* Un texte commencé reste sur l'appareil jusqu'à son envoi. */
const key = (community: string) => `devnet:communaute:${community}`;
export function readSheet(community: string): PostSheet {
  try {
    const kept = JSON.parse(localStorage.getItem(key(community)) ?? "null") as Partial<PostSheet> | null;
    return kept ? { ...BLANK, ...kept } : BLANK;
  } catch { return BLANK; }
}
export function keepSheet(community: string, sheet: PostSheet | null): void {
  try {
    if (sheet && sheetProblem(sheet, false) === null) localStorage.setItem(key(community), JSON.stringify(sheet));
    else localStorage.removeItem(key(community));
  } catch { /* Stockage plein ou refusé : le texte reste à l'écran. */ }
}
