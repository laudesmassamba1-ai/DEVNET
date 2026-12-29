/**
 * Rôles d'un salon et mode lent, sur une base locale migrée.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:group-roles
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { RIGHTS, rightsOf, slowLeft, waitText } from "../lib/groups/roles";
import { closePostgresPool } from "../platform/infrastructure/postgres/pool";
import { withUser } from "../platform/infrastructure/postgres/with-user";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}
let passed = 0;
const failures: string[] = [];
function check(name: string, got: unknown, wanted: unknown = true): void {
  if (JSON.stringify(got) === JSON.stringify(wanted)) passed += 1;
  else failures.push(`${name} → ${JSON.stringify(got)}, attendu ${JSON.stringify(wanted)}`);
}
const db = new Client({ connectionString: url });
const made: string[] = [];
async function member(prenom: string): Promise<string> {
  const id = randomUUID();
  made.push(id);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  await db.query("update public.users set prenom = $2, pseudo = $3 where id = $1", [id, prenom, `x${id.slice(0, 8)}`]);
  return id;
}
/** Nombre de lignes touchées sous l'identité de quelqu'un, ou le refus de la base. */
async function as(who: string, sql: string, values: unknown[] = []): Promise<number | string> {
  try {
    return (await withUser(who, (query) => query(sql, values))).length;
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : (error as Error);
    return /mode lent/.test(cause.message) ? "lent" : /dix rôles/.test(cause.message) ? "dix" : "refus";
  }
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  await db.connect();
  const [chef, modo, helper, simple, other] = [await member("Chef"), await member("Modo"), await member("Aide"), await member("Simple"), await member("Autre")];
  const [group, elsewhere] = [randomUUID(), randomUUID()];
  for (const one of [group, elsewhere]) await db.query("insert into public.groups (id, name, created_by, visibility) values ($1, 'Salon', $2, 'public')", [one, one === group ? chef : other]);
  await db.query("insert into public.group_members (group_id, user_id, role) values ($1,$2,'owner'),($1,$3,'moderator'),($1,$4,'member'),($1,$5,'member'),($6,$7,'owner') on conflict do nothing", [group, chef, modo, helper, simple, elsewhere, other]);
  const channel = (await db.query("insert into public.channels (group_id, slug, name, created_by) values ($1, 'general', 'général', $2) returning id", [group, chef])).rows[0].id as string;
  const abroad = (await db.query("insert into public.channels (group_id, slug, name, created_by) values ($1, 'general', 'général', $2) returning id", [elsewhere, other])).rows[0].id as string;
  const write = "insert into public.group_messages (group_id, channel_id, author_id, author_name, text) values ($1, $2, $3, 'x', 'mot') returning id";

  // ── Rôles : qui les crée ──
  const make = "insert into public.group_roles (group_id, name, rights) values ($1, $2, $3) returning id";
  check("le créateur crée un rôle", await as(chef, make, [group, "Accueil", ["inviter", "epingler", "regles"]]), 1);
  check("un modérateur n'en crée pas", await as(modo, make, [group, "Pirate", ["exclure"]]), "refus");
  check("un membre n'en crée pas", await as(simple, make, [group, "Pirate", ["exclure"]]), "refus");
  check("un droit inconnu est refusé", await as(chef, make, [group, "Bizarre", ["tout"]]), "refus");
  check("deux rôles du même nom", await as(chef, make, [group, "accueil", []]), "refus");
  const role = (await db.query("select id from public.group_roles where group_id = $1", [group])).rows[0].id as string;
  const foreign = (await db.query("insert into public.group_roles (group_id, name, rights) values ($1, 'Ailleurs', '{exclure}') returning id", [elsewhere])).rows[0].id as string;

  // ── Rôles : qui les donne ──
  const give = "update public.group_members set role_id = $3 where group_id = $1 and user_id = $2 returning user_id";
  check("un membre ne se donne pas un rôle", await as(helper, give, [group, helper, role]), 0);
  check("un modérateur non plus", await as(modo, give, [group, modo, role]), 0);
  check("le rôle d'un autre salon est refusé", await as(chef, give, [group, helper, foreign]), "refus");
  check("le créateur le donne", await as(chef, give, [group, helper, role]), 1);
  const setRules = "select public.set_group_rules($1, $2)";
  check("un membre sans droit ne modifie pas les règles", await as(simple, setRules, [group, "Règle pirate"]), "refus");
  check("un modérateur sans délégation ne modifie pas les règles", await as(modo, setRules, [group, "Règle pirate"]), "refus");
  await as(chef, give, [group, modo, role]);
  check("un modérateur explicitement désigné peut modifier les règles", await as(modo, setRules, [group, "Règles confiées au modérateur"]), 1);
  await as(chef, give, [group, modo, null]);
  check("le rôle règles ne change pas le nom du salon", await as(helper, "update public.groups set name = 'Nom volé' where id = $1 returning id", [group]), 0);
  check("le rôle règles ne change pas la visibilité", await as(helper, "update public.groups set visibility = 'secret' where id = $1 returning id", [group]), 0);
  check("le rôle choisi par le créateur modifie les règles", await as(helper, setRules, [group, "Respecter les autres"]), 1);
  check("la règle déléguée est enregistrée", (await db.query("select rules from public.groups where id = $1", [group])).rows[0]?.rules, "Respecter les autres");
  check("le créateur garde le droit de modifier les règles", await as(chef, setRules, [group, "Respecter les autres et rester prudent"]), 1);
  check("un membre lit la liste avec les rôles", await as(simple, "select group_id, user_id, role, role_id, joined_at from public.group_members where group_id = $1", [group]), 4);
  check("la sourdine des autres reste fermée", await as(simple, "select muted_until from public.group_members where group_id = $1", [group]), "refus");
  check("le journal trace le rôle du membre désigné", (await db.query("select detail from public.group_log where group_id = $1 and action = 'role' and target_id = $2", [group, helper])).rows, [{ detail: "Accueil" }]);
  check("entrer ne donne pas de rôle", await as(other, "insert into public.group_members (group_id, user_id, role, role_id) values ($1, $2, 'member', $3) returning user_id", [group, other, role]), "refus");
  check("entrer sans rôle marche", await as(other, "insert into public.group_members (group_id, user_id, role) values ($1, $2, 'member') returning user_id", [group, other]), 1);

  // ── Ce que le rôle ouvre, et rien de plus ──
  await as(simple, write, [group, channel, simple]);
  const message = (await db.query("select id from public.group_messages where author_id = $1", [simple])).rows[0].id as string;
  const pin = "insert into public.group_message_pins (group_id, channel_id, message_id, pinned_by) values ($1, $2, $3, $4) returning message_id";
  check("sans le droit, pas d'épingle", await as(simple, pin, [group, channel, message, simple]), "refus");
  check("avec le droit, l'épingle passe", await as(helper, pin, [group, channel, message, helper]), 1);
  check("inviter passe", await as(helper, "insert into public.group_invites (group_id, created_by) values ($1, $2) returning id", [group, helper]), 1);
  check("un membre simple n'invite pas", await as(simple, "insert into public.group_invites (group_id, created_by) values ($1, $2) returning id", [group, simple]), "refus");
  check("effacer reste fermé", await as(helper, "delete from public.group_messages where id = $1 returning id", [message]), 0);
  check("exclure reste fermé", await as(helper, "select public.ban_group_member($1, $2, '')", [group, simple]), "refus");
  const rename = "update public.channels set name = 'pris' where id = $1 returning id";
  check("un membre ne renomme plus un canal", await as(simple, rename, [channel]), 0);
  check("un rôle sans ce droit non plus", await as(helper, rename, [channel]), 0);

  await as(chef, "update public.group_roles set rights = '{exclure,effacer,canaux}' where id = $1", [role]);
  check("retirer le droit ferme aussi l'édition des règles", await as(helper, setRules, [group, "Modification interdite"]), "refus");
  check("un droit retiré ne marche plus", await as(helper, "insert into public.group_invites (group_id, created_by) values ($1, $2) returning id", [group, helper]), "refus");
  check("régler un canal passe", await as(helper, "update public.channels set topic = 'sujet' where id = $1 returning id", [channel]), 1);
  check("mais pas l'emmener ailleurs", await as(helper, "update public.channels set group_id = $2 where id = $1 returning id", [channel, elsewhere]), "refus");
  check("un rôle n'exclut pas un modérateur", await as(helper, "select public.ban_group_member($1, $2, '')", [group, modo]), "refus");
  check("ni le créateur", await as(helper, "select public.ban_group_member($1, $2, '')", [group, chef]), "refus");
  await as(chef, give, [group, simple, role]);
  check("ni quelqu'un qui porte un rôle", await as(helper, "select public.ban_group_member($1, $2, '')", [group, simple]), "refus");
  check("ni en le retirant à la main", await as(helper, "delete from public.group_members where group_id = $1 and user_id = $2 returning user_id", [group, simple]), 0);
  await as(chef, give, [group, simple, null]);
  check("il exclut un simple membre", await as(helper, "select public.ban_group_member($1, $2, '')", [group, other]), 1);
  check("ses droits s'arrêtent à ce salon", await as(helper, "update public.channels set name = 'pris' where id = $1 returning id", [abroad]), 0);

  // ── Mode lent ──
  check("une attente non prévue est refusée", await as(chef, "update public.channels set slow_s = 7 where id = $1 returning id", [channel]), "refus");
  await db.query("update public.channels set slow_s = 5 where id = $1", [channel]);
  check("premier message", await as(simple, write, [group, channel, simple]), 1);
  check("le deuxième attend", await as(simple, write, [group, channel, simple]), "lent");
  await db.query("delete from public.group_messages where author_id = $1", [simple]);
  check("effacer son message ne raccourcit rien", await as(simple, write, [group, channel, simple]), "lent");
  check("antidater non plus", await as(simple, "insert into public.group_messages (group_id, channel_id, author_id, author_name, text, created_at) values ($1, $2, $3, 'x', 'mot', '2020-01-01') returning id", [group, channel, simple]), "refus");
  check("se dire d'un autre salon est refusé", await as(simple, write, [elsewhere, channel, simple]), "refus");
  check("l'équipe n'attend pas", [await as(modo, write, [group, channel, modo]), await as(modo, write, [group, channel, modo])], [1, 1]);
  check("un rôle qui efface non plus", [await as(helper, write, [group, channel, helper]), await as(helper, write, [group, channel, helper])], [1, 1]);
  check("la table des attentes est fermée", await as(simple, "select 1 from public.channel_pace"), "refus");
  await pause(5_100);
  const pair = await Promise.all([as(simple, write, [group, channel, simple]), as(simple, write, [group, channel, simple])]);
  check("deux envois au même instant : un seul passe", pair.map(String).sort(), ["1", "lent"]);

  // ── Supprimer un rôle, et la limite ──
  check("supprimer un rôle", await as(chef, "delete from public.group_roles where id = $1 returning id", [role]), 1);
  check("les membres restent, sans rôle", (await db.query("select role, role_id from public.group_members where group_id = $1 and user_id = $2", [group, helper])).rows, [{ role: "member", role_id: null }]);
  for (let i = 0; i < 10; i += 1) await as(chef, make, [group, `R${i}`, []]);
  check("dix rôles au plus", await as(chef, make, [group, "R10", []]), "dix");

  // ── Ce que l'écran en déduit ──
  check("l'équipe garde ses droits de modération sans délégation des règles", rightsOf(true, null, []).size, RIGHTS.length - 1);
  check("un modérateur ne reçoit le droit règles qu'avec délégation", rightsOf(true, "a", [{ id: "a", name: "A", rights: ["regles"] }]).has("regles"), true);
  check("un rôle donne ses droits", [...rightsOf(false, "a", [{ id: "a", name: "A", rights: ["inviter"] }])], ["inviter"]);
  check("sans rôle, rien", rightsOf(false, null, []).size, 0);
  check("le refus se relit", [slowLeft("mode lent : encore 12 s"), slowLeft("autre"), slowLeft(undefined)], [12, null, null]);
  check("les durées se lisent", [waitText(5), waitText(60), waitText(90), waitText(3600)], ["5 s", "1 min", "1 min 30 s", "1 h"]);
}

main()
  .catch((error) => failures.push(error instanceof Error ? (error.stack ?? error.message) : String(error)))
  .finally(async () => {
    await db.query("delete from public.groups where created_by = any($1)", [made]).catch(() => undefined);
    await db.query("delete from auth.users where id = any($1)", [made]).catch(() => undefined);
    await db.end();
    await closePostgresPool();
    for (const line of failures) console.error(`✗ ${line}`);
    console.log(`${passed} réussis, ${failures.length} en échec`);
    process.exit(failures.length ? 1 : 0);
  });
