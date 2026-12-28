/**
 * La ligne ouverte : le serveur dit « ça a bougé », jamais quoi.
 *
 * Un petit service chez Cloudflare garde une connexion par appareil. Après une
 * écriture, on lui donne la liste des membres concernés et un mot (« message »,
 * « fil »…). L'appareil demande alors les nouveautés à DevNet, avec ses propres
 * droits. Aucun texte, aucun nom, aucune image ne passe par ce service.
 *
 * Sans `LIVE_LINE_URL` ni `LIVE_LINE_SECRET`, rien ne part et l'application
 * continue avec son appel espacé.
 */
import { createHmac } from "node:crypto";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

const TICKET_S = 90;
const MAX_TOLD = 1_000;

function setup(): { url: string; secret: string } | null {
  const url = process.env.LIVE_LINE_URL?.trim().replace(/\/+$/, "");
  const secret = process.env.LIVE_LINE_SECRET?.trim();
  return url && secret && /^https?:\/\//.test(url) ? { url, secret } : null;
}

export const hasLine = (): boolean => setup() !== null;

/** Un billet court, au nom du membre : le service ne connaît pas nos sessions. */
export function lineTicket(userId: string, now = Date.now()): { url: string; ticket: string } | null {
  const line = setup();
  if (!line) return null;
  const body = Buffer.from(JSON.stringify({ u: userId, x: Math.floor(now / 1000) + TICKET_S })).toString("base64url");
  const seal = createHmac("sha256", line.secret).update(`ticket.${body}`).digest("base64url");
  return { url: `${line.url.replace(/^http/, "ws")}/ligne`, ticket: `${body}.${seal}` };
}

interface Told { word: string; everyone: boolean; users: string[] }

/**
 * Prend les changements pas encore annoncés et prévient les membres concernés.
 *
 * À appeler après la réponse (`after`), jamais avant : l'écriture est déjà
 * faite, et une ligne en panne ne doit retarder personne. Chaque écriture
 * annonce tout ce qui attend, donc aussi ce qu'une autre route a changé.
 */
export async function tellLine(): Promise<void> {
  const line = setup();
  if (!line) return;
  try {
    const { rows } = await getPostgresPool().query<Told>(
      `with fresh as (
         update public.change_log set told = true
          where id in (select id from public.change_log where not told order by id limit 300 for update skip locked)
         returning tbl, scopes, at
       ), moved as (select distinct tbl, scopes from fresh where at > now() - interval '2 minutes'),
       aimed as (
         select 'message' as word, m.user_id from moved join public.conversation_members m on m.conversation_id = scopes[1] where tbl = 'direct_messages'
         union select 'message', u::uuid from moved, unnest(scopes) u where tbl = 'conversations'
         union select 'message', g.user_id from moved join public.group_members g on g.group_id::text = scopes[1] where tbl in ('group_messages', 'group_message_pins', 'group_threads', 'channels')
         union select 'fil', c.user_id from moved join public.community_members c on c.community_id::text = scopes[1]
                where tbl in ('community_members', 'community_pinned_posts') or (tbl = 'posts' and cardinality(scopes) > 0)
         union select 'projet', p.user_id from moved join public.project_members p on p.project_id::text = scopes[1] where tbl in ('project_sessions', 'git_files')
         union select 'cloche', scopes[1]::uuid from moved where tbl = 'notifications'
         union select 'appel', p.user_id from moved join public.call_participants p on p.call_id::text = scopes[1] where tbl in ('calls', 'call_participants')
         union select 'appel', scopes[1]::uuid from moved where tbl = 'call_signals'
       )
       select word, false as everyone, array_agg(user_id::text) as users from aimed group by word
       union all
       select 'fil', true, '{}' where exists (select 1 from moved where tbl = 'stories' or (tbl = 'posts' and cardinality(scopes) = 0))`,
    );
    const calls = rows.flatMap((row): ({ t: string; all: true } | { t: string; to: string[] })[] => row.everyone
      ? [{ t: row.word, all: true }]
      : Array.from({ length: Math.ceil(row.users.length / MAX_TOLD) }, (_, i) => ({ t: row.word, to: row.users.slice(i * MAX_TOLD, (i + 1) * MAX_TOLD) })));
    if (calls.length === 0) return;
    const body = JSON.stringify(calls);
    const stamp = String(Math.floor(Date.now() / 1000));
    const response = await fetch(`${line.url}/pousse`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-devnet-timestamp": stamp,
        "x-devnet-signature": createHmac("sha256", line.secret).update(`${stamp}.${body}`).digest("hex"),
      },
      body,
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) console.warn("[ligne] annonce refusée", response.status);
  } catch (error) {
    // L'appel espacé prend le relais : une annonce perdue coûte une minute.
    console.warn("[ligne] annonce impossible", error instanceof Error ? error.message : String(error));
  }
}
