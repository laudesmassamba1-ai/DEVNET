/**
 * Ce qu'un écran peut suivre, et par quel cadre.
 *
 * La liste est fermée : l'appel « quoi de neuf ? » ne sait rien lire d'autre.
 * `keys` retrouve la ligne, `give` est ce que l'écran reçoit. Un écran qui se
 * contente de relire sa liste n'a besoin que de la clé.
 */
export interface Watched {
  keys: readonly string[];
  /** Colonnes rendues ; `null` pour la ligne entière. */
  give: readonly string[] | null;
  /** Colonne de cadre → vérification de lecture pour une suppression. */
  scopes: Readonly<Record<string, string>>;
  /** Suivie sans cadre : le fil et les stories. */
  open?: boolean;
  /** Une ligne reçue deux fois s'y range sans doublon. */
  replays?: string;
}

const COMMUNITY = "select public.can_read_community($1::uuid) as ok";
const CHANNEL = "select public.can_see_channel($1::uuid) as ok";
const GROUP = "select public.is_group_member($1::uuid) as ok";
const CONVERSATION = "select exists (select 1 from public.conversations c where c.id = $1) as ok";
const PROJECT = "select public.can_read_project($1::uuid) as ok";

export const WATCHED: Readonly<Record<string, Watched>> = {
  posts: { keys: ["id"], give: null, scopes: { community_id: COMMUNITY }, open: true },
  stories: { keys: ["id"], give: ["id"], scopes: {}, open: true },
  direct_messages: { keys: ["id"], give: null, scopes: { conversation_id: CONVERSATION }, replays: "conversation_id" },
  conversations: { keys: ["id"], give: ["id"], scopes: { participants: "" } },
  // Qui a lu : la ligne dit seulement de relire, l'heure passe par `conversation_reads`.
  conversation_members: { keys: ["conversation_id", "user_id"], give: ["conversation_id", "user_id"], scopes: { conversation_id: CONVERSATION } },
  group_messages: { keys: ["id"], give: null, scopes: { group_id: GROUP, channel_id: CHANNEL }, replays: "channel_id" },
  group_message_pins: { keys: ["channel_id", "message_id"], give: ["channel_id", "message_id"], scopes: { group_id: GROUP, channel_id: CHANNEL } },
  // Un canal qui change fait relire la liste ; un fil arrive tel quel.
  channels: { keys: ["id"], give: ["id"], scopes: { group_id: GROUP } },
  group_threads: { keys: ["id"], give: null, scopes: { channel_id: CHANNEL } },
  community_members: { keys: ["community_id", "user_id"], give: ["community_id", "user_id"], scopes: { community_id: COMMUNITY } },
  community_pinned_posts: { keys: ["community_id", "post_id"], give: ["community_id", "post_id"], scopes: { community_id: COMMUNITY } },
  project_sessions: { keys: ["project_id", "user_id"], give: ["project_id", "user_id"], scopes: { project_id: PROJECT } },
  git_files: { keys: ["project_id", "branch", "path"], give: ["path", "branch", "updated_by", "updated_at"], scopes: { project_id: PROJECT } },
};

/** Colonnes lourdes ou inutiles à l'écran, jamais rendues. */
export const NEVER_GIVEN = new Set(["search_vector", "liked_by"]);

export const MAX_WATCHES = 24;

export interface Watch {
  table: string;
  column: string | null;
  scope: string | null;
}

/**
 * Lit `community_id=eq.<id>` ou `participants=cs.{<id>}`. `null` si l'écran
 * demande autre chose. L'identifiant d'une conversation contient un `|`.
 */
export function parseWatch(table: string, filter: string | null): Watch | null {
  const known = Object.hasOwn(WATCHED, table) ? WATCHED[table] : null;
  if (!known) return null;
  if (!filter) return known.open ? { table, column: null, scope: null } : null;
  const found = /^([a-z_]+)=(?:eq\.([\w|-]{1,80})|cs\.\{([\w-]{1,80})\})$/.exec(filter);
  const scope = found?.[2] ?? found?.[3];
  if (!found || !scope || !Object.hasOwn(known.scopes, found[1])) return null;
  return { table, column: found[1], scope };
}

/** `[indice du suivi, geste, numéro, ligne, ancienne ligne]` */
export type NewsEvent = [number, "INSERT" | "UPDATE" | "DELETE", number, Record<string, unknown>, Record<string, unknown>];

export interface NewsRequest {
  /** `[table, filtre, point de départ]` */
  w: [string, string | null, string | null][];
  /** Vrai quand l'appareil voudrait une ligne ouverte. */
  line?: boolean;
}

export interface NewsReply {
  /** Point à redonner au prochain appel. */
  c: string;
  e: NewsEvent[];
  /** Change dès que les non-lus changent. */
  bell: string;
  /** L'appel qui sonne, s'il y en a un. */
  ring: string | null;
  line?: { url: string; ticket: string } | null;
}
