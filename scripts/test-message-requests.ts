/**
 * Demandes de message, sur une base locale migrée.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:message-requests
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { REQUESTS_A_DAY, answerRequest, sendRequest, standingWith, waitingRequests } from "../lib/message-requests-server";
import { checkDirectMessage, mayWrite } from "../lib/trust-safety/incoming";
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
const status = async (work: Promise<{ status: number } | { conversation: string | null } | null>) => {
  const got = await work;
  return got && "status" in got ? got.status : 200;
};

async function main() {
  await db.connect();
  const [ana, bob, chloe, dan] = [await member("Ana"), await member("Bob"), await member("Chloé"), await member("Dan")];

  check("inconnus : rien d'ouvert", await standingWith(ana, bob), "aucune");
  check("inconnus : écrire directement est refusé", await mayWrite(ana, bob), false);
  check("une demande vide est refusée", await status(sendRequest(ana, bob, "   ")), 400);
  check("une demande trop longue est refusée", await status(sendRequest(ana, bob, "a".repeat(501))), 400);
  check("s'écrire à soi-même est refusé", await status(sendRequest(ana, ana, "moi")), 404);
  check("un compte qui n'existe pas", await status(sendRequest(ana, randomUUID(), "allô")), 404);
  check("la demande part", await status(sendRequest(ana, bob, "Bonjour, j'ai lu ton projet de compilateur.")), 200);
  check("une seule demande par personne", await status(sendRequest(ana, bob, "encore")), 409);
  check("l'expéditeur la voit partie", await standingWith(ana, bob), "envoyee");
  check("le destinataire la voit reçue", await standingWith(bob, ana), "recue");
  check("le destinataire ne peut pas en renvoyer une", await status(sendRequest(bob, ana, "salut")), 409);

  const waiting = await waitingRequests(bob);
  check("elle attend chez le destinataire", waiting.map((one) => [one.person.prenom, one.text]), [["Ana", "Bonjour, j'ai lu ton projet de compilateur."]]);
  check("elle n'attend chez personne d'autre", (await waitingRequests(chloe)).length, 0);
  check("la cloche du destinataire", (await db.query("select kind, link_path from public.notifications where recipient_id = $1", [bob])).rows, [{ kind: "demande", link_path: "/messages?demandes=1" }]);
  const direct = await withUser(ana, (query) => query("select 1 from public.message_requests")).then(() => "lue", () => "refusée");
  check("la table ne se lit pas depuis le navigateur", direct, "refusée");
  check("un autre ne répond pas à sa place", await status(answerRequest(chloe, waiting[0].id, true)), 404);

  const answer = await answerRequest(bob, waiting[0].id, true);
  const conversation = [ana, bob].sort().join("|");
  check("accepter ouvre la conversation", answer, { conversation });
  const messages = (await db.query("select author_id, text from public.direct_messages where conversation_id = $1", [conversation])).rows;
  check("le premier message y est", messages.length === 1 && messages[0].author_id === ana);
  check("les deux y sont membres", (await db.query("select count(*)::int as n from public.conversation_members where conversation_id = $1", [conversation])).rows[0].n, 2);
  check("chacun peut écrire", [await mayWrite(ana, bob), await mayWrite(bob, ana)], [true, true]);
  check("la passerelle laisse passer la suite", (await checkDirectMessage({ senderId: bob, conversationId: conversation, text: "Bonjour" })).allowed);
  check("l'expéditeur est prévenu", (await db.query("select count(*)::int as n from public.notifications where recipient_id = $1 and kind = 'reponse'", [ana])).rows[0].n, 1);
  check("la demande lue s'éteint dans la cloche", (await db.query("select count(*)::int as n from public.notifications where recipient_id = $1 and kind = 'demande' and read_at is null", [bob])).rows[0].n, 0);
  check("accepter deux fois ne fait rien", await status(answerRequest(bob, waiting[0].id, true)), 404);

  await sendRequest(chloe, bob, "Bonjour Bob");
  const [fromChloe] = await waitingRequests(bob);
  check("refuser répond sans conversation", await answerRequest(bob, fromChloe.id, false), { conversation: null });
  check("un refus ne se voit pas", await standingWith(chloe, bob), "envoyee");
  check("un refus ne prévient pas", (await db.query("select count(*)::int as n from public.notifications where recipient_id = $1", [chloe])).rows[0].n, 0);
  check("un refus ne se retente pas", await status(sendRequest(chloe, bob, "encore moi")), 409);
  check("un refus n'ouvre rien", await mayWrite(chloe, bob), false);

  await db.query("insert into public.user_safety_settings (user_id, who_can_message) values ($1, 'nobody') on conflict (user_id) do update set who_can_message = 'nobody'", [dan]);
  check("« personne » ferme aussi les demandes", await status(sendRequest(ana, dan, "Bonjour")), 403);
  await db.query("update public.user_safety_settings set who_can_message = 'everyone' where user_id = $1", [dan]);
  await db.query("insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)", [dan, ana]);
  check("une personne bloquée ne passe pas", await status(sendRequest(ana, dan, "Bonjour")), 403);

  const crowd = await Promise.all(Array.from({ length: REQUESTS_A_DAY }, (_, i) => member(`M${i}`)));
  for (const one of crowd.slice(0, REQUESTS_A_DAY - 1)) await sendRequest(ana, one, "Bonjour");
  check("pas de démarchage au-delà de la limite du jour", await status(sendRequest(ana, crowd[REQUESTS_A_DAY - 1], "Bonjour")), 429);

  const twice = await Promise.all([sendRequest(dan, chloe, "un"), sendRequest(dan, chloe, "deux")]);
  check("deux envois au même instant : un seul part", twice.filter((one) => one === null).length, 1);
}

main()
  .catch((error) => failures.push(error instanceof Error ? (error.stack ?? error.message) : String(error)))
  .finally(async () => {
    await db.query("delete from public.conversations where participants && $1::uuid[]", [made]).catch(() => undefined);
    await db.query("delete from auth.users where id = any($1)", [made]).catch(() => undefined);
    await db.end();
    await closePostgresPool();
    for (const line of failures) console.error(`✗ ${line}`);
    console.log(`${passed} réussis, ${failures.length} en échec`);
    process.exit(failures.length ? 1 : 0);
  });
