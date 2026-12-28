"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { CommentsPanel } from "@/components/CommentsPanel";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { MoreResults } from "@/components/search/MoreResults";
import { SavedSearches } from "@/components/search/SavedSearches";
import type { FoundKind } from "@/lib/search-more";
import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { useSession } from "@/hooks/useSession";
import { usePostActions } from "@/hooks/usePostActions";
import { focusOnMount } from "@/lib/focus-on-mount";
import { AnnonceCard } from "@/components/annonces/AnnonceCard";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useAnnonces } from "@/lib/annonces/client";
import { keyOf, wordOf } from "@/lib/annonces/model";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";
import { movePostScore, usePostGestures } from "@/hooks/usePostGestures";
import { postsByTag, searchPeople, searchPosts, searchTags } from "@/lib/search";
import type { PostWithAuthor, UserLite } from "@/lib/types";
import { HouseArt } from "@/components/flamme/HouseArt";
import { toneFor } from "@/lib/ui/tone";
import { badgeFor, xpOf } from "@/lib/verification";

/**
 * Découverte.
 *
 * Sept onglets, et le choix est délibéré : une recherche qui mélange
 * gens et publications dans une seule liste force à lire le résultat
 * pour deviner ce qu'on a trouvé. Séparés, chacun répond à une question
 * distincte — « qui existe ? », « qu'ont-ils écrit ? », « de quoi
 * parlent-ils ? » — et un résultat vide n'est plus ambigu.
 *
 * On ne propose **pas** de page « Explorer » façon Instagram. Ce n'est pas
 * un réseau d'images : ce qu'un étudiant cherche ici, c'est des gens et
 * des idées, pas du contenu à faire défiler.
 */

type Tab = "people" | "posts" | "annonces" | "tags" | FoundKind;

const TABS: [Tab, string][] = [
  ["people", "Personnes"],
  ["posts", "Posts"],
  ["annonces", "Annonces"],
  ["projects", "Projets"],
  ["places", "Salons"],
  ["code", "Code"],
  ["tags", "Tags"],
];

/**
 * Retarde la frappe.
 *
 * Une recherche à chaque lettre enverrait une requête par caractère, et
 * les réponses arriveraient dans le désordre : un résultat pour « dev »
 * pourrait s'afficher après celui pour « devn ». Le délai laisse les
 * frappes se regrouper, et l'arrivée des résultats reste dans l'ordre.
 */
const DEBOUNCE_MS = 220;

/** Revenir sur un onglet ne redemande pas ce qu'on vient de lire. */
const findPeople = (term: string) => cachedQuery("searchPeople", [term], () => searchPeople(term), 20_000);
const findPosts = (term: string) => cachedQuery("searchPosts", [term], () => searchPosts(term), 20_000);

function SearchScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const { profile } = useSession();

  /** Le hashtag consulté quand on arrive par un lien `#tag` ou `/search?tag=`. */
  const initialTag = params.get("tag") ?? "";
  const [picked, setTab] = useState<Tab>(initialTag ? "posts" : "people");
  /** Le membre a touché un onglet : on ne le change plus à sa place. */
  const [chosen, setChosen] = useState(Boolean(initialTag));
  const [query, setQuery] = useState(params.get("q") ?? "");
  /** Ce qui est réellement cherché : la frappe, moins le délai. */
  const [term, setTerm] = useState("");
  /** Tag affiché à la place d'une recherche, quand on arrive par un lien. */
  const [tag, setTag] = useState(initialTag.replace(/^#/, ""));

  const [people, setPeople] = useState<UserLite[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const [posts, setPosts] = useState<PostWithAuthor[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  /* Sans choix du membre, l’onglet ouvert est celui qui a une réponse. */
  const tab: Tab = chosen || !term ? picked : !peopleLoading && people.length === 0 && posts.length > 0 ? "posts" : "people";
  const [tags, setTags] = useState<{ tag: string; count: number }[] | null>(() => {
    if (typeof window === "undefined") return null;
    return peekCachedQuery<{ tag: string; count: number }[]>("searchTags");
  });
  const [tagsError, setTagsError] = useState<string | null>(null);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);

  /**
   * Numéro de la recherche en cours.
   *
   * Deux réponses peuvent revenir dans le désordre — « dev » avant
   * « devnet » si la première requête traîne. On ignore toute réponse qui
   * n'est pas la plus récente, sinon la liste afficherait un résultat
   * périmé sous la frappe courante.
   */
  const searchSeq = useRef(0);

  const { propsFor } = usePostGestures({
    me: profile?.id,
    posts,
    onScore: (id, delta) => setPosts((prev) => movePostScore(prev, id, delta)),
  });

  const postActions = usePostActions({
    meId: profile?.id,
    onDeleted: () => { invalidateCache("searchPosts"); void search(); },
    onUpdated: () => { invalidateCache("searchPosts"); void search(); },
  });

  // Retard de frappe. Le minuteur est remis à zéro à chaque frappe, donc
  // seule la dernière déclenche la recherche.
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  /**
   * La requête, selon l'onglet.
   *
   * Tout est regroupé ici pour que les trois onglets ne puissent pas
   * diverger sur la condition de recherche — un onglet qui chercherait
   * dans une colonne de plus serait un bug silencieux.
   */
  const search = useCallback(async () => {
    const seq = ++searchSeq.current;

    /* Tant que rien n'est choisi, les gens et les publications se cherchent
       ensemble : on ouvre l'onglet qui a une réponse, au lieu d'annoncer
       « aucun résultat » à côté de publications qui correspondent. */
    if (!chosen && term) {
      setPeopleLoading(true);
      setPostsLoading(true);
      const [who, what] = await Promise.all([findPeople(term), findPosts(term)]);
      if (seq !== searchSeq.current) return;
      setPeople(who.data);
      setPeopleError(who.error);
      setPeopleLoading(false);
      setPosts(what.data);
      setPostsError(what.error);
      setPostsLoading(false);
      return;
    }

    if (picked === "people") {
      if (!term) {
        setPeople([]);
        setPeopleError(null);
        setPeopleLoading(false);
        return;
      }
      setPeopleLoading(true);
      setPeopleError(null);
      const { data, error } = await findPeople(term);
      if (seq !== searchSeq.current) return;
      setPeople(data);
      setPeopleError(error);
      setPeopleLoading(false);
      return;
    }

    if (picked === "posts") {
      // Un hashtag affiché prime la saisie : les deux se contrediraient.
      const byTag = !term && tag.length > 0;
      if (!term && !byTag) {
        setPosts([]);
        setPostsError(null);
        setPostsLoading(false);
        return;
      }
      setPostsLoading(true);
      setPostsError(null);
      const { data, error } = byTag ? await postsByTag(tag) : await findPosts(term);
      if (seq !== searchSeq.current) return;
      setPosts(data);
      setPostsError(error);
      setPostsLoading(false);
    }
    // Les tags ne dépendent pas de la saisie : on les compte une fois.
  }, [picked, term, tag, chosen]);

  useEffect(() => {
    void search();
  }, [search]);

  // Les hashtags les plus utilisés, au chargement et à l'ouverture de
  // l'onglet : c'est la seule chose que la recherche propose sans qu'on
  // ait encore rien tapé.
  const loadTags = useCallback(async () => {
    const cached = peekCachedQuery<{ tag: string; count: number }[]>("searchTags");
    if (!cached) setTags(null);
    setTagsError(null);
    const result = await cachedQuery("searchTags", [], searchTags, 60_000);
    setTags(result.data);
    setTagsError(result.error);
  }, []);

  useEffect(() => {
    void (async () => {
      await loadTags();
    })();
  }, [loadTags, tab]);

  /** Rejouer la recherche en échec — le bouton des états d'erreur. */
  const retry = useCallback(() => {
    if (tab === "tags") void loadTags();
    else void search();
  }, [tab, loadTags, search]);

  /** Ouvrir un hashtag : on bascule sur les posts et on fige le tag. */
  function openTag(next: string) {
    setTag(next);
    setQuery("");
    setTerm("");
    setTab("posts");
    router.replace(`/search?tag=${encodeURIComponent(next)}`, { scroll: false });
  }

  /** Revenir à une recherche libre : le tag lâché, la saisie rouverte. */
  function clearTag() {
    setTag("");
    router.replace("/search", { scroll: false });
  }

  /* Les annonces sont déjà en mémoire : elles se filtrent sur place. */
  const board = useAnnonces(profile?.id);
  const annonces = useMemo(() => {
    const words = term.toLocaleLowerCase("fr").split(/\s+/).filter(Boolean);
    return (board.data?.annonces ?? []).filter((one) => {
      const text = `${one.title} ${one.org} ${one.place} ${one.kind} ${one.stack.map(wordOf).join(" ")} ${one.about}`.toLocaleLowerCase("fr");
      return words.every((word) => text.includes(word));
    });
  }, [board.data, term]);

  const resultCount = useMemo(() => {
    if (tab === "people") return people.length;
    if (tab === "annonces") return annonces.length;
    if (tab === "posts") return posts.length;
    if (tab !== "tags") return 0;
    return tags?.length ?? 0;
  }, [tab, people, posts, tags, annonces]);

  /** La frappe attend encore son minuteur : la recherche n'est pas lancée. */
  const typing = query.trim() !== term;

  // « Chargement » a trois causes : la requête est en vol, ou la frappe
  // n'a pas encore été validée alors qu'un terme existe. On ne montre
  // jamais l'état vide d'un onglet qu'on n'a pas encore cherché.
  const peopleBusy = peopleLoading || (typing && term === "" && query.trim() !== "");
  const postsBusy = postsLoading || (typing && term === "" && query.trim() !== "" && !tag);

  return (
    <AppShell
      title="Recherche"
      path="~/recherche"
      rail={
        <div style={{ display: "grid", gap: 14 }}>
          {people.length + posts.length > 0 && (
            <div className="rcard">
              <h3 className="disp">Ce que tu trouves ici</h3>
              {people.length > 0 && (
                <div className="rline">
                  <span className="t2">développeurs</span>
                  <b className="mono">{people.length}</b>
                </div>
              )}
              {(posts?.length ?? 0) > 0 && (
                <div className="rline">
                  <span className="t2">publications</span>
                  <b className="mono">{posts?.length ?? 0}</b>
                </div>
              )}
            </div>
          )}
          <div className="rcard">
            <h3 className="disp">Écrire la requête</h3>
            <p className="t2" style={{ fontSize: 14, lineHeight: 1.5 }}>
              Un nom, un pseudo, ou un mot de la bio. Le dièse seul dans
              l&apos;onglet Publications filtre sur le tag{" "}
              <b className="mono" style={{ color: "var(--ptx)" }}>
                #{tag || "…"}
              </b>
              .
            </p>
            <ul style={{ display: "grid", gap: 8, marginTop: 12 }}>
              {[
                ["aminata", "un pseudo ou un prénom"],
                ["#python", "toutes les publications d’un tag"],
                ["from sklearn", "un extrait de code"],
              ].map(([q, d]) => (
                <li key={q} style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 8 }} className="meta">
                  <code
                    className="mono"
                    style={{
                      fontSize: 12,
                      padding: "2px 7px",
                      borderRadius: 999,
                      background: "var(--raised)",
                      color: "var(--tx)",
                    }}
                  >
                    {q}
                  </code>
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      }
    >
      <div data-tour="search-input">
        <label className="search" style={{ marginTop: 4 }}>
          <FxIcon name="search" size={20} />
          <input
            type="search"
            value={tag && !query ? tag : query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (tag) clearTag();
            }}
            placeholder="Une personne, une offre, une idée"
            aria-label="Rechercher"
            ref={focusOnMount}
          />
          {(query || tag) && (
            <button
              type="button"
              aria-label="Effacer"
              onClick={() => {
                setQuery("");
                clearTag();
              }}
              className="search-x"
            >
              <FxIcon name="x" size={16} />
            </button>
          )}
        </label>
      </div>

      {tag && (
        <p className="meta" style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 16px 10px" }}>
          <FxIcon name="hash" size={14} />
          publications étiquetées
          <b style={{ color: "var(--ptx)" }}>#{tag}</b>
          <button
            type="button"
            onClick={clearTag}
            style={{ marginLeft: "auto", color: "var(--tx3)", fontSize: 13 }}
          >
            revenir à la recherche
          </button>
        </p>
      )}

      <div
        role="tablist"
        aria-label="Type de résultat"
        data-tour="search-tabs"
        className="tags" data-overflow-ok
        style={{ paddingTop: 2 }}
      >
        <SlideMark on={tab} />
        {TABS.map(([value, label]) => {
          const on = tab === value;
          return (
            <button
              key={value}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => {
                if (value !== "posts" && tag) clearTag();
                setChosen(true);
                setTab(value);
              }}
              className={`chip${on ? " on" : ""}`}
            >
              {label}
              {on && resultCount > 0 && (
                <span className="mono" style={{ fontSize: 12, opacity: 0.8 }}>
                  {resultCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {profile && tab !== "tags" && !tag ? <SavedSearches me={profile.id} term={term} onPick={setQuery} /> : null}
      {tab === "projects" || tab === "places" || tab === "code" ? <MoreResults kind={tab} term={term} /> : null}

      {tab === "people" && peopleBusy && people.length === 0 && (
        <p role="status" className="meta" style={{ padding: "24px 16px" }}>Recherche…</p>
      )}

      {tab === "people" && !peopleBusy && peopleError && (
        <SearchError message={peopleError} onRetry={retry} />
      )}

      {tab === "people" && !peopleBusy && !peopleError && term === "" && (
        <SearchDefaults tags={tags ?? []} onTag={openTag} />
      )}

      {tab === "people" && !peopleBusy && !peopleError && term !== "" && people.length === 0 && (
        <div className="dn-empty" role="status">
          <HouseArt file="loupe" />
          <b>Aucun résultat</b>
          <p>Aucun membre ne correspond à « {term} ».</p>
        </div>
      )}

      {tab === "people" && !peopleError && people.map((u) => (
        <button
          key={u.id}
          type="button"
          onClick={() => router.push(`/u/${u.pseudo}`)}
          className="row"
          style={{ border: 0, background: "none", cursor: "pointer" }}
        >
          <Avatar name={u.prenom} color={u.avatar_color} src={u.avatar_url} handle={u.pseudo} px={44} />
          <span className="mid">
            <span className="l1">
              <b>{u.prenom}</b>
              {u.verified && (
                <VerifiedBadge tier={badgeFor(u, xpOf(u))} size="inline" />
              )}
            </span>
            <span className="l2">
              <span className="tx">
                <span>
                  @{u.pseudo}
                  {u.filiere ? ` · ${u.filiere}` : ""}
                </span>
              </span>
            </span>
          </span>
          <FxIcon name="chev" size={16} />
        </button>
      ))}

      {tab === "posts" && postsBusy && posts.length === 0 && (
        <p className="meta" style={{ padding: "24px 16px" }}>Recherche…</p>
      )}

      {tab === "posts" && !postsBusy && postsError && (
        <SearchError message={postsError} onRetry={retry} />
      )}

      {tab === "posts" && !postsBusy && !postsError && term === "" && !tag && (
        <SearchDefaults tags={tags ?? []} onTag={openTag} />
      )}

      {tab === "posts" && !postsBusy && !postsError && (term !== "" || tag) && posts.length === 0 && (
        <div className="dn-empty" role="status">
          <HouseArt file="loupe" />
          <b>Aucune publication</b>
          <p>{tag ? `Aucune publication ne porte encore #${tag}.` : `Aucune publication ne contient « ${term} ».`}</p>
        </div>
      )}

      {tab === "posts" && !postsError && posts.map((p) => (
        <PostCard
          key={p.id}
          post={p}
          meId={profile?.id ?? null}
          {...propsFor(p.id)}
          onOpenComments={setCommentsFor}
          onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)}
          isMine={postActions.isMine(p)}
          {...postActions.cardProps}
        />
      ))}

      {tab === "annonces" ? (
        !board.data ? <p role="status" className="meta" style={{ padding: "24px 16px" }}>{board.failed ? "Annonces indisponibles. Vérifie ta connexion." : "Recherche…"}</p>
          : annonces.length === 0 ? (
            <div className="dn-empty" role="status">
              <HouseArt file="loupe" />
              <b>Aucune annonce</b>
              <p>{term ? `Aucune offre ni aucun hackathon ne correspond à « ${term} ».` : "Rien n’est publié pour l’instant."}</p>
            </div>
          ) : annonces.map((one) => <AnnonceCard key={`${keyOf(one)}:${one.mine}`} one={one} me={profile?.id ?? null} />)
      ) : null}

      {tab === "tags" && (
        <>
          {tagsError && <SearchError message={tagsError} onRetry={retry} />}

          {!tagsError && tags === null && (
            <p className="meta" style={{ padding: "24px 16px" }}>Comptage des tags…</p>
          )}

          {!tagsError && tags?.length === 0 && (
            <p className="meta" style={{ padding: "24px 16px" }}>
              Aucun hashtag pour l&apos;instant.
            </p>
          )}

          <div className="tg-grid casc">
            {tags?.map((t) => <TagTile key={t.tag} tag={t} onTag={openTag} />)}
          </div>
        </>
      )}

      <PostOwnerTools actions={postActions} />

      <CommentsPanel
        postId={commentsFor}
        open={commentsFor !== null}
        onClose={() => setCommentsFor(null)}
        me={profile?.id ?? null}
        canModerate={posts?.find((p) => p.id === commentsFor)?.author_id === profile?.id}
      />
    </AppShell>
  );
}

/**
 * Recherche en échec.
 *
 * Un échec n'est pas un résultat vide : on le dit, on montre la cause
 * quand le backend la donne, et on propose de rejouer la requête. Sans
 * ce message, une panne se lisait comme « personne ne correspond ».
 */
/**
 * Ce que la recherche propose avant qu'on ait tapé.
 *
 * Les tags actifs de la semaine existent déjà — ils alimentent l'onglet
 * « Tags ». Les montrer ici transforme un champ vide en point d'entrée :
 * un clic vaut mieux qu'une requête à inventer.
 */
function SearchDefaults({
  tags,
  onTag,
}: {
  tags: { tag: string; count: number }[];
  onTag: (tag: string) => void;
}) {
  const top = tags.slice(0, 8);

  return (
    <div style={{ padding: "8px 0 16px" }}>
      <div className="sec-t" style={{ paddingTop: 10 }}>
        <h2 className="disp" style={{ fontSize: 17 }}>Tags actifs</h2>
      </div>
      {top.length === 0 ? (
        <p className="meta" style={{ padding: "0 16px" }}>
          Aucun tag publié cette semaine.
        </p>
      ) : (
        <div className="tg-grid casc">
          {top.map((t) => <TagTile key={t.tag} tag={t} onTag={onTag} />)}
        </div>
      )}
    </div>
  );
}

/** Un tag en aplat : sa couleur, son nom, et combien de publications le portent. */
function TagTile({ tag, onTag }: { tag: { tag: string; count: number }; onTag: (tag: string) => void }) {
  const tone = toneFor(tag.tag);
  return (
    <button
      type="button"
      className="tg"
      style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}
      onClick={() => onTag(tag.tag)}
    >
      <FxIcon name="hash" size={22} />
      <b>{tag.tag}</b>
      <small>{tag.count} publication{tag.count > 1 ? "s" : ""}</small>
    </button>
  );
}

function SearchError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rcard" style={{ margin: "16px", display: "grid", gap: 10 }}>
      <h3 className="disp">Recherche impossible</h3>
      <p className="meta">{message}</p>
      <button type="button" className="btn out" onClick={onRetry} style={{ justifySelf: "start" }}>
        Réessayer
      </button>
    </div>
  );
}

export default function SearchPage() {
  // `useSearchParams` force un rendu dynamique : la page est enveloppée
  // dans un `Suspense` pour que le gabarit statique puisse se construire
  // sans attendre la requête d'URL.
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <SearchScreen />
    </Suspense>
  );
}