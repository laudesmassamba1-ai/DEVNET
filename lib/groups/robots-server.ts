/** Un robot de salon écrit par une adresse secrète (`create_channel_webhook`). */
import { createHash, timingSafeEqual } from "node:crypto";
import { pushGroupMessage } from "@/lib/push/notify-activity";
import { storeFlags } from "@/lib/rest/post-write";
import { moderateWrite, RestError } from "@/lib/rest/query";
import { sealProtectedValue } from "@/lib/security/fields";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export type RobotSaid = { ok: true; id: string; after: () => Promise<void> } | { ok: false; status: number; error: string };

/** Le texte d'un robot : `text` (Slack), `content` (Discord) ou `message`. */
export function robotText(body: Record<string, unknown> | null): string {
  const found = [body?.text, body?.content, body?.message].find((one): one is string => typeof one === "string" && one.trim() !== "");
  return found?.trim().slice(0, 4000) ?? "";
}

export async function robotSays(id: string, token: string, body: Record<string, unknown> | null): Promise<RobotSaid> {
  const pool = getPostgresPool();
  const { rows: [robot] } = await pool.query<{ group_id: string; channel_id: string; name: string; token_hash: string; created_by: string }>(
    `select w.group_id, w.channel_id, w.name, w.token_hash, w.created_by from public.group_webhooks w
      where w.id = $1 and public.member_can(w.created_by, w.group_id, 'canaux')`,
    [id],
  );
  const given = createHash("sha256").update(token).digest();
  // Une adresse inconnue et un jeton faux se répondent pareil.
  if (!robot || !timingSafeEqual(given, Buffer.from(robot.token_hash, "hex"))) return { ok: false, status: 404, error: "Ce robot n'existe pas ou plus." };
  const text = robotText(body);
  if (!text) return { ok: false, status: 400, error: "Envoie un JSON avec un champ « text »." };
  const row: Record<string, unknown> = { text };
  let flags;
  try {
    flags = await moderateWrite({ name: "group_messages" }, [row]);
  } catch (error) {
    if (error instanceof RestError) return { ok: false, status: 422, error: error.message };
    throw error;
  }
  const name = (typeof body?.username === "string" ? body.username.trim().slice(0, 32) : "") || robot.name;
  const { rows: [made] } = await pool.query<{ id: string }>(
    `insert into public.group_messages (group_id, channel_id, author_id, author_name, author_color, text, webhook_id)
     values ($1, $2, $3, $4, '', $5, $6) returning id::text as id`,
    [robot.group_id, robot.channel_id, robot.created_by, name, await sealProtectedValue(text), id],
  );
  await pool.query("update public.group_webhooks set last_used_at = now() where id = $1", [id]);
  return {
    ok: true, id: made.id,
    after: async () => {
      await storeFlags(flags, [{ id: made.id }]);
      await pushGroupMessage(robot.created_by, { id: made.id, text }).catch(() => undefined);
    },
  };
}
