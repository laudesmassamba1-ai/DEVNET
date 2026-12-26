/**
 * Stories PostgreSQL — test d'intégration sur la base **locale**.
 *
 * Exécuter avec : `npm run test:stories-postgres` (base locale migrée).
 *
 * Ce que ce test prouve, et qu'un test de validation ne peut pas prouver :
 * une story expirée disparaît, un like se bascule et son compteur ne remonte
 * qu'à l'auteur, une vue se marque sans doublon et reste illisible par les
 * autres, une réponse ne peut pas viser sa propre story, un sticker hors
 * bornes est refusé par la base, et la RLS cache les vues des autres.
 *
 * Il **écrit** : il refuse toute cible distante et nettoie dans `finally`.
 */
import { createHash, randomUUID } from "node:crypto";
import { Client } from "pg";
import { PostgresStoriesRepository } from "../modules/stories/infrastructure/postgres/postgres-stories-repository";
import { closePostgresPool, getPostgresPool } from "../platform/infrastructure/postgres/pool";
import { withUser } from "../platform/infrastructure/postgres/with-user";
import { parseEndpoint } from "./db/guard";
import { isLocalHost, loadEnvFiles, resolveDatabaseUrl } from "./db/lib";
import { HOUSE_STICKERS } from "../lib/sticker-catalog";

const users = { author: randomUUID(), reader: randomUUID(), solo: randomUUID() };
const story = { live: randomUUID(), expired: randomUUID() };
const HOUSE_STICKER = HOUSE_STICKERS[0];
const imageSticker = `probe-${randomUUID()}`;

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

async function seed(client: Client): Promise<void> {
  for (const [id, label] of [
    [users.author, "auteur"],
    [users.reader, "lecteur"],
    [users.solo, "tiers"],
  ] as const) {
    await client.query("insert into auth.users (id, email) values ($1, $2)", [
      id,
      `${label}-${id.slice(0, 8)}@probe.local`,
    ]);
    await client.query(
      "update public.users set pseudo = $2, prenom = $2, is_admin = false where id = $1",
      [id, `probe-${label}-${id.slice(0, 8)}`],
    );
  }

  const stickerBytes = Buffer.from("probe-image", "utf8");
  await client.query(
    `insert into public.stickers
       (id, pack, kind, glyph, name, owner_id, visibility, status, bytes, mime, sha256)
     values ($1, 'probe', 'image', '', 'Probe image', $2, 'public', 'actif', $3, 'image/png', $4)`,
    [
      imageSticker,
      users.author,
      stickerBytes,
      createHash("sha256").update(stickerBytes).digest("hex"),
    ],
  );

  await client.query(
    `insert into public.stories (id, author_id, caption, created_at)
     values ($1, $2, $3, now() - interval '1 minute')`,
    [story.live, users.author, `probe-story-vivante-${story.live.slice(0, 8)}`],
  );

  // Story expirée posée directement : la contrainte est l'horloge, pas l'écran.
  await client.query(
    `insert into public.stories (id, author_id, caption, created_at, expires_at)
     values ($1, $2, $3, now() - interval '2 days', now() - interval '1 day')`,
    [story.expired, users.author, `probe-story-perimee-${story.expired.slice(0, 8)}`],
  );
}

async function cleanup(client: Client): Promise<void> {
  const ids = [users.author, users.reader, users.solo];
  // Les réponses de story créent une conversation : elle doit partir avant
  // les comptes, sinon la clé étrangère des messages bloque la suppression.
  await client.query("delete from public.direct_messages where author_id = any($1::uuid[])", [ids]);
  await client.query("delete from public.conversations where participants && $1::uuid[]", [ids]);
  await client.query("delete from auth.users where id = any($1::uuid[])", [ids]);
}

async function main(): Promise<void> {
  loadEnvFiles();
  const databaseUrl = resolveDatabaseUrl();
  const { host } = parseEndpoint(databaseUrl);
  if (!isLocalHost(host)) {
    console.error("Refus : ce test écrit des lignes, il n'est autorisé que sur une base locale.");
    process.exitCode = 2;
    return;
  }

  const client = new Client({ connectionString: databaseUrl, application_name: "devnet-test-stories" });
  await client.connect();

  const repository = new PostgresStoriesRepository({
    asUser: (userId, run) => withUser(userId, run, getPostgresPool()),
  });

  try {
    await seed(client);

    // 1. Catalogue de base : public, stable.
    const anonymous = await repository.fetchFeed(null);
    check(
      "catalogue : sticker d'image public présent",
      anonymous.catalog.some((s) => s.id === imageSticker),
      anonymous.catalog.map((s) => s.id),
    );
    check(
      "catalogue : glyphes de base absents de la pellicule",
      anonymous.catalog.every((s) => s.kind === "image"),
      anonymous.catalog.map((s) => s.kind),
    );
    check("sans identité : aucune story", anonymous.stories.length === 0);

    // 2. Fil : les vivantes seulement, état du lecteur inclus.
    const readerFeed = await repository.fetchFeed(users.reader);
    const live = readerFeed.stories.find((s) => s.id === story.live);
    check("fil : story vivante présente", live !== undefined);
    check("fil : story expirée absente", !readerFeed.stories.some((s) => s.id === story.expired));
    check("fil : auteur joint", live?.author?.id === users.author, live?.author);
    check("fil : pas encore aimée", live?.liked === false);
    check("fil : compteur caché au lecteur", live?.likes === 0, live?.likes);

    // 3. Like : bascule, compteur réservé à l'auteur.
    const like = await repository.toggleLike(users.reader, story.live);
    check("like : posé", like.liked === true);
    check("like : compteur à un", like.likes === 1, like.likes);

    const authorFeed = await repository.fetchFeed(users.author);
    check(
      "like : compteur visible par l'auteur",
      authorFeed.stories.find((s) => s.id === story.live)?.likes === 1,
    );
    const readerFeed2 = await repository.fetchFeed(users.reader);
    check(
      "like : compteur toujours caché au lecteur",
      readerFeed2.stories.find((s) => s.id === story.live)?.likes === 0,
    );

    const unlike = await repository.toggleLike(users.reader, story.live);
    check("like : retiré", unlike.liked === false, unlike.liked);
    check("like : compteur à zéro", unlike.likes === 0, unlike.likes);

    // 4. Vue : une seule ligne, lisible par l'auteur seulement.
    await repository.markSeen(users.reader, story.live);
    await repository.markSeen(users.reader, story.live);
    const views = await client.query<{ n: string }>(
      "select count(*)::text as n from public.story_views where story_id = $1 and viewer_id = $2",
      [story.live, users.reader],
    );
    check("vue : pas de doublon", views.rows[0]?.n === "1", views.rows[0]?.n);

    const authorViews = await repository.fetchFeed(users.author);
    check(
      "vue : compteur visible par l'auteur",
      authorViews.stories.find((s) => s.id === story.live)?.views === 1,
    );
    const readerViews = await repository.fetchFeed(users.reader);
    check(
      "vue : compteur caché au lecteur",
      readerViews.stories.find((s) => s.id === story.live)?.views === 0,
    );

    // 4 bis. Liste des vues : nominative pour l'auteur, vide pour les autres.
    const authorViewers = await repository.listViewers(users.author, story.live);
    check("vues : une personne listée", authorViewers.length === 1, authorViewers.length);
    check("vues : bonne personne", authorViewers[0]?.id === users.reader, authorViewers[0]?.id);
    check(
      "vues : nom et pseudo résolus",
      Boolean(authorViewers[0]?.pseudo) && Boolean(authorViewers[0]?.prenom),
      authorViewers[0],
    );
    check(
      "vues : horodatage lisible",
      Number.isFinite(Date.parse(authorViewers[0]?.seenAt ?? "")),
      authorViewers[0]?.seenAt,
    );

    const readerViewers = await repository.listViewers(users.reader, story.live);
    check("vues : invisibles au lecteur lui-même", readerViewers.length === 0, readerViewers.length);
    const soloViewers = await repository.listViewers(users.solo, story.live);
    check("vues : invisibles au tiers", soloViewers.length === 0, soloViewers.length);

    // 5. Réponse privée : écrite, lisible, et jamais sur sa propre story.
    const reply = await repository.reply(users.reader, story.live, "Bravo pour cette story");
    check("réponse : enregistrée", typeof reply.id === "string" && reply.id.length > 0);
    const stored = await client.query<{ n: string; to_id: string }>(
      `select count(*)::text as n,
              (select to_id::text from public.story_replies
                where story_id = $1 and from_id = $2 limit 1) as to_id
         from public.story_replies
        where story_id = $1 and from_id = $2`,
      [story.live, users.reader],
    );
    check("réponse : destinataire = auteur", stored.rows[0]?.to_id === users.author);

    // La réponse doit arriver dans le fil privé, pas seulement dans la table.
    const conversationId = [users.reader, users.author].sort().join("|");
    const delivered = await client.query<{ n: string; author_id: string; text: string }>(
      `select count(*)::text as n,
              (select author_id::text from public.direct_messages
                where conversation_id = $1 order by created_at desc limit 1) as author_id,
              (select text from public.direct_messages
                where conversation_id = $1 order by created_at desc limit 1) as text
         from public.direct_messages where conversation_id = $1`,
      [conversationId],
    );
    check("réponse : livrée dans la conversation", delivered.rows[0]?.n === "1", delivered.rows[0]?.n);
    check("réponse : message signé par le lecteur", delivered.rows[0]?.author_id === users.reader);
    check(
      "réponse : texte contextué",
      (delivered.rows[0]?.text ?? "").includes("Bravo pour cette story"),
      delivered.rows[0]?.text,
    );

    const conv = await client.query<{ participants: string[]; last_message: string }>(
      "select participants, last_message from public.conversations where id = $1",
      [conversationId],
    );
    check("conversation : créée avec les deux personnes", conv.rows[0]?.participants.length === 2);
    check("conversation : aperçu à jour", (conv.rows[0]?.last_message ?? "").includes("Bravo"));

    const members = await client.query<{ n: string }>(
      "select count(*)::text as n from public.conversation_members where conversation_id = $1",
      [conversationId],
    );
    check("conversation : deux membres (déclencheur)", members.rows[0]?.n === "2", members.rows[0]?.n);

    // Une seconde réponse réutilise le fil au lieu d'en ouvrir un second.
    await repository.reply(users.reader, story.live, "Et encore bravo");
    const convs = await client.query<{ n: string }>(
      "select count(*)::text as n from public.conversations where id = $1",
      [conversationId],
    );
    check("conversation : une seule par paire", convs.rows[0]?.n === "1", convs.rows[0]?.n);

    // L'auteur lit bien le message reçu, sous son identité.
    const received = await withUser(
      users.author,
      (query) =>
        query<{ n: string }>(
          "select count(*)::text as n from public.direct_messages where conversation_id = $1",
          [conversationId],
        ),
      getPostgresPool(),
    );
    check("conversation : l'auteur lit les réponses", received[0]?.n === "2", received[0]?.n);
    await repository
      .reply(users.author, story.live, "Je me réponds à moi-même")
      .then(() => check("réponse à soi : refusée", false))
      .catch(() => check("réponse à soi : refusée", true));

    // 6. Sticker : posé par l'auteur, refusé aux autres, bornes en base.
    const placed = await repository.placeSticker(users.author, story.live, {
      stickerId: HOUSE_STICKER.id,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
    });
    check("sticker : posé", placed.kind === "image", placed);
    check("sticker : nom renvoyé", placed.name === HOUSE_STICKER.name, placed.name);

    const authorFeed2 = await repository.fetchFeed(users.author);
    check(
      "sticker : rendu avec la story",
      (authorFeed2.stories.find((s) => s.id === story.live)?.stickers.length ?? 0) === 1,
    );

    await repository
      .placeSticker(users.reader, story.live, {
        stickerId: HOUSE_STICKER.id,
        x: 0.2,
        y: 0.2,
        scale: 1,
        rotation: 0,
      })
      .then(() => check("sticker d'autrui : refusé", false))
      .catch(() => check("sticker d'autrui : refusé", true));

    await repository
      .placeSticker(users.author, story.live, {
        stickerId: HOUSE_STICKER.id,
        x: 2,
        y: 0.5,
        scale: 1,
        rotation: 0,
      })
      .then(() => check("sticker hors bornes : refusé", false))
      .catch(() => check("sticker hors bornes : refusé", true));

    // 6 bis. Déplacement : geste de l'auteur, relu tel quel, refusé aux autres.
    const moved = await repository.moveSticker(users.author, story.live, placed.id, {
      x: 0.25,
      y: 0.75,
      scale: 1.4,
      rotation: 12,
    });
    check("déplacement : coordonnées enregistrées", moved.x === 0.25 && moved.y === 0.75, moved);
    check("déplacement : échelle et rotation", moved.scale === 1.4 && moved.rotation === 12, moved);

    const movedFeed = await repository.fetchFeed(users.author);
    const reread = movedFeed.stories.find((s) => s.id === story.live)?.stickers[0];
    check("déplacement : relu avec la story", reread?.x === 0.25 && reread.scale === 1.4, reread);

    await repository
      .moveSticker(users.reader, story.live, placed.id, { x: 0.1, y: 0.1, scale: 1, rotation: 0 })
      .then(() => check("déplacement d'autrui : refusé", false))
      .catch(() => check("déplacement d'autrui : refusé", true));

    // 6 ter. Retrait : refusé aux autres, effectif pour l'auteur.
    await repository
      .removeSticker(users.reader, story.live, placed.id)
      .then(() => check("retrait d'autrui : refusé", false))
      .catch(() => check("retrait d'autrui : refusé", true));

    await repository.removeSticker(users.author, story.live, placed.id);
    const afterRemove = await repository.fetchFeed(users.author);
    check(
      "retrait : le sticker disparaît",
      (afterRemove.stories.find((s) => s.id === story.live)?.stickers.length ?? 0) === 0,
    );

    // 7. RLS : les vues des autres ne sont pas lisibles par un tiers.
    const snooped = await withUser(
      users.reader,
      (query) => query<{ n: string }>("select count(*)::text as n from public.story_views"),
      getPostgresPool(),
    );
    check("RLS : vues d'autrui invisibles", snooped[0]?.n === "0", snooped[0]?.n);

    // 8. Une story expirée ne reçoit plus de geste.
    await repository
      .toggleLike(users.reader, story.expired)
      .then(() => check("story expirée : like refusé", false))
      .catch(() => check("story expirée : like refusé", true));
  } finally {
    await cleanup(client).catch((error: unknown) => {
      console.error("Nettoyage impossible :", error);
    });
    await client.end();
    await closePostgresPool();
  }

  if (failures.length > 0) {
    console.error("\n✗ Stories PostgreSQL :");
    for (const failure of failures) console.error(`  · ${failure}`);
    console.error(`\n${passed} vérifications passées, ${failures.length} en échec.\n`);
    process.exitCode = 1;
    return;
  }

  console.log(`✓ Stories PostgreSQL — ${passed} vérifications réussies.`);
}

main().catch(async (error: unknown) => {
  console.error(error);
  await closePostgresPool().catch(() => undefined);
  process.exitCode = 1;
});
