/**
 * « Exporter mes données » : tout ce qu'un membre a écrit, choisi ou reçu,
 * dans un seul fichier.
 *
 * La lecture se fait côté serveur, et non sous l'identité du membre : les
 * règles d'affichage cachent à quelqu'un ses propres messages une fois le
 * salon quitté ou le direct fermé, alors qu'ils restent à lui. C'est donc le
 * filtre de chaque section qui garantit que la ligne lui appartient ; `$1`
 * vient toujours de la session, jamais de la requête. Seules les colonnes
 * qu'un membre peut lire sortent.
 *
 * Le fichier part au fil de la lecture, une page à la fois.
 */
import { loadRestSchema } from "@/lib/rest/schema";
import { openProtectedRow } from "@/lib/security/fields";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

type Section = {
  key: string;
  table: string;
  /** Colonnes qui désignent le membre : une seule suffit à garder la ligne. */
  mine?: string[];
  /** Quand la ligne n'est à lui que par une autre table. */
  where?: string;
  /** Table réservée au serveur : les seules colonnes à donner. */
  columns?: string[];
};

const own = (key: string, table: string, ...mine: string[]): Section => ({ key, table, mine });

export const EXPORT_SECTIONS: Section[] = [
  own("profil", "users", "id"),
  own("publications", "posts", "author_id"),
  { key: "versions_de_publications", table: "post_versions", where: "exists (select 1 from public.posts p where p.id = b.post_id and p.author_id = $1)" },
  own("brouillons", "post_drafts", "author_id"),
  own("sondages", "polls", "author_id"),
  { key: "choix_de_sondages", table: "poll_options", where: "exists (select 1 from public.polls p where p.id = b.poll_id and p.author_id = $1)" },
  own("votes_aux_sondages", "poll_votes", "user_id"),
  own("commentaires", "comments", "author_id"),
  own("likes", "post_likes", "user_id"),
  own("republications", "reposts", "user_id"),
  own("reactions", "reactions", "user_id"),
  own("signets", "bookmarks", "user_id"),
  own("dossiers_de_signets", "bookmark_folders", "user_id"),
  own("recherches_gardees", "saved_searches", "user_id"),
  own("statuts", "stories", "author_id"),
  own("likes_de_statuts", "story_likes", "user_id"),
  own("reponses_aux_statuts", "story_replies", "from_id"),
  own("stickers", "stickers", "owner_id"),
  own("collections_de_stickers", "sticker_collections", "owner_id"),
  own("fichiers_envoyes", "media_files", "owner_id"),
  own("abonnements_et_abonnes", "follows", "follower_id", "followee_id"),
  own("demandes_d_abonnement", "follow_requests", "follower_id", "followee_id"),
  own("demandes_d_ami", "friend_requests", "sender_id", "recipient_id"),
  own("listes", "user_lists", "owner_id"),
  { key: "membres_des_listes", table: "user_list_members", where: "exists (select 1 from public.user_lists l where l.id = b.list_id and l.owner_id = $1)" },
  own("comptes_bloques", "user_blocks", "blocker_id"),
  own("comptes_masques", "user_mutes", "muter_id"),
  own("reglages_de_securite", "user_safety_settings", "user_id"),
  own("messages_prives_envoyes", "direct_messages", "author_id"),
  own("conversations", "conversation_members", "user_id"),
  // L'état reste dehors : il dirait à quelqu'un que sa demande a été refusée.
  { key: "demandes_de_message_envoyees", table: "message_requests", mine: ["sender_id"], columns: ["id", "recipient_id", "text", "created_at"] },
  { key: "groupes_de_messages_crees", table: "conversations", mine: ["created_by"], columns: ["id", "title", "about", "created_at"] },
  own("messages_effaces_chez_moi", "message_hidden", "user_id"),
  own("messages_epingles", "conversation_pins", "pinned_by"),
  own("reactions_aux_messages", "message_reactions", "user_id"),
  own("votes_aux_sondages_de_messages", "message_votes", "user_id"),
  { key: "derniere_visite", table: "user_presence", mine: ["user_id"], columns: ["user_id", "seen_at"] },
  own("salons_crees", "groups", "created_by"),
  own("salons_rejoints", "group_members", "user_id"),
  own("messages_de_salon", "group_messages", "author_id"),
  own("canaux_crees", "channels", "created_by"),
  own("lecture_des_canaux", "channel_members", "user_id"),
  own("canaux_prives_ouverts", "channel_access", "user_id"),
  own("fils_et_sujets_ouverts", "group_threads", "created_by"),
  own("emojis_de_salon_ajoutes", "group_emojis", "created_by"),
  { key: "robots_de_salon_crees", table: "group_webhooks", mine: ["created_by"], columns: ["id", "group_id", "channel_id", "name", "created_at", "last_used_at"] },
  own("demandes_d_entree", "group_join_requests", "user_id"),
  own("communautes", "community_members", "user_id"),
  own("votes_de_communaute", "community_post_votes", "user_id"),
  own("votes_aux_commentaires", "comment_votes", "user_id"),
  own("demandes_d_entree_en_communaute", "community_requests", "user_id"),
  own("invitations_en_communaute", "community_invites", "user_id"),
  { key: "signalements_aux_communautes", table: "community_reports", mine: ["reporter_id"], columns: ["id", "community_id", "post_id", "comment_id", "rule", "note", "created_at"] },
  own("projets", "projects", "created_by"),
  own("equipes_de_projet", "project_members", "user_id"),
  own("fichiers_de_projet", "git_files", "updated_by"),
  own("commits", "git_commits", "author_id"),
  own("tickets", "issues", "author_id"),
  own("commentaires_de_tickets", "issue_comments", "author_id"),
  own("demandes_de_fusion", "pull_requests", "author_id"),
  own("pages_de_projet", "project_pages", "author_id"),
  own("taches_de_projet", "project_tasks", "created_by", "assignee"),
  own("candidatures_a_des_projets", "project_applications", "user_id"),
  own("notes_de_projets", "project_ratings", "voter_id"),
  own("extraits_de_code", "snippets", "author_id"),
  own("preuves", "proofs", "user_id"),
  own("connexion_github", "github_connections", "user_id"),
  own("offres_publiees", "job_offers", "author_id"),
  own("candidatures_envoyees", "job_applications", "user_id"),
  own("profil_de_mentor", "mentors", "user_id"),
  own("demandes_de_mentorat", "mentor_requests", "mentor_id", "mentee_id"),
  own("evenements_crees", "events", "host_id"),
  own("inscriptions_aux_evenements", "event_attendees", "user_id"),
  own("equipes_creees", "event_teams", "owner_id"),
  own("equipes_rejointes", "event_team_members", "user_id"),
  own("directs", "lives", "host_id"),
  own("messages_de_direct", "live_messages", "author_id"),
  own("questions_de_direct", "live_questions", "author_id"),
  own("reponses_de_direct", "live_answers", "user_id"),
  own("shift180_cours", "shift180_courses", "user_id"),
  own("shift180_jours", "shift180_days", "user_id"),
  own("shift180_exercices", "shift180_exercises", "user_id"),
  own("shift180_examens", "shift180_exams", "user_id"),
  own("shift180_certificats", "shift180_certificates", "user_id"),
  own("notifications", "notifications", "recipient_id"),
  own("reglages_de_notifications", "notification_preferences", "user_id"),
  own("signalements_envoyes", "reports", "reporter_id"),
  own("sanctions_recues", "user_sanctions", "user_id"),
  own("recours", "sanction_appeals", "user_id"),
  own("demandes_sur_les_donnees", "compliance_requests", "user_id"),
];

/**
 * Jamais dans le fichier : les secrets, les empreintes techniques, et le nom
 * des modérateurs qui ont traité un dossier.
 */
const NEVER = new Set([
  "bytes", "phash", "sha256", "token_ref", "token_hash", "metadata", "endpoint",
  "issued_by", "lifted_by", "reviewed_by", "handled_by", "case_id", "source_flag", "decided_by",
]);

const PAGE = 400;
const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** La requête d'une section, ou `null` si la table n'est pas lisible ici. */
async function sectionSql(section: Section): Promise<string | null> {
  if (section.columns) {
    return `select ${section.columns.map((name) => `b.${quote(name)}`).join(", ")} from public.${quote(section.table)} b where ${(section.mine ?? []).map((name) => `b.${quote(name)} = $1`).join(" or ")} order by b.${quote(section.columns[0])} limit ${PAGE} offset $2`;
  }
  const table = (await loadRestSchema()).tables.get(section.table);
  if (!table) return null;
  const columns = [...table.columns.entries()].filter(([name, column]) => column.readable && !NEVER.has(name)).map(([name]) => `b.${quote(name)}`);
  if (columns.length === 0) return null;
  const mine = section.where ?? (section.mine ?? []).map((name) => `b.${quote(name)} = $1`).join(" or ");
  const order = table.primaryKey.length ? table.primaryKey.map((name) => `b.${quote(name)}`).join(", ") : "b.ctid";
  return `select ${columns.join(", ")} from public.${quote(section.table)} b where ${mine} order by ${order} limit ${PAGE} offset $2`;
}

/** Le fichier JSON, morceau par morceau. Une lecture qui échoue arrête tout : pas d'export tronqué en silence. */
export async function* exportChunks(me: string, account: Record<string, unknown>): AsyncGenerator<string> {
  yield `{\n"service": "DevNet",\n"exporte_le": ${JSON.stringify(new Date().toISOString())},\n"compte": ${JSON.stringify(account, null, 1)}`;
  for (const section of EXPORT_SECTIONS) {
    const sql = await sectionSql(section);
    if (!sql) continue;
    yield `,\n${JSON.stringify(section.key)}: [`;
    for (let from = 0, first = true; ; from += PAGE) {
      const { rows } = await getPostgresPool().query<Record<string, unknown>>(sql, [me, from]);
      for (const row of rows) {
        // Les textes chiffrés au repos sortent lisibles : ce sont les siens.
        yield `${first ? "\n" : ",\n"}${JSON.stringify(await openProtectedRow(section.table, row))}`;
        first = false;
      }
      if (rows.length < PAGE) break;
    }
    yield "]";
  }
  yield "\n}\n";
}
