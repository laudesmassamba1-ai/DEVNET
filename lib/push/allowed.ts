/**
 * Qui accepte une bannière, là, maintenant.
 *
 * La notification reste dans l'application ; seule la bannière se tait : genre
 * mis en silence, heures calmes, conversation ou groupe en sourdine.
 */
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export type PushTopic = {
  kind: "like" | "follow" | "mention" | "comment" | "message" | "live" | "demande" | "reponse" | "groupe";
  conversationId?: string;
  groupId?: string;
  /** Personnes citées ou à qui l'on répond : le réglage « mentions » les laisse passer. */
  named?: string[];
};

/** L'heure qu'il est chez ce membre. Un fuseau inconnu vaut celui de Paris. */
export function localHour(timezone: string, now = new Date()): number {
  const read = (zone: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: zone }).format(now));
  try {
    return read(timezone);
  } catch {
    return read("Europe/Paris");
  }
}

/** Les heures calmes peuvent passer minuit : 22 h → 7 h. */
export function isQuiet(from: number | null, to: number | null, hour: number): boolean {
  if (from === null || to === null || from === to) return false;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

type Row = { id: string; quiet_kinds: string[] | null; muted_kinds: string[] | null; quiet_from: number | null; quiet_to: number | null; timezone: string | null; muted: boolean };

export async function acceptPush(userIds: string[], topic: PushTopic): Promise<string[]> {
  try {
    const { rows } = await getPostgresPool().query<Row>(
      `select u.id::text as id, p.quiet_kinds, p.muted_kinds, p.quiet_from, p.quiet_to, p.timezone,
              (exists (select 1 from public.conversation_members m where m.user_id = u.id and m.conversation_id = $2
                         and (m.muted_until > now() or m.notify_level = 'rien' or (m.notify_level = 'mentions' and not u.id = any ($4::uuid[]))))
               or exists (select 1 from public.group_members g where g.user_id = u.id and g.group_id::text = $3 and g.muted_until > now())) as muted
         from unnest($1::uuid[]) as u(id)
         left join public.notification_preferences p on p.user_id = u.id`,
      [userIds, topic.conversationId ?? "", topic.groupId ?? "", topic.named ?? []],
    );
    return rows
      .filter((one) => !one.muted
        && !one.quiet_kinds?.includes(topic.kind)
        && !one.muted_kinds?.includes(topic.kind)
        && !isQuiet(one.quiet_from, one.quiet_to, localHour(one.timezone ?? "Europe/Paris")))
      .map((one) => one.id);
  } catch (error) {
    // Un réglage illisible ne prive personne de ses messages.
    console.error("[push] préférences illisibles", error instanceof Error ? error.message : String(error));
    return userIds;
  }
}
