/**
 * Lire un contenu pour le modérer : la liste de ce qui est visible, et le
 * détail d'un contenu précis.
 *
 * Ce qui est privé (messages, publications « moi seul », salons secrets,
 * projets fermés) n'est jamais listé, et ne s'ouvre que si quelqu'un l'a
 * signalé ou si un contrôle l'a repéré.
 */
import { openProtectedValue } from "@/lib/security/fields";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

type Source = { table: string; owner: string; text: string; media?: string; state?: string; date?: string; hidden: string; page?: string };

/** Fragments SQL écrits ici, jamais reçus : le type demandé ne sert qu'à choisir une ligne. */
export const SOURCES: Record<string, Source> = {
  post: { table: "posts", owner: "author_id", text: "concat_ws(E'\\n', nullif(t.title, ''), nullif(t.text, ''), nullif(t.code, ''), nullif(t.link_url, ''))", media: "coalesce(nullif(t.media_url, ''), t.gif_url)", hidden: "t.visibility = 'prive'", page: "/post/" },
  comment: { table: "comments", owner: "author_id", text: "t.text", media: "t.gif_url", hidden: "exists (select 1 from public.posts p where p.id = t.post_id and p.visibility = 'prive')" },
  story: { table: "stories", owner: "author_id", text: "t.caption", media: "t.media_url", hidden: "t.audience = 'private'" },
  live: { table: "lives", owner: "host_id", text: "t.title", state: "t.state", date: "started_at", hidden: "false", page: "/live/" },
  event: { table: "events", owner: "host_id", text: "concat_ws(E'\\n', t.title, nullif(t.description, ''), nullif(t.place, ''), nullif(t.url, ''))", hidden: "t.visibility = 'prive'" },
  job_offer: { table: "job_offers", owner: "author_id", text: "concat_ws(E'\\n', t.title, t.company, nullif(t.description, ''), nullif(t.apply_url, ''))", hidden: "false", page: "/offres/" },
  community: { table: "communities", owner: "created_by", text: "concat_ws(E'\\n', t.name, nullif(t.description, ''))", hidden: "t.visibility = 'private'" },
  group: { table: "groups", owner: "created_by", text: "concat_ws(E'\\n', t.name, nullif(t.description, ''), nullif(t.rules, ''))", hidden: "t.visibility = 'secret'", page: "/groups/" },
  project: { table: "projects", owner: "created_by", text: "concat_ws(E'\\n', t.name, nullif(t.description, ''))", hidden: "t.visibility is distinct from 'public'", page: "/projects/" },
  sticker: { table: "stickers", owner: "owner_id", text: "t.name", state: "t.status", hidden: "t.visibility = 'prive' or coalesce(t.builtin, '') <> ''" },
  group_message: { table: "group_messages", owner: "author_id", text: "t.text", media: "coalesce(nullif(t.media_url, ''), t.gif_url)", hidden: "true" },
  direct_message: { table: "direct_messages", owner: "author_id", text: "t.text", media: "coalesce(nullif(t.media_url, ''), t.gif_url)", hidden: "true" },
  profile: { table: "users", owner: "id", text: "concat_ws(E'\\n', t.prenom, '@' || t.pseudo, nullif(t.bio, ''), nullif(t.links::text, '[]'))", media: "t.avatar_url", hidden: "false", page: "/u/" },
};
export const LISTED = ["post", "comment", "story", "live", "event", "job_offer", "community", "group", "project", "sticker"];

export type ContentItem = { id: string; type: string; author_id: string | null; author_pseudo: string | null; text: string; media: string; state: string | null; created_at: string };
export type ContentDetail = ContentItem & { page: string | null; image: string | null; phash: string | null; reports: number; author_sanctions: number };

const COLUMNS = (s: Source, length: number) => `t.id::text as id, t.${s.owner}::text as author_id, u.pseudo as author_pseudo,
  left(coalesce(${s.text}, ''), ${length}) as text, coalesce(${s.media ?? "''"}, '') as media, ${s.state ?? "null"}::text as state, t.${s.date ?? "created_at"}::text as created_at`;

export async function listContent(type: string, search: string, before: string | null): Promise<ContentItem[]> {
  const s = SOURCES[type];
  const { rows } = await getPostgresPool().query<ContentItem>(
    `select ${COLUMNS(s, 600)} from public.${s.table} t left join public.users u on u.id = t.${s.owner}
      where not (${s.hidden})
        and ($1 = '' or lower(u.pseudo) = lower(ltrim($1, '@')) or strpos(lower(coalesce(${s.text}, '')), lower($1)) > 0)
        and ($2::timestamptz is null or t.${s.date ?? "created_at"} < $2::timestamptz)
      order by t.${s.date ?? "created_at"} desc limit 40`,
    [search, before],
  );
  return rows.map((row) => ({ ...row, type }));
}

const IMAGE_MAX = 1_500_000;
const inline = (mime: string, bytes: Buffer) => `data:${mime};base64,${bytes.toString("base64")}`;

/** L'image elle-même : le hub n'a pas de session DevNet, et une image privée ne s'ouvre pas sans. */
async function imageOf(type: string, id: string, media: string): Promise<{ image: string | null; phash: string | null }> {
  const pool = getPostgresPool();
  if (type === "story") {
    const { rows } = await pool.query<{ mime: string; bytes: Buffer }>("select mime, bytes from public.story_media where story_id = $1 and byte_size <= $2 and mime like 'image/%'", [id, IMAGE_MAX]);
    if (rows[0]) return { image: inline(rows[0].mime, rows[0].bytes), phash: null };
  }
  const { rows } = await pool.query<{ mime: string; bytes: Buffer | null; url: string | null; poster_url: string | null; phash: string | null }>(
    `select mime, case when byte_size <= $2 and mime like 'image/%' then bytes end as bytes, url, poster_url, phash
       from public.media_files where path = public.media_path_of($1)`,
    [media, IMAGE_MAX],
  );
  const file = rows[0];
  if (file) {
    const remote = file.mime.startsWith("image/") ? file.url : file.poster_url;
    return { image: file.bytes?.length ? inline(file.mime, file.bytes) : remote?.startsWith("https://") ? remote : null, phash: file.phash };
  }
  return { image: /^(https:\/\/|data:image\/)/.test(media) ? media : null, phash: null };
}

/** `null` : introuvable. `"private"` : privé et jamais signalé, donc fermé à la modération. */
export async function readContent(type: string, id: string): Promise<ContentDetail | "private" | null> {
  const s = SOURCES[type];
  const { rows } = await getPostgresPool().query<ContentItem & { closed: boolean; reports: number; author_sanctions: number }>(
    `with said as (select
        (select count(*)::int from public.reports r where $1::text in (r.post_id::text, r.comment_id::text, r.message_id::text, r.story_id::text, r.direct_message_id::text, r.reported_user::text)) as reports,
        exists (select 1 from public.moderation_cases c where c.target_id = $1::text)
          or exists (select 1 from public.moderation_flags f where f.target_id = $1::text) as known)
      select ${COLUMNS(s, 8000)}, (${s.hidden}) and said.reports = 0 and not said.known as closed, said.reports,
             (select count(*)::int from public.user_sanctions x where x.user_id = t.${s.owner}) as author_sanctions
        from public.${s.table} t cross join said left join public.users u on u.id = t.${s.owner}
       where t.id = $1::${type === "sticker" ? "text" : "uuid"}`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  if (row.closed) return "private";
  const { closed: _, ...item } = row;
  const page = s.page ? `${s.page}${type === "profile" ? item.author_pseudo : id}` : null;
  return { ...item, type, page, text: await openProtectedValue(item.text), ...(await imageOf(type, id, item.media)) };
}

/** Un média repéré par les contrôles : il porte un chemin, pas un identifiant. */
export async function readMedia(path: string): Promise<ContentDetail | "private" | null> {
  const { rows } = await getPostgresPool().query<{ author_id: string; author_pseudo: string | null; created_at: string; known: boolean; author_sanctions: number }>(
    `select m.owner_id::text as author_id, u.pseudo as author_pseudo, m.created_at::text as created_at,
            not public.media_file_is_private(m.path)
              or exists (select 1 from public.moderation_flags f where f.target_type = 'media' and f.target_id = m.path)
              or exists (select 1 from public.moderation_cases c where c.target_type = 'media' and c.target_id = m.path) as known,
            (select count(*)::int from public.user_sanctions x where x.user_id = m.owner_id) as author_sanctions
       from public.media_files m left join public.users u on u.id = m.owner_id where m.path = $1`,
    [path],
  );
  const row = rows[0];
  if (!row) return null;
  if (!row.known) return "private";
  const { known: _, ...item } = row;
  return { ...item, id: path, type: "media", text: "", media: path, state: null, page: null, reports: 0, ...(await imageOf("media", path, `/api/media/${path}`)) };
}
