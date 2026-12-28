/**
 * Les annonces : ce que chacun voit, dans quel ordre, et leur place dans le fil.
 *
 * La lecture passe par la vraie requête, sous l'identité d'un membre, sur une
 * base locale. Les lignes créées sont retirées à la fin.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { alternate, daysTo, hrefOf, rank, weave, whenOf, type Annonce } from "../lib/annonces/model";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}

const now = new Date(2026, 11, 28, 12);
const later = (days: number, hour = 12) => new Date(2026, 11, 28 + days, hour).toISOString();
const base: Annonce = {
  id: "a", nature: "offre", kind: "stage", title: "Stage Rust", org: "Atelier", place: "", remote: "distance", stack: [], pay: "", about: "",
  starts_at: null, ends_at: later(30), created_at: later(-30), people: 0, mine: false, followed: false, author: null,
};
const one = (id: string, more: Partial<Annonce> = {}): Annonce => ({ ...base, id, ...more });
const ids = (list: Annonce[]) => list.map((entry) => entry.id).join(" ");

// L'ordre : ce qui me concerne d'abord, rien de ce que j'ai déjà fait.
const reader = { id: "moi", langages: ["Rust"], ville: "Brazzaville" };
assert.equal(ids(rank([one("loin"), one("rust", { stack: ["rust"] })], reader, now.getTime())), "rust loin");
assert.equal(ids(rank([one("loin"), one("ville", { place: "Brazzaville, Congo" })], reader, now.getTime())), "ville loin");
assert.equal(ids(rank([one("vu", { mine: true }), one("mien", { author: { id: "moi" } as Annonce["author"] }), one("reste")], reader, now.getTime())), "reste");
// Deux offres ne se suivent pas tant qu'un hackathon attend.
assert.equal(
  ids(rank([one("o1", { stack: ["Rust"] }), one("o2", { stack: ["Rust"] }), one("h", { nature: "hackathon", starts_at: later(40), ends_at: later(42) })], reader, now.getTime())),
  "o1 h o2",
);

const trio = [one("p1", { nature: "projet" }), one("p2", { nature: "projet" }), one("o")];
assert.equal(ids(alternate(trio)), "p1 o p2");
assert.equal(ids(trio), "p1 p2 o", "la liste reçue ne bouge pas");

// La place dans le fil.
const posts = (n: number) => Array.from({ length: n }, (_, i) => ({ created_at: later(0, 11 - i) }));
const spots = (lines: { annonce?: Annonce }[]) => lines.flatMap((line, i) => (line.annonce ? [i] : [])).join(" ");
assert.equal(spots(weave(posts(12), [one("1"), one("2"), one("3")], "regulier", true)), "3 10");
assert.equal(spots(weave(posts(2), [one("1"), one("2")], "regulier", false)), "2");
assert.equal(weave([], [one("1")], "regulier").length, 0);
// En ordre de date : jamais deux annonces collées tant que le fil continue.
const dated = weave(posts(8), [one("1", { created_at: later(1) }), one("2", { created_at: later(1) })], "date", true);
assert.equal(spots(dated), "0 4");

// Les dates, en une phrase.
assert.equal(whenOf(one("x", { ends_at: later(0, 23) }), now), "Dernier jour");
assert.equal(whenOf(one("x", { ends_at: later(1) }), now), "Ferme demain");
assert.equal(whenOf(one("x", { ends_at: later(5) }), now), "Ferme dans 5 jours");
assert.match(whenOf(one("x", { ends_at: later(30) }), now), /^Ouverte jusqu’au 27 janv/);
const event = (from: string, to: string) => one("e", { nature: "evenement", starts_at: from, ends_at: to });
assert.equal(whenOf(event(later(0, 18), later(0, 20)), now), "Aujourd’hui à 18:00");
assert.equal(whenOf(event(later(1, 18), later(1, 20)), now), "Demain à 18:00");
assert.equal(whenOf(event(later(0, 9), later(0, 20)), now), "En cours, jusqu’à 20:00");
assert.match(whenOf(event(later(3), later(6)), now), /31 déc.*jusqu’au 3 janv/);
assert.equal(daysTo(later(1, 0), new Date(2026, 11, 28, 23, 59)), 1);
assert.equal(hrefOf({ nature: "hackathon", id: "h" }), "/hackathons/h");
assert.equal(hrefOf({ nature: "evenement", id: "e" }), "/agenda?e=e");

async function main() {
  const { readTableau } = await import("../lib/annonces/server");
  const db = new Client({ connectionString: url });
  await db.connect();
  const people: string[] = [];
  const member = async (prenom: string) => {
    const id = randomUUID();
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
    await db.query(
      "insert into public.users (id, prenom, pseudo, email) values ($1, $2, $3, $4) on conflict (id) do update set prenom = excluded.prenom, pseudo = excluded.pseudo",
      [id, prenom, `${prenom.toLowerCase()}${id.slice(0, 5)}`, `${id}@essai.test`],
    );
    people.push(id);
    return id;
  };
  const offer = async (author: string, title: string, extra = "") => {
    const { rows } = await db.query("insert into public.job_offers (author_id, kind, title, company, remote, description) values ($1, 'stage', $2, 'Atelier', 'distance', 'Une offre pour vérifier la lecture des annonces.') returning id", [author, title]);
    if (extra) await db.query(`update public.job_offers set ${extra} where id = $1`, [rows[0].id]);
    return rows[0].id as string;
  };
  const meet = async (host: string, title: string, kind: string, visibility = "public", from = "1 day", to = "2 days") => {
    const { rows } = await db.query(
      `insert into public.events (host_id, title, kind, starts_at, ends_at, place, visibility) values ($1, $2, $3, now() + interval '${from}', now() + interval '${to}', 'En ligne', $4) returning id`,
      [host, title, kind, visibility],
    );
    return rows[0].id as string;
  };

  try {
    const [lea, max, nia] = [await member("Lea"), await member("Max"), await member("Nia")];
    const open = await offer(max, "Offre ouverte");
    const closed = await offer(max, "Offre close", "closed_at = now()");
    const hack = await meet(max, "Hackathon public", "hackathon");
    const secret = await meet(max, "Atelier privé", "atelier", "prive");
    const past = await meet(max, "Atelier passé", "atelier", "public", "-3 days", "-2 days");
    const other = await offer(nia, "Offre de Nia");

    const seen = async (id: string) => new Map((await readTableau(id)).annonces.map((entry) => [entry.id, entry]));
    let list = await seen(lea);
    assert.ok(list.has(open) && list.has(hack) && list.has(other), "les annonces ouvertes se voient");
    assert.ok(!list.has(closed), "une offre fermée ne se voit plus");
    assert.ok(!list.has(secret), "un rendez-vous privé reste privé");
    assert.ok(!list.has(past), "un rendez-vous passé disparaît");
    assert.equal(list.get(hack)!.nature, "hackathon");
    assert.equal(list.get(open)!.author?.id, max);
    assert.equal(list.get(open)!.followed, false);

    await db.query("insert into public.follows (follower_id, followee_id) values ($1, $2)", [lea, max]);
    await db.query("insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)", [lea, nia]);
    list = await seen(lea);
    assert.equal(list.get(open)!.followed, true, "je suis son auteur");
    assert.ok(!list.has(other), "une personne bloquée ne publie rien chez moi");
    assert.ok((await seen(max)).has(other), "les autres la voient toujours");
    console.log("✓ annonces : ordre, place dans le fil, dates, droits de lecture");
  } finally {
    await db.query("delete from public.events where host_id = any($1)", [people]);
    await db.query("delete from public.job_offers where author_id = any($1)", [people]);
    await db.query("delete from auth.users where id = any($1)", [people]);
    await db.query("delete from public.users where id = any($1)", [people]);
    await db.end();
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
