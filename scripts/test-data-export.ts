/**
 * L'export d'un membre : complet, sans les données des autres, sans secret.
 *
 * Base locale requise. Le dernier contrôle est un garde-fou : une table qui
 * désigne un membre doit être exportée, ou figurer ici avec sa raison.
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { EXPORT_SECTIONS, exportChunks } from "../lib/data-export";
import { closePostgresPool } from "../platform/infrastructure/postgres/pool";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}

/** Hors du fichier, et pourquoi. */
const LEFT_OUT: Record<string, string> = {
  // Secrets et clés : la rubrique « compte » dit seulement qu'ils existent.
  auth_challenges: "secret", user_credentials: "secret", user_second_factor: "secret", user_recovery_codes: "secret", api_tokens: "secret", push_subscriptions: "secret",
  // Résumées dans la rubrique « compte ».
  user_birth: "compte", user_passkeys: "compte", user_identities: "compte", sessions: "compte",
  // Traces techniques et de passage, sans contenu écrit par le membre.
  telemetry_events: "trace", security_events: "trace", event_outbox: "trace", calls: "trace", call_participants: "trace", call_signals: "trace", live_signals: "trace",
  live_viewers: "trace", live_guests: "trace", live_mutes: "trace", live_reactions: "trace", live_question_votes: "trace", channel_pace: "trace", story_views: "trace", project_sessions: "trace", bot_runs: "trace",
  shift180_accounts: "trace", shift180_chapters: "trace", enflesh_links: "trace",
  // Rattachées à un salon, une communauté, un projet ou une autre personne.
  channels: "commun", channel_members: "commun", communities: "commun", community_pinned_posts: "commun", community_bans: "commun", community_log: "commun", community_pages: "commun", group_bans: "commun", group_invites: "commun", group_log: "commun",
  group_message_pins: "commun", message_pins: "commun", project_forks: "commun", project_links: "commun", code_mentions: "commun", story_stickers: "commun",
  // Travail de l'équipe de modération et d'administration.
  admin_audit_log: "équipe", moderation_blocked_domains: "équipe", moderation_blocked_media: "équipe", moderation_case_events: "équipe", moderation_cases: "équipe", moderation_flags: "équipe",
  moderation_policy_versions: "équipe", moderation_roles: "équipe", moderation_terms: "équipe", platform_announcements: "équipe", platform_incidents: "équipe", review_corrections: "équipe",
};

let passed = 0;
const failures: string[] = [];
const check = (name: string, ok: boolean, seen?: unknown) => {
  if (ok) passed += 1;
  else failures.push(`${name}${seen === undefined ? "" : ` → ${JSON.stringify(seen)}`}`);
};

const db = new Client({ connectionString: url });
const made: string[] = [];
async function member(prenom: string): Promise<string> {
  const id = randomUUID();
  made.push(id);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  await db.query("insert into public.users (id, prenom, pseudo, email) values ($1, $2, $3, $4) on conflict (id) do update set prenom = excluded.prenom, pseudo = excluded.pseudo", [id, prenom, `x${id.slice(0, 8)}`, `${id}@essai.test`]);
  return id;
}

async function main() {
  await db.connect();
  const [ana, bob] = [await member("Ana"), await member("Bob")];
  for (const [who, word] of [[ana, "mot-d-ana"], [bob, "mot-de-bob"]] as const) {
    await db.query("insert into public.posts (author_id, text, visibility) select $1, $2 || n, 'prive' from generate_series(1, 401) n", [who, word]);
    await db.query("insert into public.post_drafts (author_id, payload) values ($1, jsonb_build_object('text', $2::text))", [who, word]);
  }
  await db.query("insert into public.follows (follower_id, followee_id) values ($1, $2)", [bob, ana]);
  // Un salon quitté : ses messages y restent, et restent à elle.
  const group = (await db.query("insert into public.groups (name, created_by, visibility) values ('Salon', $1, 'secret') returning id", [bob])).rows[0].id;
  const canal = (await db.query("insert into public.channels (group_id, slug, name, topic) values ($1, 'general', 'général', '') returning id", [group])).rows[0].id;
  await db.query("insert into public.group_messages (group_id, channel_id, author_id, author_name, author_color, text) values ($1, $4, $2, 'Ana', '', 'mot-d-ana au salon'), ($1, $4, $3, 'Bob', '', 'mot-de-bob au salon')", [group, ana, bob, canal]);

  let text = "";
  for await (const chunk of exportChunks(ana, { email: "ana" })) text += chunk;
  const out = JSON.parse(text) as Record<string, Record<string, unknown>[]>;
  check("toutes les pages d'une table longue", out.publications?.length === 401, out.publications?.length);
  check("aucune publication en double", new Set(out.publications?.map((row) => row.id)).size === 401);
  check("les brouillons y sont", out.brouillons?.length === 1);
  check("les messages d'un salon quitté y sont", out.messages_de_salon?.length === 1);
  check("les abonnés y sont", out.abonnements_et_abonnes?.length === 1);
  check("rien de ce que Bob a écrit", !text.includes("mot-de-bob"));
  check("l'email de Bob n'y est pas", !text.includes(`${bob}@essai.test`));
  check("chaque section est là", EXPORT_SECTIONS.every((section) => Array.isArray(out[section.key])), EXPORT_SECTIONS.filter((section) => !Array.isArray(out[section.key])).map((section) => section.key));
  check("deux sections n'ont pas le même nom", new Set(EXPORT_SECTIONS.map((section) => section.key)).size === EXPORT_SECTIONS.length);
  check("aucun champ secret", !/"(token_hash|token_ref|secret_enc|code_hash|password_hash|p256dh|bytes)"/.test(text));

  const { rows } = await db.query<{ name: string }>(
    `select distinct c.relname as name from pg_constraint k join pg_class c on c.oid = k.conrelid
      where k.contype = 'f' and k.confrelid = 'public.users'::regclass and c.relnamespace = 'public'::regnamespace`,
  );
  const known = new Set(EXPORT_SECTIONS.map((section) => section.table));
  const forgotten = rows.map((row) => row.name).filter((name) => !known.has(name) && !LEFT_OUT[name]);
  check("aucune table de membre oubliée", forgotten.length === 0, forgotten);
}

main()
  .catch((error) => failures.push(`arrêt : ${error instanceof Error ? error.message : String(error)}`))
  .finally(async () => {
    await db.query("delete from public.groups where created_by = any($1)", [made]).catch(() => undefined);
    await db.query("delete from auth.users where id = any($1)", [made]).catch(() => undefined);
    await db.end().catch(() => undefined);
    await closePostgresPool().catch(() => undefined);
    if (failures.length > 0) {
      console.error(failures.map((f) => `  - ${f}`).join("\n"));
      process.exit(1);
    }
    console.log(`data-export : ${passed} vérifications passent.`);
  });
