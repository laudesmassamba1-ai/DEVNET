/**
 * Publier les brouillons dont l'heure est venue.
 *
 * Aucun planificateur à la minute : la lecture du fil déclenche l'envoi, avant
 * de répondre. Une publication programmée apparaît donc à la première personne
 * qui ouvre le fil après l'heure dite, et le passage quotidien ramasse le reste.
 * L'écriture se fait sous l'identité de l'auteur : ses droits, une sanction en
 * cours ou un média retiré s'appliquent comme s'il publiait lui-même.
 */
import { getPostgresPool, hasDatabaseUrl } from "@/platform/infrastructure/postgres/pool";
import { withUser } from "@/platform/infrastructure/postgres/with-user";
import { checkMentions } from "@/lib/trust-safety/incoming";
import { postColumns, type DraftPayload } from "@/lib/post-drafts";

const EVERY_MS = 20_000;
const state = { checkedAt: 0 };

type Due = { id: string; author_id: string; payload: DraftPayload };

async function publishOne(draft: Due): Promise<void> {
  const post = postColumns(draft.payload.post ?? {});
  const mentions = await checkMentions({ senderId: draft.author_id, text: String(post.text ?? "") });
  if (!mentions.allowed) throw new Error(mentions.reason);
  const columns = Object.keys(post);
  await withUser(draft.author_id, async (query) => {
    const [created] = await query<{ id: string }>(
      `insert into public.posts (author_id, ${columns.join(", ")}) values ($1, ${columns.map((_, i) => `$${i + 2}`).join(", ")}) returning id`,
      [draft.author_id, ...Object.values(post)],
    );
    const poll = draft.payload.poll;
    if (poll && poll.options.length >= 2) {
      const [made] = await query<{ id: string }>(
        `insert into public.polls (post_id, author_id, question, multiple_choice, closes_at)
         values ($1, $2, $3, $4, now() + make_interval(days => $5)) returning id`,
        [created.id, draft.author_id, poll.question.slice(0, 300), poll.multiple === true, Math.min(Math.max(Math.trunc(poll.days) || 3, 1), 30)],
      );
      for (const [index, label] of poll.options.slice(0, 10).entries()) {
        await query("insert into public.poll_options (poll_id, label, position) values ($1, $2, $3)", [made.id, String(label).slice(0, 120), index]);
      }
    }
    if (draft.payload.projectId) {
      await query("insert into public.post_projects (post_id, project_id) values ($1, $2)", [created.id, draft.payload.projectId]);
    }
    await query("delete from public.post_drafts where id = $1", [draft.id]);
  });
}

/** Publie ce qui est dû. Rend le nombre de publications parties. */
export async function publishDueDrafts(force = false): Promise<number> {
  if (!hasDatabaseUrl() || (!force && Date.now() - state.checkedAt < EVERY_MS)) return 0;
  state.checkedAt = Date.now();
  const pool = getPostgresPool();
  // La réservation est atomique : deux lectures simultanées n'envoient pas deux
  // fois. Un envoi interrompu depuis dix minutes repart.
  const { rows } = await pool.query<Due>(
    `update public.post_drafts d set state = 'envoi', updated_at = now()
      where d.id in (select id from public.post_drafts
                      where (state = 'programme' and publish_at <= now())
                         or (state = 'envoi' and updated_at < now() - interval '10 minutes')
                      order by publish_at limit 10 for update skip locked)
      returning d.id, d.author_id, d.payload`,
  );
  let sent = 0;
  for (const draft of rows) {
    try {
      await publishOne(draft);
      sent += 1;
    } catch (error) {
      const said = error instanceof Error ? error.message : "";
      console.error("[brouillons] publication impossible", said);
      await pool
        .query("update public.post_drafts set state = 'refuse', problem = $2, updated_at = now() where id = $1", [
          draft.id,
          /sanction|suspend/i.test(said) ? "Ton compte ne peut pas publier pour le moment." : "La publication programmée n'est pas partie. Ouvre-la pour la publier toi-même.",
        ])
        .catch(() => undefined);
    }
  }
  return sent;
}
