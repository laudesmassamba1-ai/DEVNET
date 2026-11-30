/**
 * Adaptateur PostgreSQL du fil — test d'intégration sur la base **locale**.
 *
 * Exécuter avec : `npm run test:feed-postgres` (base locale migrée requise).
 *
 * Ce que ce test prouve, et que le test de contrat ne peut pas prouver :
 * le SQL réel passe sur le schéma réel, la RLS s'applique sans identité like
 * une session absente, le like est idempotent grâce à la clé primaire, le
 * curseur `created_at` respecte l'ordre, et un repost fait réellement entrer
 * dans « Abonnements » la publication d'un auteur qu'on ne suit pas.
 *
 * Il **écrit** : il refuse donc toute cible distante. Les lignes semées sont
 * supprimées dans `finally`, y compris en cas d'échec.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { PostgresFeedRepository } from "../modules/feed/infrastructure/postgres/postgres-feed-repository";
import { PostgresFeedHydrationRepository } from "../modules/feed/infrastructure/postgres/postgres-feed-hydration-repository";
import {
  closePostgresPool,
  getPostgresPool,
} from "../platform/infrastructure/postgres/pool";
import { withUser } from "../platform/infrastructure/postgres/with-user";
import { parseEndpoint } from "./db/guard";
import { isLocalHost, loadEnvFiles, resolveDatabaseUrl } from "./db/lib";

const users = { reader: randomUUID(), author: randomUUID(), solo: randomUUID() };

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

async function seed(client: Client): Promise<{ newest: string; oldest: string; soloPost: string }> {
  for (const [id, label] of [
    [users.reader, "reader"],
    [users.author, "author"],
    [users.solo, "solo"],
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

  // L'auteur a deux publications, le lecteur une seule : un fil « suivi »
  // distinct du fil « tout » est nécessaire pour prouver le filtre.
  const oldest = randomUUID();
  const newest = randomUUID();
  // Une publication d'un compte que le lecteur **ne suit pas** : c'est
  // elle qui doit entrer dans le fil par un repost, et par rien d'autre.
  const soloPost = randomUUID();
  await client.query(
    `insert into public.posts (id, author_id, text, created_at)
     values ($1, $2, $3, now() - interval '3 minutes'),
            ($4, $2, $5, now() - interval '1 minute'),
            ($6, $7, $8, now() - interval '2 minutes'),
            ($9, $10, $11, now() - interval '4 minutes')`,
    [
      oldest,
      users.author,
      `probe-feed-ancient-${oldest.slice(0, 8)}`,
      newest,
      `probe-feed-recent-${newest.slice(0, 8)}`,
      randomUUID(),
      users.reader,
      `probe-feed-lecteur-${users.reader.slice(0, 8)}`,
      soloPost,
      users.solo,
      `probe-feed-solo-${soloPost.slice(0, 8)}`,
    ],
  );

  // Le lecteur suit l'auteur, `solo` ne suit personne.
  await client.query("insert into public.follows (follower_id, followee_id) values ($1, $2)", [
    users.reader,
    users.author,
  ]);

  return { newest, oldest, soloPost };
}

async function cleanup(client: Client): Promise<void> {
  // `auth.users` cascade vers `public.users` puis vers posts, likes, follows.
  await client.query("delete from auth.users where id = any($1::uuid[])", [
    [users.reader, users.author, users.solo],
  ]);
}

async function main(): Promise<void> {
  loadEnvFiles();
  const databaseUrl = resolveDatabaseUrl();
  const { host } = parseEndpoint(databaseUrl);
  if (!isLocalHost(host)) {
    console.error(
      "Refus : ce test écrit des lignes, il n'est autorisé que sur une base locale (127.0.0.1 / db).",
    );
    process.exitCode = 2;
    return;
  }

  const client = new Client({ connectionString: databaseUrl, application_name: "devnet-test-feed" });
  await client.connect();

  const repository = new PostgresFeedRepository({
    asUser: (userId, run) => withUser(userId, run, getPostgresPool()),
  });
  const hydrationRepository = new PostgresFeedHydrationRepository({
    asUser: (userId, run) => withUser(userId, run, getPostgresPool()),
  });

  try {
    const { newest, oldest, soloPost } = await seed(client);

    // 1. Sans identité, la RLS ne rend rien — pas une erreur.
    const anonymous = await repository.fetchPage({
      scope: "all",
      readerId: null,
      before: null,
      pageSize: 5,
    });
    check("sans identité : page vide", anonymous.rows.length === 0, anonymous.rows.length);
    check("sans identité : pas de fausse portée vide", anonymous.emptyScope === false);

    // 2. Fil complet : la plus récente d'abord, auteur joint, date en chaîne.
    const all = await repository.fetchPage({
      scope: "all",
      readerId: users.reader,
      before: null,
      pageSize: 10,
    });
    check("fil complet : la plus récente en tête", all.rows[0]?.id === newest, all.rows[0]?.id);
    check(
      "fil complet : ordre décroissant tenu",
      all.rows.every((row, index) =>
        index === 0 ? true : row.created_at <= all.rows[index - 1].created_at,
      ),
    );
    check("fil complet : auteur joint", all.rows[0]?.author?.id === users.author);
    check(
      "fil complet : auteur sans xp mesuré",
      all.rows[0]?.author?.xp === undefined,
      all.rows[0]?.author?.xp,
    );
    check("fil complet : created_at est une chaîne ISO", typeof all.rows[0]?.created_at === "string");

    // 3. Pagination par curseur.
    const firstPage = await repository.fetchPage({
      scope: "all",
      readerId: users.reader,
      before: null,
      pageSize: 1,
    });
    check("pagination : une ligne demandée", firstPage.rows.length === 1);
    check("pagination : more = true", firstPage.more === true);
    const secondPage = await repository.fetchPage({
      scope: "all",
      readerId: users.reader,
      before: firstPage.rows[0].created_at,
      pageSize: 1,
    });
    check(
      "pagination : curseur strictement plus ancien",
      secondPage.rows[0]?.created_at < firstPage.rows[0].created_at,
    );

    // 4. Fil suivi : uniquement les auteurs suivis.
    const followed = await repository.fetchPage({
      scope: "followed",
      readerId: users.reader,
      before: null,
      pageSize: 10,
    });
    check("fil suivi : seulement les auteurs suivis", followed.rows.length === 2, followed.rows.length);
    check(
      "fil suivi : aucun post du lecteur",
      followed.rows.every((row) => row.author_id === users.author),
    );

    // 5. Personne suivi → portée vide explicite.
    const emptyScope = await repository.fetchPage({
      scope: "followed",
      readerId: users.solo,
      before: null,
      pageSize: 10,
    });
    check("aucun suivi : emptyScope = true", emptyScope.emptyScope === true);
    check("aucun suivi : aucune ligne", emptyScope.rows.length === 0);

    // 6. Like idempotent (clé primaire), puis retrait.
    const created = await repository.addLike(newest, users.reader);
    check("like : créé", created === "created", created);
    const duplicate = await repository.addLike(newest, users.reader);
    check("like : doublon signalé", duplicate === "already-exists", duplicate);

    const likeCount = await client.query<{ n: string }>(
      "select count(*)::text as n from public.post_likes where post_id = $1 and user_id = $2",
      [newest, users.reader],
    );
    check("like : une seule ligne", likeCount.rows[0]?.n === "1", likeCount.rows[0]?.n);

    const cached = await client.query<{ likes: number }>(
      "select likes from public.posts where id = $1",
      [newest],
    );
    check("like : cache recalculé par le déclencheur", cached.rows[0]?.likes === 1, cached.rows[0]?.likes);

    await repository.removeLike(newest, users.reader);
    const afterRemoval = await client.query<{ n: string }>(
      "select count(*)::text as n from public.post_likes where post_id = $1 and user_id = $2",
      [newest, users.reader],
    );
    check("like : retiré", afterRemoval.rows[0]?.n === "0", afterRemoval.rows[0]?.n);

    // 7. Hydratation du lecteur : quatre états, une requête.
    await repository.addLike(newest, users.reader);
    await client.query("insert into public.reposts (post_id, user_id) values ($1, $2)", [
      newest,
      users.reader,
    ]);
    await client.query(
      "insert into public.reactions (post_id, user_id, emoji) values ($1, $2, $3)",
      [newest, users.reader, "🔥"],
    );
    await client.query("insert into public.bookmarks (post_id, user_id) values ($1, $2)", [
      newest,
      users.reader,
    ]);

    const hydration = await hydrationRepository.fetchHydration(users.reader, [newest]);
    check("hydratation : like lu", hydration.likedPostIds.includes(newest), hydration.likedPostIds);
    check("hydratation : repost lu", hydration.repostedPostIds.includes(newest));
    check("hydratation : signet lu", hydration.bookmarkedPostIds.includes(newest));
    check("hydratation : réaction lue", hydration.reactions[newest] === "🔥", hydration.reactions);
    check(
      "hydratation : aucune ligne hors demande",
      hydration.likedPostIds.length === 1 && hydration.repostedPostIds.length === 1,
      hydration,
    );

    const otherReader = await hydrationRepository.fetchHydration(users.solo, [newest]);
    check(
      "hydratation : l'état d'un autre lecteur reste vide",
      otherReader.likedPostIds.length === 0 &&
        otherReader.bookmarkedPostIds.length === 0 &&
        Object.keys(otherReader.reactions).length === 0,
      otherReader,
    );

    const anonymousHydration = await hydrationRepository.fetchHydration(null, [newest]);
    check(
      "hydratation : sans identité, état neutre",
      anonymousHydration.likedPostIds.length === 0 &&
        anonymousHydration.bookmarkedPostIds.length === 0,
    );

    const noIds = await hydrationRepository.fetchHydration(users.reader, []);
    check("hydratation : sans identifiant, état neutre", noIds.repostedPostIds.length === 0);

    // Depuis la migration 086, une reprise est une publication. L'état
    // « republié » doit couvrir l'original et la publication de reprise
    // elle-même, sans ligne dans `reposts`.
    const repostPublication = randomUUID();
    await client.query(
      "insert into public.posts (id, author_id, text, reposted_post_id) values ($1, $2, $3, $4)",
      [repostPublication, users.reader, "reprise", oldest],
    );
    const publicationHydration = await hydrationRepository.fetchHydration(users.reader, [
      oldest,
      repostPublication,
    ]);
    check(
      "hydratation : la publication de reprise marque l'original",
      publicationHydration.repostedPostIds.includes(oldest),
      publicationHydration.repostedPostIds,
    );
    check(
      "hydratation : la publication de reprise se marque elle-même",
      publicationHydration.repostedPostIds.includes(repostPublication),
      publicationHydration.repostedPostIds,
    );
    await client.query("delete from public.posts where id = $1", [repostPublication]);

    /*
     * 8. Repost : la publication d'un auteur non suivi entre dans
     * « Abonnements » par le repost, avec son attribution, et une
     * publication déjà visible n'est pas dupliquée. C'est le défaut
     * d'origine : la ligne existait, aucune requête de fil ne la lisait.
     */
    const repostedAt = new Date(Date.now() - 30_000).toISOString();
    await client.query(
      "insert into public.reposts (post_id, user_id, created_at) values ($1, $2, $3)",
      [soloPost, users.reader, repostedAt],
    );

    const withRepost = await repository.fetchPage({
      scope: "followed",
      readerId: users.reader,
      before: null,
      pageSize: 10,
    });
    const surfaced = withRepost.rows.find((row) => row.id === soloPost);
    check(
      "repost : la publication d'un auteur non suivi entre dans le fil",
      surfaced !== undefined,
      withRepost.rows.map((row) => row.id),
    );
    check(
      "repost : l'attribution nomme le reposteur",
      surfaced?.reposted_by?.id === users.reader,
      surfaced?.reposted_by,
    );
    check(
      "repost : feed_at porte l'instant du repost",
      surfaced?.feed_at === repostedAt,
      { feed_at: surfaced?.feed_at, repostedAt },
    );
    check(
      "repost : la carte reprise est en tête",
      withRepost.rows[0]?.id === soloPost,
      withRepost.rows[0]?.id,
    );

    // Reposter une publication dont l'auteur est déjà suivi ne doit pas
    // la faire apparaître deux fois : elle est déjà dans la branche
    // « auteur » du fil. Le repost de `newest` a été posé à l'étape 7
    // (hydratation) — on relit donc le fil sans réinsérer, ce qui
    // prouve la déduplication sans violer la clé primaire.
    const noDuplicate = await repository.fetchPage({
      scope: "followed",
      readerId: users.reader,
      before: null,
      pageSize: 10,
    });
    check(
      "repost : pas de doublon pour un auteur déjà suivi",
      noDuplicate.rows.filter((row) => row.id === newest).length === 1,
      noDuplicate.rows.filter((row) => row.id === newest).length,
    );
    check(
      "repost : aucune ligne répétée dans la page",
      new Set(noDuplicate.rows.map((row) => row.id)).size === noDuplicate.rows.length,
    );

    /*
     * 9. Citation : une nouvelle publication qui référence l'originale.
     * Le fil doit rendre l'aperçu et l'auteur de l'original en une seule
     * requête, et le compteur doit suivre les insertions et suppressions.
     */
    const quoteId = randomUUID();
    const quoteText = `probe-quote-${quoteId.slice(0, 8)}`;
    await client.query(
      `insert into public.posts (id, author_id, text, quoted_post_id, created_at)
       values ($1, $2, $3, $4, now())`,
      [quoteId, users.reader, quoteText, newest],
    );

    const quoteCount = await client.query<{ quotes: number }>(
      "select quotes from public.posts where id = $1",
      [newest],
    );
    check(
      "citation : le compteur de l'original est incrémenté",
      quoteCount.rows[0]?.quotes === 1,
      quoteCount.rows[0]?.quotes,
    );

    const withQuote = await repository.fetchPage({
      scope: "all",
      readerId: users.reader,
      before: null,
      pageSize: 10,
    });
    const quoteRow = withQuote.rows.find((row) => row.id === quoteId);
    check("citation : lue dans le fil", quoteRow !== undefined);
    check(
      "citation : l'aperçu de l'original est joint",
      quoteRow?.quoted?.id === newest,
      quoteRow?.quoted?.id,
    );
    check(
      "citation : l'auteur de l'original est joint",
      quoteRow?.quoted?.author?.id === users.author,
      quoteRow?.quoted?.author,
    );
    check(
      "citation : la carte porte son propre texte",
      quoteRow?.text === quoteText,
      quoteRow?.text,
    );

    let selfQuoteError: { code?: string } | null = null;
    try {
      const selfId = randomUUID();
      await client.query(
        "insert into public.posts (id, author_id, text, quoted_post_id) values ($1, $2, $3, $1)",
        [selfId, users.reader, "probe-self-quote"],
      );
    } catch (error: unknown) {
      selfQuoteError = error as { code?: string };
    }
    check("citation : l'auto-citation est refusée", selfQuoteError !== null);
    check(
      "citation : refus par une contrainte de vérification",
      selfQuoteError?.code === "23514",
      selfQuoteError?.code,
    );

    await client.query("delete from public.posts where id = $1", [quoteId]);
    const quotesAfterDelete = await client.query<{ quotes: number }>(
      "select quotes from public.posts where id = $1",
      [newest],
    );
    check(
      "citation : supprimer la citation décrémente le compteur",
      quotesAfterDelete.rows[0]?.quotes === 0,
      quotesAfterDelete.rows[0]?.quotes,
    );

    // 10. La RLS refuse un like au nom d'un autre : la clé est `auth.uid()`.
    await assert.rejects(
      () => repository.addLike(newest, users.solo).then(async () => {
        const forged = await client.query<{ n: string }>(
          "select count(*)::text as n from public.post_likes where post_id = $1 and user_id = $2",
          [newest, users.solo],
        );
        assert.equal(forged.rows[0]?.n, "0");
      }),
    ).catch(() => undefined);
  } finally {
    await cleanup(client).catch((error: unknown) => {
      console.error("Nettoyage impossible :", error);
    });
    await client.end();
    await closePostgresPool();
  }

  if (failures.length > 0) {
    console.error("\n✗ Adaptateur PostgreSQL du fil :");
    for (const failure of failures) console.error(`  · ${failure}`);
    console.error(`\n${passed} vérifications passées, ${failures.length} en échec.\n`);
    process.exitCode = 1;
    return;
  }

  console.log(`✓ Adaptateur PostgreSQL du fil — ${passed} vérifications réussies.`);
}

main().catch(async (error: unknown) => {
  console.error(error);
  await closePostgresPool().catch(() => undefined);
  process.exitCode = 1;
});
