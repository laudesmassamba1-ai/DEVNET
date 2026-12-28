/**
 * Adaptateur PostgreSQL du fil.
 *
 * Le module ne connaît ni `pg` ni la composition : il reçoit la capacité
 * d'exécuter une requête **sous l'identité d'un utilisateur** — transaction,
 * `SET LOCAL ROLE authenticated`, claim `sub` — fournie par `withUser`.
 * C'est ce qui rend l'adaptateur remplaçable et la RLS effective sans
 * dupliquer la règle d'identité dans le code de lecture.
 *
 * Sans identité, aucune ligne n'est lisible : `posts_read` exige
 * `auth.role() = 'authenticated'`. On renvoie donc une page vide, exactement
 * comme l'adaptateur Supabase avec une clé anonyme — une absence de session
 * n'est pas une panne.
 */
import type { AuthorWithBadge, Post, PostWithAuthor } from "@/lib/types";
import type { FeedPage, FeedPageRequest, FeedRepository } from "../../ports/feed-repository";
import { FeedRepositoryError, hasNoFollowedAuthors } from "../../ports/feed-repository";
import { isConnectionFailure } from "@/shared/postgres/connection-error";
import { rankPosts } from "@/lib/recommendation";

/** Exécuteur de requêtes fourni par la composition. */
export type SqlQuery = <T extends Record<string, unknown> = Record<string, unknown>>(
  sql: string,
  values?: unknown[],
) => Promise<T[]>;

export interface PostgresFeedDependencies {
  /** Exécute `run` dans une transaction sous l'identité de `userId`. */
  asUser: <T>(userId: string, run: (query: SqlQuery) => Promise<T>) => Promise<T>;
}

/**
 * Aperçu de la publication citée, joint en une seule requête.
 *
 * Les alias `qp` (quoted post) et `qu` (quoted user) sont fournis par la
 * requête du fil. Une citation sans aperçu lisible rend `null` : la carte
 * affiche alors un lien vers l'original, pas un bloc vide.
 */
const QUOTED_JSON = `case when qp.id is null then null else json_build_object(
    'id', qp.id, 'text', qp.text, 'created_at', qp.created_at,
    'has_code', qp.has_code, 'code', qp.code, 'lang', qp.lang,
    'gif_url', qp.gif_url, 'gif_alt', qp.gif_alt,
    'media_url', qp.media_url, 'media_type', qp.media_type,
    'link_url', qp.link_url, 'link_title', qp.link_title,
    'link_description', qp.link_description, 'link_image', qp.link_image,
    'link_site', qp.link_site, 'quotes', qp.quotes,
    'author', case when qu.id is null then null else json_build_object(
      'id', qu.id, 'prenom', qu.prenom, 'pseudo', qu.pseudo,
      'avatar_color', qu.avatar_color, 'avatar_url', qu.avatar_url, 'account_type', qu.account_type,
      'verified', qu.verified, 'is_admin', qu.is_admin,
      'filiere', qu.filiere, 'niveau', qu.niveau
    ) end
  ) end as quoted`;

/** La communauté et l'étiquette d'une publication ; `row` est l'alias de sa ligne. */
const placeJson = (row: string) => `(select json_build_object('id', co.id, 'slug', co.slug, 'name', co.name, 'visibility', co.visibility)
         from public.communities co where co.id = ${row}.community_id) as community,
       (select json_build_object('id', fl.id, 'name', fl.name, 'tone', fl.tone)
         from public.community_flairs fl where fl.id = ${row}.flair_id) as flair`;

/** Auteur joint, à la forme attendue par `AuthorWithBadge`. */
const AUTHOR_JSON = `case when u.id is null then null else json_build_object(
    'id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo,
    'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url, 'account_type', u.account_type,
    'verified', u.verified, 'is_admin', u.is_admin,
    'filiere', u.filiere, 'niveau', u.niveau
  ) end as author`;

/**
 * Les mots que le lecteur a masqués (Réglages › Protection). Ses propres
 * publications restent : on ne se masque pas soi-même.
 */
const mutedWords = (reader: string) => `and not exists (
         select 1 from public.user_safety_settings s, unnest(s.blocked_words) word
          where s.user_id = ${reader} and p.author_id <> ${reader} and trim(word) <> ''
            and position(lower(trim(word)) in lower(coalesce(p.title, '') || ' ' || p.text)) > 0)`;

function pgCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "postgres";
}

/** `created_at` arrive en `Date` côté pilote ; le contrat du port veut une chaîne ISO. */
function toPostWithAuthor(row: Record<string, unknown>): PostWithAuthor {
  const {
    author,
    created_at: createdAt,
    open_reports: _reports,
    reposter,
    quoted,
    feed_at: feedAt,
    reposter_id: _reposterId,
    reposted_at: _repostedAt,
    ...rest
  } = row;
  void _reports;
  void _reposterId;
  void _repostedAt;

  const createdAtIso =
    createdAt instanceof Date ? createdAt.toISOString() : String(createdAt ?? "");
  const feedAtIso = feedAt instanceof Date ? feedAt.toISOString() : String(feedAt ?? createdAtIso);

  return {
    ...(rest as unknown as Post),
    created_at: createdAtIso,
    feed_at: feedAtIso,
    author: (author as AuthorWithBadge | null | undefined) ?? null,
    reposted_by:
      (reposter as PostWithAuthor["reposted_by"] | null | undefined) ?? null,
    quoted: (quoted as PostWithAuthor["quoted"] | null | undefined) ?? null,
  };
}

export class PostgresFeedRepository implements FeedRepository {
  constructor(private readonly dependencies: PostgresFeedDependencies) {}

  async fetchPage(request: FeedPageRequest): Promise<FeedPage> {
    /*
     * Sans session, la RLS ne rendrait aucune ligne : renvoyer un fil vide
     * est correct, et c'était même le comportement voulu.
     *
     * Le défaut était ailleurs : ce retour se faisait **avant** de toucher
     * la base, donc pendant une panne un visiteur non connecté lisait
     * « aucun contenu » au lieu de « fil indisponible ». Le 14 novembre,
     * `/api/feed` répondait 200 avec un fil vide alors que la base était
     * morte — exactement le silence qu'une panne ne doit pas avoir.
     *
     * On sonde donc la base avant de répondre : une ligne suffit, et elle
     * coûte moins qu'une réponse qui ment.
     */
    if (!request.readerId) {
      try {
        await this.dependencies.asUser(
          "00000000-0000-0000-0000-000000000000",
          (query) => query("select 1 from public.posts limit 1"),
        );
      } catch (error) {
        if (isConnectionFailure(error)) {
          throw new FeedRepositoryError("list-feed", pgCode(error), { cause: error });
        }
        /* Erreur de données (table absente) : un fil vide reste honnête. */
      }
      return { rows: [], more: false, emptyScope: false };
    }
    const readerId = request.readerId;

    /*
     * « Pour toi » : un lot de candidats récents, classé par le module pur
     * `lib/recommendation.ts`. La base fait le tri grossier (fenêtre de dix
     * jours, plafond de 240 lignes) ; le classement se fait en mémoire parce
     * qu'il doit rester lisible et testable. Un classement en SQL serait plus
     * rapide et impossible à expliquer.
     */
    if (request.scope === "for-you") {
      return this.fetchRanked(readerId, request);
    }

    /* « Récents » et « Populaire » lisent les publications d’origine,
       sans repost : le fil chronologique mélange déjà les gestes, ces
       deux vues répondent à une autre question. */
    if (request.scope === "recent" || request.scope === "popular") {
      return this.fetchFlat(readerId, request, request.scope);
    }

    const followedIds =
      request.scope === "followed" ? await this.followedAuthorIds(readerId) : null;
    if (hasNoFollowedAuthors(followedIds)) {
      return { rows: [], more: false, emptyScope: true };
    }

    const values: unknown[] = [request.pageSize + 1, readerId];
    /*
     * Blocage et sourdine s'appliquent au fil, pas seulement à l'écran :
     * masquer côté client laisserait le contenu dans le HTML et dans la
     * pagination. Le prédicat est le même pour les deux relations ; un
     * blocage retire aussi les posts d'un compte que je ne suis plus.
     */
    const filters: string[] = [
      `and not exists (
         select 1 from public.user_blocks b
          where b.blocker_id = $2 and b.blocked_id = p.author_id)`,
      `and not exists (
         select 1 from public.user_mutes m
          where m.muter_id = $2 and m.muted_id = p.author_id)`,
      `and not exists (
         select 1 from public.feed_hidden_posts h
          where h.user_id = $2 and h.post_id = p.id)`,
      // Ce qui attend la relecture d'une équipe, ou qu'elle a retiré, reste dans sa file.
      `and p.state = ''`,
      mutedWords("$2"),
    ];

    /*
     * Deux branches, une même lecture.
     *
     * La première rend les publications des comptes suivis. La seconde
     * rend ce que ces comptes ont **repartagé** : une publication d'un
     * auteur qu'on ne suit pas entre dans le fil par le repost de
     * quelqu'un qu'on suit. C'est le sens même du repost ; sans cette
     * branche, la ligne était écrite en base et le fil ne la lisait
     * jamais — le bouton semblait ne rien faire.
     *
     * L'exclusion `p.author_id <> all(followed)` évite le doublon : une
     * publication d'un compte suivi est déjà dans la première branche,
     * et la remontrer par son repost la ferait apparaître deux fois.
     */
    let authorFilter = "";
    let repostFilter = "";
    if (followedIds) {
      values.push(followedIds);
      const index = values.length;
      // Une republication est une publication de son auteur : on la voit
      // dans « Abonnements » quand c'est moi qui l'ai faite. Mes autres
      // publications restent hors de ce fil, comme avant.
      authorFilter = `and (p.author_id = any($${index}::uuid[])
        or (p.author_id = $2 and p.reposted_post_id is not null))`;
      // Ses propres reposts comptent aussi : un geste qui ne se verrait
      // que chez les autres n'aurait aucune confirmation visible.
      repostFilter = `and p.author_id <> all($${index}::uuid[])
        and (r.user_id = any($${index}::uuid[]) or r.user_id = $2)`;
    }
    if (request.before) {
      values.push(request.before);
      const index = values.length;
      authorFilter += ` and p.created_at < $${index}::timestamptz`;
      repostFilter += ` and greatest(p.created_at, r.created_at) < $${index}::timestamptz`;
    }

    /*
     * « Tout » est chronologique, mais il doit aussi confirmer un geste :
     * quand je republie une publication, elle remonte à l'instant du
     * repost — sinon le bouton semble n'écrire nulle part. On retire la
     * ligne d'origine pour ne pas afficher deux fois la même publication,
     * puis on ajoute la reprise à sa date. Les reposts des autres restent
     * hors de ce fil : « Tout » montre les publications, pas les gestes.
     */
    const source = followedIds
      ? `(
           select p.*, null::uuid as reposter_id, null::timestamptz as reposted_at
             from public.posts p
            where true ${filters.join(" ")} ${authorFilter}
           union all
           select p.*, r.user_id as reposter_id, r.created_at as reposted_at
             from public.reposts r
             join public.posts p on p.id = r.post_id
            where true ${filters.join(" ")} ${repostFilter}
         ) v`
      : `(
           select p.*, null::uuid as reposter_id, null::timestamptz as reposted_at
             from public.posts p
            where true ${filters.join(" ")} ${authorFilter}
              and not exists (
                select 1 from public.reposts r0
                 where r0.post_id = p.id and r0.user_id = $2)
           union all
           select p.*, r.user_id as reposter_id, r.created_at as reposted_at
             from public.reposts r
             join public.posts p on p.id = r.post_id
            where true ${filters.join(" ")} ${repostFilter} and r.user_id = $2
         ) v`;

    let rows: Record<string, unknown>[];
    try {
      rows = await this.dependencies.asUser(readerId, (query) =>
        query<Record<string, unknown>>(
          `select v.*, ${AUTHOR_JSON}, ${QUOTED_JSON}, ${placeJson("v")},
                  greatest(v.created_at, coalesce(v.reposted_at, v.created_at)) as feed_at,
                  case when ru.id is null then null else json_build_object(
                    'id', ru.id, 'prenom', ru.prenom, 'pseudo', ru.pseudo,
                    'created_at', v.reposted_at
                  ) end as reposter
             from ${source}
             left join public.users u on u.id = v.author_id
             left join public.users ru on ru.id = v.reposter_id
             left join public.posts qp on qp.id = v.quoted_post_id
             left join public.users qu on qu.id = qp.author_id
            order by feed_at desc
            limit $1`,
          values,
        ),
      );
    } catch (error) {
      throw new FeedRepositoryError("list-feed", pgCode(error), { cause: error });
    }

    const page = rows.map(toPostWithAuthor);
    return {
      rows: page.slice(0, request.pageSize),
      more: page.length > request.pageSize,
      emptyScope: false,
    };
  }

  /**
   * Deux vues plates, sans classement en mémoire :
   *
   *  - `recent` : les publications d’origine, de la plus neuve à la plus
   *    ancienne. Le curseur reste `created_at`, donc la pagination est
   *    exacte ;
   *  - `popular` : les publications des trente derniers jours, classées
   *    par un score d’engagement lisible (j’aime + 2 × commentaires +
   *    3 × reposts, avec un bonus pour le code), amorti par l’âge. Pas
   *    de pagination : la fenêtre est bornée et le classement complet
   *    tient dans une page.
   *
   * Les blocages et les sourdines s’appliquent ici comme dans le fil
   * principal : masquer côté client laisserait le contenu dans la
   * réponse et dans la pagination.
   */
  private async fetchFlat(
    readerId: string,
    request: FeedPageRequest,
    mode: "recent" | "popular",
  ): Promise<FeedPage> {
    const values: unknown[] = [mode === "recent" ? request.pageSize + 1 : request.pageSize, readerId];
    const filters = [
      `and not exists (
         select 1 from public.user_blocks b
          where b.blocker_id = $2 and b.blocked_id = p.author_id)`,
      `and not exists (
         select 1 from public.user_mutes m
          where m.muter_id = $2 and m.muted_id = p.author_id)`,
      `and not exists (
         select 1 from public.feed_hidden_posts h
          where h.user_id = $2 and h.post_id = p.id)`,
      // Ce qui attend la relecture d'une équipe, ou qu'elle a retiré, reste dans sa file.
      `and p.state = ''`,
      mutedWords("$2"),
    ];
    if (mode === "recent" && request.before) {
      values.push(request.before);
      filters.push(`and p.created_at < $${values.length}::timestamptz`);
    }
    if (mode === "popular") {
      filters.push(`and p.created_at > now() - interval '30 days'`);
    }
    const order =
      mode === "popular"
        ? `order by (
             coalesce(p.likes, 0)::float
             + 2 * coalesce(p.comments, 0)
             + 3 * coalesce(p.reposts, 0)
             + case when p.has_code then 2 else 0 end
           ) / (1 + extract(epoch from now() - p.created_at) / 86400) desc,
           p.created_at desc`
        : `order by p.created_at desc`;

    let rows: Record<string, unknown>[];
    try {
      rows = await this.dependencies.asUser(readerId, (query) =>
        query<Record<string, unknown>>(
          `select p.*, ${AUTHOR_JSON}, ${QUOTED_JSON}, ${placeJson("p")},
                  p.created_at as feed_at,
                  null::uuid as reposter_id,
                  null::timestamptz as reposted_at,
                  null::json as reposter
             from public.posts p
             left join public.users u on u.id = p.author_id
             left join public.posts qp on qp.id = p.quoted_post_id
             left join public.users qu on qu.id = qp.author_id
            where true ${filters.join(" ")}
            ${order}
            limit $1`,
          values,
        ),
      );
    } catch (error) {
      throw new FeedRepositoryError("list-feed", pgCode(error), { cause: error });
    }

    const page = rows.map(toPostWithAuthor);
    return {
      rows: page.slice(0, request.pageSize),
      more: mode === "recent" && page.length > request.pageSize,
      emptyScope: false,
    };
  }

  /**
   * Fil classé. `before` reste un curseur temporel : on classe le lot, puis on
   * ne garde que ce qui est plus ancien. C'est imparfait — un post très bien
   * classé peut apparaître en page 2 — mais c'est stable et sans doublon,
   * ce qui est la propriété qui compte pour un fil paginé.
   *
   * Un repost personnel remet sa publication dans le lot, même au-delà de la
   * fenêtre de dix jours : le geste doit se voir aussi ici, pas seulement dans
   * « Tout » et « Abonnements ». `feed_at` porte la date d'entrée et sert à
   * la fraîcheur du classement ; `created_at` reste la date d'origine.
   */
  private async fetchRanked(
    readerId: string,
    request: FeedPageRequest,
  ): Promise<FeedPage> {
    const [candidates, viewer, followed] = await Promise.all([
      this.dependencies
        .asUser(readerId, (query) =>
          query<Record<string, unknown>>(
            `select p.*, ${AUTHOR_JSON}, ${QUOTED_JSON}, ${placeJson("p")},
                    (select count(*) from public.reports r
                      where r.post_id = p.id and r.status = 'open')::int as open_reports,
                    greatest(p.created_at, coalesce(rp.created_at, p.created_at)) as feed_at,
                    case when ru.id is null then null else json_build_object(
                      'id', ru.id, 'prenom', ru.prenom, 'pseudo', ru.pseudo,
                      'created_at', rp.created_at
                    ) end as reposter
               from public.posts p
               left join public.reposts rp
                 on rp.post_id = p.id and rp.user_id = $1
               left join public.users ru on ru.id = rp.user_id
               left join public.users u on u.id = p.author_id
               left join public.posts qp on qp.id = p.quoted_post_id
               left join public.users qu on qu.id = qp.author_id
              where (p.created_at > now() - interval '10 days'
                     or rp.created_at is not null)
                and not exists (
                  select 1 from public.user_blocks b
                   where b.blocker_id = $1 and b.blocked_id = p.author_id)
                and not exists (
                  select 1 from public.user_mutes m
                   where m.muter_id = $1 and m.muted_id = p.author_id)
                and not exists (
                  select 1 from public.feed_hidden_posts h
                   where h.user_id = $1 and h.post_id = p.id)
                and p.state = ''
                ${mutedWords("$1")}
              order by feed_at desc
              limit 240`,
            [readerId],
          ),
        )
        .catch((error) => {
          if (isConnectionFailure(error)) {
            throw new FeedRepositoryError("list-feed", pgCode(error), { cause: error });
          }
          throw new FeedRepositoryError("list-feed", pgCode(error), { cause: error });
        }),
      this.dependencies
        .asUser(readerId, (query) =>
          query<{ filiere: string | null }>(
            "select filiere from public.users where id = $1 limit 1",
            [readerId],
          ),
        )
        .catch(() => []),
      this.followedAuthorIds(readerId).catch(() => [] as string[]),
    ]);

    /*
     * `open_reports` est retiré par `toPostWithAuthor` (il ne fait pas partie
     * du contrat d'une publication). On le conserve ici, le temps du
     * classement : sans lui, la pénalité de signalement ne s'appliquait
     * jamais, et une publication signalée trois fois remontait normalement.
     */
    const rankable = candidates.map((row) => ({
      ...toPostWithAuthor(row),
      open_reports: Number(row.open_reports ?? 0),
    }));

    const ranked = rankPosts(rankable, {
      followedAuthorIds: followed,
      viewerFiliere: viewer[0]?.filiere ?? null,
    }).map(({ open_reports: _reports, ...post }) => {
      void _reports;
      return post as PostWithAuthor;
    });

    const cursor = request.before;
    const afterCursor = cursor
      ? ranked.filter((post) => (post.created_at ?? "") < cursor)
      : ranked;

    return {
      rows: afterCursor.slice(0, request.pageSize),
      more: afterCursor.length > request.pageSize,
      emptyScope: ranked.length === 0,
    };
  }

  async addLike(
    postId: string,
    userId: string,
  ): Promise<"created" | "already-exists"> {
    try {
      await this.dependencies.asUser(userId, (query) =>
        query("insert into public.post_likes (post_id, user_id) values ($1, $2)", [
          postId,
          userId,
        ]),
      );
      return "created";
    } catch (error) {
      const code = pgCode(error);
      // Clé primaire (post_id, user_id) : le doublon est le signal du retrait.
      if (code === "23505") return "already-exists";
      throw new FeedRepositoryError("add-like", code, { cause: error });
    }
  }

  async removeLike(postId: string, userId: string): Promise<void> {
    try {
      await this.dependencies.asUser(userId, (query) =>
        query("delete from public.post_likes where post_id = $1 and user_id = $2", [
          postId,
          userId,
        ]),
      );
    } catch (error) {
      throw new FeedRepositoryError("remove-like", pgCode(error), { cause: error });
    }
  }

  /** Vote a deux sens (migration 111) : un seul geste par personne. */
  async setVote(
    postId: string,
    userId: string,
    direction: 1 | -1,
  ): Promise<"created" | "removed" | "flipped"> {
    try {
      return await this.dependencies.asUser(userId, async (query) => {
        const actuel = await query<{ vote: number }>(
          "select vote from public.post_likes where post_id = $1 and user_id = $2",
          [postId, userId],
        );
        const existant = actuel[0]?.vote ?? null;

        if (existant === direction) {
          await query(
            "delete from public.post_likes where post_id = $1 and user_id = $2",
            [postId, userId],
          );
          return "removed" as const;
        }
        // Retirer puis poser, dans la même transaction : cela tient aussi sur
        // une base sans la migration 114, où modifier un vote ne fait rien.
        if (existant !== null) {
          await query(
            "delete from public.post_likes where post_id = $1 and user_id = $2",
            [postId, userId],
          );
        }
        await query(
          "insert into public.post_likes (post_id, user_id, vote) values ($1, $2, $3)",
          [postId, userId, direction],
        );
        if (existant !== null) return "flipped" as const;
        return "created" as const;
      });
    } catch (error) {
      throw new FeedRepositoryError("add-like", pgCode(error), { cause: error });
    }
  }

  private async followedAuthorIds(readerId: string): Promise<string[]> {
    let rows: { followee_id: string }[];
    try {
      rows = await this.dependencies.asUser(readerId, (query) =>
        query<{ followee_id: string }>(
          "select followee_id from public.follows where follower_id = $1",
          [readerId],
        ),
      );
    } catch (error) {
      throw new FeedRepositoryError("list-followed-authors", pgCode(error), {
        cause: error,
      });
    }
    return rows.map((row) => String(row.followee_id));
  }
}