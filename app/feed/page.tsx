"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DaTabs } from "@/components/da/DaTabs";
import { natureDe } from "@/lib/ui/nature";
import { destinationActive } from "@/lib/nav";
import { Avatar, EmptyState, Loading, PrimaryButton, Spinner } from "@/components/Avatar";
import { BuildPipeline } from "@/components/BuildPipeline";
import { CodeBlock } from "@/components/CodeBlock";
import { CommentsPanel } from "@/components/CommentsPanel";
/* Les trois ateliers lourds du composeur — GIF, montage photo/video,
   statut — ne servent qu'au moment d'ouvrir leur panneau. Les charger
   avec la page, c'était faire payer des centaines de kilo-octets de JS
   avant même le premier clic : sur mobile, l'écran restait muet pendant
   l'hydratation (les boutons ne répondaient pas). Chargés à la demande,
   le fil devient interactif presque tout de suite. */
const GifPicker = dynamic(() => import("@/components/GifPicker").then((m) => m.GifPicker));
import { Icon, asIconName } from "@/components/Icon";
import { Motion } from "@/components/Motion";
import { LinkPreviewCard } from "@/components/LinkPreviewCard";
import { useMentionSuggest } from "@/components/MentionSuggest";
import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { Sheet } from "@/components/Sheet";
import { groupStoriesByAuthor, StoryRail, StoryViewer } from "@/components/StoryRail";
import { LiveRoom } from "@/components/LiveRoom";
import { fetchLives } from "@/lib/lives";
import type { LiveWithHost } from "@/lib/types";
import { useToast } from "@/components/Toast";
import { FeedHero } from "@/components/ui/FeedHero";
import { FeedProgress } from "@/components/flamme/FeedProgress";
import { LevelCelebration } from "@/components/LevelCelebration";
import { useChallenges } from "@/hooks/useChallenges";
import { useProgress } from "@/hooks/useProgress";
import { useTheme } from "@/hooks/useTheme";
import { FEED_DENSITY_KEY, type FeedDensity } from "@/lib/ui-preferences";
import { FeedRail } from "@/components/da/FeedRail";
import { FlammeRail } from "@/components/flamme/FlammeRail";
import { api, usingDemoData } from "@/lib/api/client";
import { useSession } from "@/hooks/useSession";
const StatusComposer = dynamic(() =>
  import("@/components/StatusComposer").then((m) => m.StatusComposer),
);
const FeedImageEditor = dynamic(() =>
  import("@/components/FeedImageEditor").then((m) => m.FeedImageEditor),
);
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { postPoints } from "@/lib/gamification";
import { uploadMedia } from "@/lib/media";
import {
  deleteStory,
  fetchLiveStories,
  publishStoryGif,
  publishStoryMedia,
  type StoryAudience,
} from "@/lib/stories";
import {
  fetchBookmarkedPostIds,
  toggleBookmark,
} from "@/lib/signets";
import {
  fetchFeedHydrationCached as fetchFeedHydration,
  fetchFeedPageCached as fetchFeedPage,
  fetchLikedPostIds,
  fetchMyReactions,
  fetchMyVoteDirections,
  fetchRepostIds,
  setReaction, toggleLike, toggleRepost, toggleVote, type FeedScope,
  invalidatePostCache,
  fetchFollowSuggestions,
} from "@/lib/social";
import { usePostActions } from "@/hooks/usePostActions";
import {
  fetchProjects,
  fetchProjectsForPosts,
  fetchSeekingProjects,
  linkPostToProject,
} from "@/lib/repo";
import { removeSamplePosts, seedSamplePosts, SAMPLE_MARK } from "@/lib/seed";
import { fetchCommunities, fetchCommunityFeed } from "@/lib/communities";
import type { Community, PostWithAuthor, Project, StoryWithAuthor, UserLite } from "@/lib/types";
import type { Gif } from "@/lib/gifs";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";
import { FeedRepositoryError, type FeedHydration } from "@/modules/feed";
import { LANG_OPTIONS, readDraft, saveDraft } from "@/lib/feed-composer";
import { mergePosts } from "@/lib/feed-posts";
import { domainOf, fetchLinkPreview, firstUrl, normalizeUrl, type LinkPreview } from "@/lib/link-preview";
import { parseVideoUrl } from "@/lib/video-embed";
import { peekCachedQuery } from "@/lib/queryCache";

function triToScope(tri: string | null): FeedScope {
  if (tri === "populaire") return "popular";
  if (tri === "suivis") return "followed";
  if (tri === "recents") return "recent";
  return "all";
}

/**
 * Repli quand le site ne fournit pas d’aperçu : on garde l’adresse et
 * son domaine, sans image ni description inventées. Le message d'erreur
 * promet que le lien reste publiable ; cette fonction tient la promesse.
 */
function linkOnlyPreview(url: string): LinkPreview {
  const site = domainOf(url);
  return { url, title: site, description: "", image: "", site };
}

/**
 * Le casse-tête inverse : un lien **vidéo** dans le texte n'est pas un
 * article dont on pourrait ignorer l'aperçu — c'est le contenu lui-même.
 * Il est donc promu en carte de lien, et le fil le rend en vidéo jouable
 * (composant `VideoEmbedCard`). La règle « un lien dans le texte reste un
 * lien » vaut pour les articles ; une vidéo se regarde, elle ne se
 * visite pas.
 */
function videoLinkPreview(url: string): LinkPreview {
  return { url, title: domainOf(url), description: "", image: "", site: domainOf(url) };
}

/**
 * État des interactions du lecteur pour une page.
 *
 * En production, la session serveur permet une lecture groupée et sûre.
 * En démonstration, il n'y a **pas** de session serveur : la route
 * renvoie l'état neutre, et l'écran croit alors que rien n'a été aimé,
 * republié ou enregistré. On lit donc directement le store local, avec
 * l'identifiant du compte choisi dans le navigateur. C'est ce qui rend
 * le repost stable après un changement d'onglet.
 */
async function hydrateFeed(
  me: string | undefined,
  postIds: string[],
): Promise<FeedHydration | null> {
  if (!me) return null;
  if (!usingDemoData()) return fetchFeedHydration(postIds);

  const [likedPostIds, repostedPostIds, reactions, bookmarkedPostIds, votes] =
    await Promise.all([
      fetchLikedPostIds(me, postIds),
      fetchRepostIds(me, postIds),
      fetchMyReactions(me, postIds),
      fetchBookmarkedPostIds(me, postIds),
      fetchMyVoteDirections(me, postIds),
    ]);

  return { likedPostIds, repostedPostIds, reactions, bookmarkedPostIds, votes };
}

const COMPOSER_TOOL =
  "inline-flex min-h-(--h-tap) cursor-pointer items-center gap-1.5 " +
  "rounded-(--radius-chip) border border-line-3 px-3 text-13 font-medium " +
  "text-chalk-3 transition-colors duration-(--d-fast) " +
  "hover:border-signal hover:text-signal";

/* Un outil enclenché s'inverse : bloc blanc, encre noire. Le fond
   d'accent à 10 % de transparence était la « teinte d'état » typique
   des interfaces générées — elle ne disait rien que la valeur seule
   ne dise mieux. */
const COMPOSER_TOOL_ON = "border-signal bg-signal text-void";

function FeedScreen() {
  const { profile } = useSession();

  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();

  // Une page de fil déjà visitée se peint avant la requête. Le cache est
  // mémoire et ne vit pas côté serveur : au premier chargement complet il
  // est vide, donc l'hydratation reste identique au HTML rendu.
  // Posts arrivés en temps réel, pas encore affichés (§7.3).
  const [pendingNew, setPendingNew] = useState(0);
  /** Le thème courant : deux interfaces, un seul comportement. */
  const [theme] = useTheme();
  const classique = theme === "classique";
  /* Le thème par défaut reprend la structure du prototype validé :
     stories, carte de progression, onglets, puis le fil. */
  const flamme = theme === "flamme";
  const { progress } = useProgress(flamme ? profile : null);
  const challenges = useChallenges(flamme ? profile : null);
  /** Densité de lecture, comme dans l'ancienne interface. */
  const [density, setDensity] = useState<FeedDensity>("comfortable");
  const [densityReady, setDensityReady] = useState(false);

  /* La densité choisie se garde d'une visite à l'autre : c'est un réglage
     de lecture, pas un état de page. */
  useEffect(() => {
    const saved = window.localStorage.getItem(FEED_DENSITY_KEY);
    if (saved === "compact" || saved === "comfortable") setDensity(saved);
    setDensityReady(true);
  }, []);
  useEffect(() => {
    if (densityReady) window.localStorage.setItem(FEED_DENSITY_KEY, density);
  }, [density, densityReady]);
  const [posts, setPosts] = useState<PostWithAuthor[] | null>(() => {
    if (typeof window === "undefined") return null;
    return peekCachedQuery<{ rows: PostWithAuthor[] }>("feedPage")?.rows ?? null;
  });
  const [feedError, setFeedError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  /** Le titre est facultatif : la carte retombe sur la première ligne sinon. */
  const [title, setTitle] = useState<string>(() => readDraft().title);
  const [text, setText] = useState<string>(() => readDraft().text);
  /** Le champ de texte du composeur : la complétion des mentions s'y accroche. */
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const [code, setCode] = useState<string>(() => readDraft().code);
  const [lang, setLang] = useState<string>(() => readDraft().lang);
  const [isCode, setIsCode] = useState<boolean>(() => readDraft().isCode);
  /* Sortie de terminal et diff Git (migration 087) : deux champs réels,
     deux portes réelles. La sortie est recopiée après une exécution, le
     patch est collé ou produit depuis un dépôt. */
  const [output, setOutput] = useState("");
  const [diff, setDiff] = useState("");
  const [diffOpen, setDiffOpen] = useState(false);
  const [outputShown, setOutputShown] = useState(false);
  /** GIF joint à la publication en cours — un lien, pas un fichier. */
  const [gif, setGif] = useState<Gif | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  /** Media (photo/video) joint à la publication — contient l'URL et le type. */
  const [media, setMedia] = useState<{ url: string; kind: "image" | "video" } | null>(null);
  /** Envoi du média en cours : publier maintenant enverrait l'ancien état. */
  const [mediaBusy, setMediaBusy] = useState(false);
  /** Photo choisie, avant recadrage : elle n'est pas encore envoyée. */
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  /** Article joint à la publication — cinq champs recopiés, pas un aperçu live. */
  const [link, setLink] = useState<LinkPreview | null>(null);
  /** Brouillon d'adresse, avant que l'aperçu ne soit lu. */
  const [linkInput, setLinkInput] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  /** Atelier visuel ouvert par-dessus la feuille de publication. */
  /** Texte des calques du statut en cours d'édition. */
  const [storyText, setStoryText] = useState("");
  /* La nature affichée. « toutes » n'est pas un onglet de plus : c'est
     l'absence de filtre, et le carreau qui la commande est le carreau
     choisi, inversé. */
  const [nature, setNature] = useState<"toutes" | "code" | "projet" | "trouvaille" | "texte">(
    "toutes",
  );
  const [busy, setBusy] = useState(false);
  /** Auteur dont on regarde la série de stories. */
  const [storyOpen, setStoryOpen] = useState<string | null>(null);
  /** Les stories vivantes, lues dans la table — pas déduites du fil. */
  const [stories, setStories] = useState<StoryWithAuthor[] | null>(null);
  /** Les salons en direct (migration 110) — le rail « En direct » du feed. */
  const [lives, setLives] = useState<LiveWithHost[] | null>(null);
  const [liveOpen, setLiveOpen] = useState<string | null>(null);
  /** Feuille de publication d'une story. */
  const [openStoryCompose, setOpenStoryCompose] = useState(false);
  const [seeding, setSeeding] = useState(false);
  /** Ids des posts aimés par l'utilisateur courant — lus à part, en une requête. */
  const [likedIds, setLikedIds] = useState<string[]>([]);
  /**
   * La réaction du lecteur sur chaque post, indexée par post.
   *
   * Une seule requête pour tout le fil, comme les likes : une requête
   * par carte aurait fait dépendre le rendu du nombre de publications.
   */
  const [reactions, setReactions] = useState<Record<string, string>>({});
  /** Ids des posts republiés par le lecteur. */
  const [repostedIds, setRepostedIds] = useState<string[]>([]);
  /** Ids des posts enregistrés dans les signets. */
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  /**
   * Le sens du vote du lecteur, par post (migration 111) : 1 = ▲,
   * −1 = ▼. Avant la migration ce dictionnaire reste vide et l'écran
   * retombe sur `likedIds` — le comportement d'avant, intact.
   */
  const [voteDirs, setVoteDirs] = useState<Record<string, 1 | -1>>({});
  /** Post dont on ouvre le fil de commentaires. */
  const [commentsFor, setCommentsFor] = useState<string | null>(null);

  /* Miroirs d'état pour les gestionnaires de carte. Une fonction recréée
     à chaque rendu emporte toutes les cartes avec elle au moindre like :
     `memo` n'isole que des identités stables. Les lectures passent donc
     par des refs (toujours à jour), les écritures par les `setState`
     fonctionnels — et une carte ne re-rend que quand **elle** change. */
  const profileRef = useRef(profile);
  const likedIdsRef = useRef(likedIds);
  const reactionsRef = useRef(reactions);
  const repostedIdsRef = useRef(repostedIds);
  const bookmarkedIdsRef = useRef(bookmarkedIds);
  const voteDirsRef = useRef(voteDirs);
  useEffect(() => {
    /* Les miroirs sont recopiés après le rendu, jamais pendant : une ref
       écrite dans le corps du composant sort du modèle de React
       (`react-hooks/refs`). Les gestionnaires, eux, ne les lisent que dans
       un rappel — donc toujours la valeur du dernier rendu posé. */
    profileRef.current = profile;
    likedIdsRef.current = likedIds;
    reactionsRef.current = reactions;
    repostedIdsRef.current = repostedIds;
    bookmarkedIdsRef.current = bookmarkedIds;
    voteDirsRef.current = voteDirs;
  }, [profile, likedIds, reactions, repostedIds, bookmarkedIds, voteDirs]);
  /**
   * Les commentaires ne s'ancrent à droite que si la place existe vraiment.
   *
   * 1280 px est le seuil calculé, pas un chiffre rond : le panneau de
   * navigation (236 px) et les gouttières laissent alors ~1010 px, soit
   * exactement la colonne de lecture (620) + l'écart (24) + le panneau
   * (320). En dessous, les deux volets se marcheraient dessus et la
   * colonne des posts se comprimerait — c'est précisément ce qu'on ne
   * veut pas. Plus bas, la feuille du bas reste le bon outil.
   */
  const commentsDocked = useMediaQuery("(min-width: 1600px)");

  /** Tags réellement présents dans les publications chargées. */
  const trendingTags = useMemo(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const post of posts ?? []) {
      for (const match of post.text.matchAll(/#([\p{L}\p{N}_-]+)/gu)) {
        const key = match[1].toLocaleLowerCase("fr");
        const current = counts.get(key);
        counts.set(key, {
          tag: current?.tag ?? match[1],
          count: (current?.count ?? 0) + 1,
        });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 6);
  }, [posts]);

  useEffect(() => {
    // L'événement peut porter le mode demandé : le bouton « code » ouvre
    // directement le composeur en mode code (éditeur + console).
    const openComposer = (event: Event) => {
      const kind = (event as CustomEvent<{ kind?: string }>).detail?.kind;
      if (kind === "code") {
        setIsCode(true);
        /* Mise à jour fonctionnelle : l'effet ne doit pas lire `lang` en
           closure, sinon il écraserait un choix fait plus tôt. */
        setLang((current) => current || "Python");
      }
      /* Le bouton « lien » de la barre annonce un lien : la feuille
         l'ouvre donc sur le champ d'adresse, pas sur un texte vide. */
      if (kind === "link") setLinkOpen(true);
      /* Les deux portes nouvelles de la barre rapide : elles ouvrent le
         composeur sur le champ concerné, le terminal parce qu'il recopie
         une exécution, le diff parce qu'il se colle. */
      if (kind === "terminal") {
        setIsCode(true);
        setLang((current) => current || "Python");
        setOutputShown(true);
      }
      if (kind === "diff") setDiffOpen(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_POST_COMPOSER_EVENT, openComposer);

    if (new URLSearchParams(window.location.search).get("compose") === "1") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- action lancée depuis la navigation mobile
      setOpen(true);
      router.replace("/feed");
    }

    return () => window.removeEventListener(OPEN_POST_COMPOSER_EVENT, openComposer);
  }, [router]);

  /**
   * L’onglet vit dans l’URL, pas dans un état parallèle : un lien
   * `/feed?tri=populaire` doit rouvrir exactement la même vue, et le
   * bouton Retour doit revenir à l’onglet précédent.
   */
  const searchParams = useSearchParams();
  const tri = searchParams.get("tri");
  const scopeFromUrl = triToScope(tri);
  /** Portée du fil : tout le monde, les abonnements, ou les communautés. */
  const [scope, setScope] = useState<FeedScope | "communities">(scopeFromUrl);
  /** `created_at` du dernier post affiché — le curseur de la page suivante. */
  const [cursor, setCursor] = useState<string | null>(null);
  /** Reste-t-il des publications en dessous ? */
  const [hasMore, setHasMore] = useState(false);
  /** Le filtre Abonnements est actif mais ne suit personne. */
  const [emptyScope, setEmptyScope] = useState(false);
  /**
   * Génération du fil. Chaque changement de portée l'incrémente : les
   * réponses asynchrones d'une portée (lecture initiale, `loadMore`) qui
   * arrivent après coup sont écartées, pour ne jamais mélanger deux fils
   * différents.
   */
  const genRef = useRef(0);
  const [loadingMore, setLoadingMore] = useState(false);
  /** Projets du lecteur, pour rattacher une publication à l'un d'eux. */
  const [myProjects, setMyProjects] = useState<{ id: string; name: string; emoji: string }[]>([]);
  /** Projet choisi dans la feuille de publication, `null` = aucun. */
  const [projectId, setProjectId] = useState<string | null>(null);
  /** Projet de chaque publication affichée, lu en une requête. */
  const [postProjects, setPostProjects] = useState<Map<string, { id: string; name: string; emoji: string }>>(
    new Map(),
  );

  /**
   * Recharge et remplace l'état — réservé aux actions déclenchées par
   * l'utilisateur.
   *
   * On relit plutôt que d'attendre le canal temps réel : `postgres_changes`
   * suppose que la table est ajoutée à la publication la publication temps réel,
   * ce qui n'est pas acquis sur un projet neuf. Un semis qui n'apparaît pas
   * fait croire à un échec — donc on lit, et le canal ne sert plus qu'à
   * actualiser les autres.
   */
  const refresh = useCallback(async (replace = false) => {
    invalidatePostCache();
    setFeedError(null);
    try {
    // L'onglet Communautés a sa propre lecture : il ne lit que les posts
    // rattachés à une communauté publique ou restreinte, sans pagination.
      if (scope === "communities") {
        const rows = await fetchCommunityFeed();
        setEmptyScope(false);
        setPosts(rows);
        setHasMore(false);
        return;
      }
      const page = await fetchFeedPage({ scope, me: profile?.id });
      setEmptyScope(page.emptyScope);
      // Une fusion garde les pages déjà lues ; un remplacement est requis
      // quand une carte doit **disparaître** (retrait d'un repost dans
      // « Abonnements »). Fusionner laisserait la carte fantôme à l'écran
      // alors que la base ne la rend plus.
      setPosts((prev) => (replace ? page.rows : mergePosts(prev, page.rows)));
      setHasMore(page.more);
    } catch (error) {
      // Une erreur qui n'est pas du dépôt (réseau coupé, réponse illisible)
      // laissait remonter un rejet non géré : le fil restait alors sur son
      // squelette de chargement, sans message ni bouton pour réessayer.
      setFeedError(
        error instanceof FeedRepositoryError
          ? error.message
          : "Le fil n'a pas pu être chargé. Vérifie ta connexion et réessaie.",
      );
    }
  }, [scope, profile]);

  /**
   * Page suivante, par curseur sur `created_at`.
   *
   * On **ajoute** sans remplacer : « charger plus » doit prolonger la
   * lecture, pas la recommencer sous les yeux de quelqu'un qui avait déjà
   *Raises le doigt sur la carte 12.
   */
  async function loadMore() {
    if (scope === "communities" || scope === "popular") return;
    if (!cursor || loadingMore) return;
    const gen = genRef.current;

    setLoadingMore(true);
    setFeedError(null);
    let page;
    try {
      page = await fetchFeedPage({ scope, me: profile?.id, before: cursor });
    } catch (error) {
      setFeedError(
        error instanceof FeedRepositoryError
          ? error.message
          : "La suite du fil n'a pas pu être chargée. Vérifie ta connexion et réessaie.",
      );
      return;
    } finally {
      setLoadingMore(false);
    }
    if (genRef.current !== gen) return;

    setPosts((prev) => (prev === null ? prev : [...prev, ...page.rows]));
    setHasMore(page.more);

    // La page ajoutée est hydratée comme la première : likes, réactions,
    // reposts et signets du lecteur sont lus en une seule requête pour
    // toutes les cartes nouvelles. Sans cette ligne, la page 2 + arriverait
    // sans aucun état d'interaction — comme si on n'avait jamais rien aimé.
    const added = page.rows.map((r) => r.id);
    // Hydratation et projets sont indépendants : les lancer ensemble
    // supprime un aller-retour complet sur « charger plus ».
    const [hydration, projects] = await Promise.all([
      profile ? hydrateFeed(profile.id, added) : Promise.resolve(null),
      fetchProjectsForPosts(added),
    ]);
    if (genRef.current !== gen) return;
    if (hydration) {
      setLikedIds((prev) => [...new Set([...prev, ...hydration.likedPostIds])]);
      setRepostedIds((prev) => [...new Set([...prev, ...hydration.repostedPostIds])]);
      setReactions((prev) => ({ ...prev, ...hydration.reactions }));
      setBookmarkedIds((prev) => [...new Set([...prev, ...hydration.bookmarkedPostIds])]);
      if (hydration.votes) setVoteDirs((prev) => ({ ...prev, ...hydration.votes }));
    }
    setPostProjects((prev) => {
      const next = new Map(prev);
      for (const [postId, p] of projects) {
        next.set(postId, { id: p.id, name: p.name, emoji: p.emoji });
      }
      return next;
    });
    setCursor(
      page.rows.length
        ? page.rows[page.rows.length - 1].feed_at ?? page.rows[page.rows.length - 1].created_at
        : cursor,
    );
  }

  /** Bascule entre « Tout », « Abonnements » et « Communautés ». */
  function setScopeAndReset(next: FeedScope | "communities") {
    setScope(next);
    setPosts(null);
    // Le curseur, le drapeau de fin et l'état « aucune personne suivie » de
    // l'ancienne portée ne décrivent plus rien : sans reset, « charger
    // plus » relirait la suite de l'autre fil à la volée, au mauvais
    // tri, et un scope vide continuerait d'afficher son bandeau.
    setCursor(null);
    setHasMore(false);
    setEmptyScope(false);
    // La génération invalide les réponses en vol de l'ancienne portée :
    // un `loadMore` parti avant le changement ne doit pas garnir le fil
    // du nouveau scope avec les lignes de l'ancien.
    genRef.current += 1;
  }

  /* L’URL est la source : un clic sur un onglet, un lien partagé ou le
     bouton Retour passent tous par le même chemin. La comparaison évite
     de remettre le fil à zéro quand le rendu ne change pas de portée. */
  useEffect(() => {
    if (scopeFromUrl !== scope) setScopeAndReset(scopeFromUrl);
  }, [scopeFromUrl, scope]);

  /**
   * Modification et suppression.
   *
   * Après une suppression, le fil est **relu** plutôt que filtré
   * localement : le serveur a aussi fait tomber les commentaires et les
   * likes, et les compteurs du reste du fil doivent refléter cet état.
   * Après une modification, en revanche, on ne touche qu'à la ligne
   * concernée : le post garde sa place, son ordre, et les compteurs de ses
   * voisins ne scintillent pas sous les yeux du lecteur.
   */
  const postActions = usePostActions({
    meId: profile?.id,
    onDeleted: (postId) => {
      // Le post retiré s'efface tout de suite ; le reste du fil se relit
      // pour que les compteurs des autres cartes reflètent ce qui est
      // parti (le serveur supprime aussi commentaires et likes).
      setPosts((prev) => (prev === null ? prev : prev.filter((p) => p.id !== postId)));
      void refresh();
    },
    onUpdated: (postId, text) =>
      setPosts((prev) =>
        prev === null ? prev : prev.map((p) => (p.id === postId ? { ...p, text } : p)),
      ),
  });

  // Le composeur se sauvegarde après une courte pause de frappe, pas à
 // chaque touche : une écriture synchrone dans `localStorage` au milieu
 // d'un mot se sent sur téléphone. Le délai est assez court pour qu'une
 // fermeture accidentelle ne perde rien de perceptible, et le nettoyage
 // annule l'écriture en attente quand la frappe reprend. `resetSheet`
 // remet tout à vide : l'effet écrit alors un brouillon vide, c'est-à-dire
 // qu'il efface le précédent.
 useEffect(() => {
 const timer = window.setTimeout(() => {
 saveDraft({ title, text, code, lang, isCode });
 }, 220);
 return () => window.clearTimeout(timer);
 }, [title, text, code, lang, isCode]);

  const draftRestored = useRef<boolean | null>(null);
  if (draftRestored.current === null) {
    const d = readDraft();
    draftRestored.current = Boolean(d.title.trim() || d.text.trim() || d.code.trim());
  }

  // Compléter `@pseudo` pendant la frappe : la liste ne s'ouvre que sur un
  // `@`, et `handleKeyDown` a la priorité sur le reste du champ.
  const mention = useMentionSuggest({
    inputRef: composerRef,
    value: text,
    onChange: setText,
    enabled: open,
  });
  const announcedDraft = useRef(false);
  useEffect(() => {
    if (announcedDraft.current) return;
    announcedDraft.current = true;
    if (draftRestored.current) toast("Brouillon restauré");
  }, [toast]);

  // Les projets du lecteur sont lus une fois, au montage : le sélecteur
  // de la feuille de publication en a besoin, et le profil public les
  // affiche séparément.
  useEffect(() => {
    if (!profile) return;

    let alive = true;
    void fetchProjects(profile.id).then((rows) => {
      if (alive) setMyProjects(rows.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji })));
    });

    return () => {
      alive = false;
    };
  }, [profile]);

  useEffect(() => {
    let alive = true;
    const gen = genRef.current;

    // Vider le fil **après** le rendu, via la mise à jour asynchrone :
    // `setPosts(null)` au corps de l'effet faisait double rendu à chaque
    // changement de portée (« cascading render » signalé par le linter).
    // La lecture asynchrone remplace naturellement les anciens posts —
    // aucun état intermédiaire vide à figer par un second rendu.
    // `rowsFor` isole la seule différence entre les portées : la source.
    // L'onglet Communautés ne lit que les posts rattachés à une communauté
    // publique ou restreinte, sans pagination ; les autres portées lisent
    // `fetchFeedPage` avec son curseur. L'hydratation qui suit est commune.
    const rowsFor = async (): Promise<PostWithAuthor[] | null> => {
      if (scope === "communities") {
        const rows = await fetchCommunityFeed();
        if (!alive || genRef.current !== gen) return null;
        setEmptyScope(false);
        setHasMore(false);
        setCursor(null);
        return rows;
      }
      const page = await fetchFeedPage({ scope, me: profile?.id });
      if (!alive || genRef.current !== gen) return null;
      setEmptyScope(page.emptyScope);
      setHasMore(page.more);
              setCursor(
          page.rows.length
            ? page.rows[page.rows.length - 1].feed_at ?? page.rows[page.rows.length - 1].created_at
            : null,
        );
      return page.rows;
    };

    rowsFor().then(async (rows) => {
      if (!alive || genRef.current !== gen || !rows) return;
      setPosts(rows);
      // Les likes de l'utilisateur courant sont lus dans la foulée, en une
      // seule requête pour tout le fil. Le champ `liked_by` du post ne peut
      // plus servir : le like est une ligne dans `post_likes`, et il
      // appartient à celui qui regarde, pas au post.
      // Les likes/reposts/réactions/signets et les projets sont deux
      // lectures indépendantes : les mener en parallèle évite d'additionner
      // leurs latences au premier affichage du fil.
      const [hydration, projects] = await Promise.all([
        profile ? hydrateFeed(profile.id, rows.map((r) => r.id)) : Promise.resolve(null),
        fetchProjectsForPosts(rows.map((r) => r.id)),
      ]);
      if (!alive || genRef.current !== gen) return;
      if (hydration) {
        setLikedIds(hydration.likedPostIds);
        setRepostedIds(hydration.repostedPostIds);
        setReactions(hydration.reactions);
        setBookmarkedIds(hydration.bookmarkedPostIds);
        setVoteDirs(hydration.votes ?? {});
      }
      setPostProjects(
        new Map(
          [...projects].map(([postId, p]) => [
            postId,
            { id: p.id, name: p.name, emoji: p.emoji },
          ]),
        ),
      );
    }).catch((error: unknown) => {
      if (!alive || genRef.current !== gen) return;
      setFeedError(
        error instanceof FeedRepositoryError
          ? error.message
          : "Le fil n'a pas pu être chargé. Vérifie ta connexion et réessaie.",
      );
    });
    return () => {
      alive = false;
    };
  }, [scope, profile]);

  // Temps réel : nouveaux posts + mises à jour (likes)
  useEffect(() => {
    const channel = api
      .channel("feed")
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "posts" },
        () => {
          // Le temps réel n'annonce un post que s'il appartient à la
          // portée active : sous « Abonnements », un post d'un inconnu
          // n'a rien à faire dans le fil — l'afficher contredirait le
          // filtre que le lecteur vient de poser.
          if (scope !== "all") return;
          // Jamais d'insertion sous les yeux (§7.3) : on compte, et le
          // lecteur charge quand il le décide, par le bouton « N nouveaux posts ».
          setPendingNew((n) => n + 1);
        })
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "posts" },
        ({ new: p }: { new: Partial<PostWithAuthor> }) => {
          setPosts((prev) =>
            prev?.map((x: PostWithAuthor) =>
              x.id === p.id ? { ...x, ...p } : x) ?? null,
          );
        })
      .subscribe();

    return () => {
      // `removeChannel` ferme et retire le canal : `unsubscribe` seul le
      // laisse dans le client, et le prochain `channel("feed")` renverrait
      // l'instance déjà abonnée — `.on()` lèverait alors.
      void api.removeChannel(channel);
    };
  }, [scope, refresh]);

  /**
   * Les stories.
   *
   * Elles ne sont **pas** déduites du fil : une story est une ligne de
   * `stories` (migration 018), avec sa propre échéance. On la lit ici en
   * une requête, ce qui garantit qu'une story publiée apparaît sans
   * qu'une publication en crée une par accident — les deux objets sont
   * distincts, et c'est le sens de la migration.
   */
  const refreshStories = useCallback(async () => {
    const [s, l] = await Promise.all([fetchLiveStories(), fetchLives()]);
    setStories(s);
    setLives(l);
  }, []);

  /* Les strates epinglees du fil (carte de niveau, barre des sections,
     * barre d'ecriture) s'empilent sous l'en-tete de coque. Leurs
     * decalages dependent du contenu (la carte de niveau change de
     * hauteur avec la progression) : on les mesure au lieu de les
     * deviner, et on les pose en variables que le CSS lit. */
  useLayoutEffect(() => {
    if (!flamme) return;
    const root = document.querySelector<HTMLElement>(".dn");
    const carte = document.querySelector<HTMLElement>(".dn .fl-prog");
    const tabs = document.querySelector<HTMLElement>(".dn .da-tabs");
    if (!root || !carte || !tabs) return;

    /* Le haut épinglé ne doit pas manger l'écran au défilement : dès que
       le fil bouge, la carte de niveau se replie en une fine barre
       (niveau, barre XP, série) — les défis et le classement se
       relisent sur /profile. Le repli se lève au retour en haut. */
    const scroller = root.querySelector<HTMLElement>(".screen");
    const poserRepli = () => {
      const y = scroller?.scrollTop ?? window.scrollY;
      root.classList.toggle("dn-pin-compact", y > 24);
    };
    poserRepli();
    scroller?.addEventListener("scroll", poserRepli, { passive: true });

    const mesurer = () => {
      const hautHdr = 56;
      const hCarte = carte.getBoundingClientRect().height;
      const hTabs = tabs.getBoundingClientRect().height;
      root.style.setProperty("--dn-pin-tabs", `${hautHdr + hCarte}px`);
      root.style.setProperty("--dn-pin-compose", `${hautHdr + hCarte + hTabs}px`);
    };
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(carte);
    ro.observe(tabs);
    return () => {
      ro.disconnect();
      scroller?.removeEventListener("scroll", poserRepli);
    };
  }, [flamme, progress]);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const [rows, l] = await Promise.all([fetchLiveStories(), fetchLives()]);
      if (!alive) return;
      setStories(rows);
      setLives(l);
    };
    void refresh();

    // Les stories vivent 24 h : elles doivent apparaître et disparaître
    // sans recharger le fil. Le polling est suspendu en arrière-plan par
    // LocalChannel et la visibilité déclenche une revalidation immédiate.
    const channel = api
      .channel("feed-stories")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "stories" }, () => void refresh())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "stories" }, () => void refresh())
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "stories" }, () => void refresh())
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
      void api.removeChannel(channel);
    };
  }, []);

  // Ouverture directe depuis un lien partagé : /feed?story=<auteur>.
  // Lien court, lisible, et le lecteur sait lequel ouvrir sans état
  // supplémentaire à synchroniser entre deux pages.
  useEffect(() => {
    const author = new URLSearchParams(window.location.search).get("story");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lu avant le premier paint (lien partagé), sinon un flash place l'écran sur la story
    if (author) setStoryOpen(author);
  }, []);

  /** Les stories de l'auteur ouvert, en ordre chronologique de lecture. */
  const openStories = useMemo(
    () =>
      storyOpen
        ? (groupStoriesByAuthor(stories ?? []).find((g) => g.authorId === storyOpen)?.items ?? [])
        : [],
    [stories, storyOpen],
  );

  /**
   * Le compte possède-t-il des exemples ?
   *
   * On le déduit du fil déjà chargé plutôt que d'une requête dédiée : le
   * marqueur est dans le texte, la réponse ne peut donc pas diverger de ce
   * qu'on affiche, et on économise un aller-retour sur chaque page.
   */
  const hasSamples = useMemo(
    () =>
      Boolean(profile?.id) &&
      (posts ?? []).some(
        (p) => p.author_id === profile?.id && p.text.startsWith(SAMPLE_MARK),
      ),
    [posts, profile?.id],
  );

  /**
   * Publie le jeu d'exemple.
   *
   * Sur un backend neuf, le fil est vide et rien ne se passe — on ne peut
   * ni juger l'application, ni voir sa propre progression. Cette action
   * écrit de vraies lignes, autorisées par la RLS (elles appartiennent au
   * compte courant), et se supprime d'un clic.
   */
  async function seed() {
    if (!profile) return;
    setSeeding(true);
    try {
      const n = await seedSamplePosts(profile);
      await refresh();
      toast(`${n} publications d'exemple ajoutées`);
    } catch (e) {
      toast(`Échec : ${e instanceof Error ? e.message : "inconnu"}`, "err");
    } finally {
      setSeeding(false);
    }
  }

  async function unseed() {
    if (!profile) return;
    setSeeding(true);
    try {
      const n = await removeSamplePosts(profile);
      await refresh();
      toast(`${n} publication(s) retirée(s)`);
    } catch (e) {
      toast(`Échec : ${e instanceof Error ? e.message : "inconnu"}`, "err");
    } finally {
      setSeeding(false);
    }
  }

  function resetSheet() {
    setOpen(false);
    setTitle("");
    setText("");
    setCode("");
    setLang("");
    setIsCode(false);
    setOutput("");
    setDiff("");
    setDiffOpen(false);
    setGif(null);
    setMedia(null);
    setMediaBusy(false);
    setLink(null);
    setLinkInput("");
    setLinkBusy(false);
    setLinkOpen(false);
    setLinkError(null);
    // Le projet choisi ne survit pas à la publication : le rattachement
    // est une décision par publication, pas une préférence. Le garder
    // ferait rattacher par automatisme des publications sans rapport.
    setProjectId(null);
  }

  /** Publie le dessin de l'atelier comme statut de 24 h. */
  async function publishStoryFromStudio(file: File, audience: StoryAudience) {
    const { id, error } = await publishStoryMedia(storyText, file, profile?.id, audience);
    if (error || !id) return toast(error ?? "Publication du statut impossible", "err");
    setStoryText("");
    await refreshStories();
    toast("Statut publié · 24 h");
  }

  /**
   * Lit l'aperçu d'un article, puis le garde dans le brouillon.
   *
   * Un échec n'est **pas** un blocage : on peut toujours publier le lien
   * nu. L'aperçu est un enrichissement, pas une condition de publication —
   * un site qui refuse les robots ne doit pas empêcher de partager une
   * adresse.
   */
  async function previewLink(raw: string) {
    const candidate = normalizeUrl(raw) ?? firstUrl(raw) ?? firstUrl(text);
    if (!candidate) {
      setLinkOpen(true);
      setLinkError("Colle une adresse valide (https://…)");
      return;
    }

    setLinkOpen(true);
    setLinkBusy(true);
    setLinkError(null);
    const { preview, error } = await fetchLinkPreview(candidate);
    setLinkBusy(false);

    if (!preview) {
      setLinkError(error);
      return;
    }

    setLink(preview);
    setLinkInput(preview.url);
    setLinkOpen(false);
  }

  /** Le GIF reste un lien : son animation survit, contrairement à un export. */
  async function publishStoryGifFromStudio(url: string, audience: StoryAudience) {
    const { id, error } = await publishStoryGif(storyText, url, profile?.id, audience);
    if (error || !id) return toast(error ?? "Publication du statut impossible", "err");
    setStoryText("");
    await refreshStories();
    toast("Statut publié · 24 h");
  }

  /**
   * Le fil héberge des photos — pas des fichiers vidéo.
   *
   * Décision produit : une vidéo arrive par son lien (YouTube, TikTok,
   * Vimeo…) et s'ouvre dans le lecteur interne (VideoLightbox). C'est le
   * même résultat pour qui regarde, sans stocker ni transcoder de vidéo —
   * un choix de coût et de simplicité assumé, pas une lacune.
   */
  async function attachMedia(file: File) {
    if (file.type.startsWith("video/")) {
      toast("Les vidéos se partagent par lien : collez l’adresse de la vidéo dans le texte du post.", "err");
      return;
    }
    setMediaBusy(true);
    try {
      const result = await uploadMedia(file);
      if (!result.ok) {
        toast(result.error, "err");
        return;
      }
      if (result.media.kind !== "image" && result.media.kind !== "video") {
        toast("Ce format n’est pas pris en charge.", "err");
        return;
      }
      setMedia({ url: result.media.url, kind: result.media.kind });
    } finally {
      setMediaBusy(false);
    }
  }

  async function publish() {
    if (!profile) return;
    const body = text.trim();
    const titleText = title.trim();
    // L'adresse du panneau compte même si l'aperçu a échoué : c'est un
    // choix explicite. Une adresse simplement écrite dans le texte, elle,
    // reste un lien cliquable et ne devient jamais une carte.
    const typedUrl = normalizeUrl(linkInput) ?? firstUrl(linkInput);
    if (!titleText && !body && !gif && !media && !link && !typedUrl) {
      return toast("Écris un titre, un texte, ou choisis un GIF, une photo ou un lien", "err");
    }
    if (mediaBusy) return toast("Le média est encore en cours d’envoi", "err");

    // Une adresse dans le texte reste un lien cliquable : elle ne déclenche
    // aucun aperçu. Le bloc de lien ne vient que du panneau « Aperçu d'un
    // lien », que l'utilisateur ouvre lui-même. Sans cette règle, chaque
    // lien collé se transformait en carte à l'insu de l'auteur.
    //
    // Seule exception, et elle est de contenu : un lien **vidéo** collé
    // dans le texte devient la vidéo jouable dans le fil.
    setBusy(true);

    const textUrl = firstUrl(body) ?? firstUrl(`${titleText}`);
    const typedVideo =
      !link && !typedUrl && textUrl ? parseVideoUrl(textUrl) : null;
    const article =
      link ?? (typedUrl ? linkOnlyPreview(typedUrl) : typedVideo ? videoLinkPreview(textUrl!) : null);

    // On relit la ligne insérée : il faut son identifiant pour la
    // rattacher à un projet. Une publication sans projet reste possible —
    // le rattachement est une information, pas une obligation.
    const { data: created, error } = await api
      .from("posts")
      .insert({
        author_id: profile.id,
        // Un titre vide reste vide : la carte lit la première ligne du
        // texte quand il n'y en a pas, comme avant la migration 088.
        title: titleText,
        // Aucune donnée d'auteur n'est recopiée ici : `author:users(...)`
        // est la seule source de vérité. Les colonnes correspondantes
        // restent en base avec leur valeur par défaut, mais plus rien ne
        // les lit — un nom affiché ne peut plus être périmé.
        text: body,
        has_code: isCode && code.trim().length > 0,
        code: isCode ? code.trim() : "",
        lang: isCode ? lang : "",
        output: output.trim(),
        diff: diff.trim(),
        // Le GIF est un lien filtré côté serveur à la recherche, et
        // re-vérifié par la contrainte `posts_gif_url_https` en base.
        gif_url: gif?.url ?? "",
        gif_alt: gif?.alt ?? "",
        // Media (photo/video) — stocké tel quel, le serveur appliquera
        // sa propre transformation (redimension, format MP4 pour vidéo).
        media_url: media?.url ?? "",
        media_type: media?.kind ?? "",
        // Le lien partagé (migration 082). Cinq champs recopiés : le fil
        // ne contacte jamais un site tiers en affichant un aperçu.
        link_url: article?.url ?? "",
        link_title: article?.title ?? "",
        link_description: article?.description ?? "",
        link_image: article?.image ?? "",
        link_site: article?.site ?? "",
      })
      .select("id")
      .single();

    setBusy(false);
    if (error) return toast(`Erreur : ${error.message}`, "err");

    const postId = (created as { id: string } | null)?.id;
    if (postId && projectId) {
      const { error: linkError } = await linkPostToProject(postId, projectId);
      // Le post existe déjà : un rattachement raté ne doit pas faire
      // croire que la publication a échoué. On le dit, on ne bloque rien.
      if (linkError) toast("Publié, mais le projet n'a pas pu être lié.", "err");
    }

    /* Le pipeline de build doit être lisible, pas flashé : la livraison
       est retenue 900 ms minimum — `Promise.all` prend le plus long des
       deux, et la publication réelle n'attend personne. */
    await Promise.all([
      Promise.resolve(),
      new Promise((resolve) => setTimeout(resolve, 900)),
    ]);

    resetSheet();
    // On relit après la publication : le post publié doit apparaître **en
    // tête** tout de suite, même quand le canal temps réel n'est pas en
    // place (table absente de la publication temps réel sur un projet neuf) ou
    // quand la portée Abonnements ne le laisserait pas passer.
    void refresh();
    // Le score est annoncé au moment où il est gagné : c'est le seul
    // moment où un chiffre de progression a une valeur d'information.
    const gained = postPoints(isCode && code.trim().length > 0);
    toast(`Publié · +${gained} pts`);
  }

  /**
   * Like / unlike.
   *
   * Le compteur affiché est optimiste : il bouge tout de suite, puis on
   * recharge si l'écriture échoue. Sur réseau local ou en 4G, attendre
   * l'aller-retour avant de voir le cœur se remplir fait croire à un
   * clic raté. En cas d'erreur on **revient en arrière** — un compteur
   * qui reste menti ne vaut pas mieux qu'un délai de 300 ms.
   */
  const onToggleLike = useCallback(async (id: string) => {
    const profile = profileRef.current;
    if (!profile) return;

    const wasLiked = likedIdsRef.current.includes(id);
    setLikedIds((prev) =>
      wasLiked ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setPosts((prev) =>
      prev?.map((p) =>
        p.id === id ? { ...p, likes: Math.max(0, (p.likes ?? 0) + (wasLiked ? -1 : 1)) } : p,
      ) ?? null,
    );

    const { liked, error } = await toggleLike(id, profile.id, wasLiked);
    if (error) {
      // Retour arrière : l'interface ne doit jamais afficher un état
      // que la base n'a pas enregistré.
      setLikedIds((prev) =>
        wasLiked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
      );
      setPosts((prev) =>
        prev?.map((p) =>
          p.id === id
            ? { ...p, likes: Math.max(0, (p.likes ?? 0) + (wasLiked ? 1 : -1)) }
            : p,
        ) ?? null,
      );
      toast("Action impossible", "err");
      return;
    }

    // On se fie au retour de la base plutôt qu'à notre prévision, et on
    // relit le compteur réel : le déclencheur fait foi.
    setLikedIds((prev) =>
      liked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );
    setVoteDirs((prev) => {
      const next = { ...prev };
      if (liked) next[id] = 1;
      else delete next[id];
      return next;
    });
    void refresh();
  }, [toast, refresh]);

  /**
   * Le vote a deux sens de la maquette : ▲ +1, ▼ −1, mutuellement
   * exclusifs. Recliquer sur son propre sens retire le vote.
   *
   * L'optimiste reflète le score : ▲ ajoute +1, ▼ retranche 1, et
   * basculer d'un sens a l'autre déplace de 2. En cas d'erreur on
   * revient en arrière, comme pour le like.
   */
  const onToggleVote = useCallback(
    async (id: string, direction: 1 | -1) => {
      const profile = profileRef.current;
      if (!profile) return;

      const current = voteDirsRef.current[id] ?? (likedIdsRef.current.includes(id) ? 1 : null);
      const wanted: 1 | -1 | null = current === direction ? null : direction;

      const delta =
        wanted === null
          ? -(current ?? 0)
          : current === null
            ? wanted
            : current === 1
              ? wanted - 1
              : wanted + 1;

      setVoteDirs((prev) => {
        const next = { ...prev };
        if (wanted === null) delete next[id];
        else next[id] = wanted;
        return next;
      });
      setLikedIds((prev) =>
        wanted === 1 ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
      );
      setPosts((prev) =>
        prev?.map((p) => (p.id === id ? { ...p, likes: (p.likes ?? 0) + delta } : p)) ?? null,
      );

      const { direction: result, error } = await toggleVote(id, profile.id, direction, current);
      if (error) {
        setVoteDirs((prev) => {
          const next = { ...prev };
          if (current === null) delete next[id];
          else next[id] = current;
          return next;
        });
        setLikedIds((prev) =>
          current === 1 ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
        );
        setPosts((prev) =>
          prev?.map((p) => (p.id === id ? { ...p, likes: (p.likes ?? 0) - delta } : p)) ?? null,
        );
        toast(error.includes("hors-ligne") ? error : "Vote impossible", "err");
        return;
      }

      setVoteDirs((prev) => {
        const next = { ...prev };
        if (result === null) delete next[id];
        else if (result === 1 || result === -1) next[id] = result;
        return next;
      });
      setLikedIds((prev) =>
        result === 1 ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
      );
      void refresh();
    },
    [toast, refresh],
  );

  /**
   * Réaction : on pose, on remplace ou on retire.
   *
   * Comme le like, l'écriture est optimiste et revient en arrière si la
   * base refuse. Le compteur, lui, n'est pas deviné : il se relit sur la
   * publication après coup, parce que c'est le déclencheur qui fait foi.
   */
  const onReact = useCallback(async (id: string, emoji: string | null) => {
    const profile = profileRef.current;
    if (!profile) return;

    const before = reactionsRef.current[id] ?? null;
    setReactions((prev) => {
      const next = { ...prev };
      if (emoji) next[id] = emoji;
      else delete next[id];
      return next;
    });

    const { error } = await setReaction(id, profile.id, emoji);
    if (error) {
      setReactions((prev) => {
        const next = { ...prev };
        if (before) next[id] = before;
        else delete next[id];
        return next;
      });
      toast("Réaction impossible", "err");
      // « Retirer puis poser » n'est pas atomique : si la pose a échoué
      // après le retrait, la base n'a plus de réaction alors que l'écran
      // en affiche encore une. On se resynchronise sur la vérité.
      void refresh();
      return;
    }

    void refresh();
  }, [toast, refresh]);

  /** Repost : le post rejoint le fil du lecteur, source conservée. */
  const onRepost = useCallback(async (id: string) => {
    const profile = profileRef.current;
    if (!profile) return;

    const wasReposted = repostedIdsRef.current.includes(id);
    setRepostedIds((prev) =>
      wasReposted ? prev.filter((x) => x !== id) : [...prev, id],
    );

    const { reposted, error, repostId } = await toggleRepost(id, profile.id);
    if (error) {
      setRepostedIds((prev) =>
        wasReposted ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
      );
      toast("Repub impossible", "err");
      return;
    }

    // La publication de reprise est une carte à part entière : elle doit
    // porter l'état « republié » elle aussi, sinon son bouton mentirait
    // jusqu'au prochain rechargement.
    setRepostedIds((prev) => {
      const next = new Set(prev);
      if (reposted) {
        next.add(id);
        if (repostId) next.add(repostId);
      } else {
        next.delete(id);
        if (repostId) next.delete(repostId);
      }
      return [...next];
    });
    toast(reposted ? "Republié dans ton fil" : "Republié retiré");
    /*
     * On remplace, on ne fusionne pas. Le fil relu place la reprise en
     * tête — c'est tout le geste — alors qu'une fusion garderait l'ordre
     * précédent et laisserait la carte à sa place d'origine. Le
     * remplacement fait aussi disparaître une carte retirée dans
     * « Abonnements ».
     */
    void refresh(true);
  }, [toast, refresh]);

  /**
   * Signet : garder une publication pour soi.
   *
   * Aucun toast de confirmation ici, contrairement au repost : le
   * bouton se remplit et s'éclate, et c'est déjà une confirmation
   * visible sur la carte elle-même. Un second signal — un bandeau —
   * dirait deux fois la même chose, et le lecteur commence à ignorer
   * le premier des deux.
   */
  const onBookmark = useCallback(async (id: string) => {
    const profile = profileRef.current;
    if (!profile) return;

    const was = bookmarkedIdsRef.current.includes(id);
    setBookmarkedIds((prev) =>
      was ? prev.filter((x) => x !== id) : [...prev, id],
    );

    const { bookmarked, error } = await toggleBookmark(id, profile.id, was);
    if (error) {
      setBookmarkedIds((prev) =>
        was ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
      );
      toast("Enregistrement impossible", "err");
      return;
    }

    setBookmarkedIds((prev) =>
      bookmarked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );
  }, [toast]);

  /**
   * « Pas intéressé » retire la carte sans toucher à l'auteur.
   *
   * On attend la réponse avant de retirer : le filtre est en base, et une
   * carte qui disparaît puis revient au rechargement serait pire qu'un
   * échec explicite. L'appel est idempotent côté serveur.
   */
  const onHide = useCallback(async (post: PostWithAuthor) => {
    const response = await fetch("/api/feed/hide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId: post.id }),
    }).catch(() => null);

    if (!response?.ok) {
      toast("Masquage impossible", "err");
      return;
    }

    setPosts((prev) => prev?.filter((row) => row.id !== post.id) ?? prev);
    toast("Publication masquée du fil", "ok");
  }, [toast]);

  /* Trois dernières identités à figer : ouvrir un profil, un projet, ou
     relire le fil après une citation — des flèches inline ici referaient
     vivre toutes les cartes à chaque rendu. */
  const onQuoted = useCallback(() => {
    void refresh();
  }, [refresh]);
  const onOpenProfile = useCallback(
    (pseudo: string) => {
      void router.push(`/u/${pseudo}`);
    },
    [router],
  );
  const onOpenProject = useCallback(
    (projectId: string) => {
      void router.push(`/projects/${projectId}`);
    },
    [router],
  );

  /**
   * Partager une publication, c'est partager **son adresse**, pas
   * « le fil, à la page trois ».
   *
   * `/feed#${id}` ouvrait un fil qui a changé de contenu depuis : le
   * lien ne promettait rien de vérifiable. Depuis que `/post/[id]`
   * existe, c'est un lien permanent — le seul qu'on peut coller dans
   * une discussion sans s'exposer à avoir raison par hasard.
   */
  // Partage géré par PostShareButton (fenêtre de sélection d'app)

  // Un auteur par personne, calculé une seule fois par changement de stories.
  const contributors = useMemo(() => groupStoriesByAuthor(stories ?? []), [stories]);

  /** La liste du rail est stable : taper dans le composeur ne doit pas
     recalculer les bâtisseurs ni faire re-rendre le panneau entier. */
  const buildersRail = useMemo(
    () =>
      contributors.map((c) => ({
        authorId: c.authorId,
        author: c.author,
        count: c.items.length,
      })),
    [contributors],
  );

  /* Une seule règle pour nommer une nature, appliquée à la carte, au
     panneau et au filtre. Écrite trois fois, elle divergerait trois fois. */
  /* La règle des natures est une seule fois écrite : `natureDe`, dans
     `lib/ui/nature.ts`. */


  const compteNature = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of posts ?? []) {
      const n = natureDe(p, Boolean(postProjects.get(p.id)));
      c[n] = (c[n] || 0) + 1;
    }
    return c;
  }, [posts]);

  const dansLaNature = useMemo(
    () => (posts ?? []).filter((p) => nature === "toutes" || natureDe(p, Boolean(postProjects.get(p.id))) === nature),
    [posts, nature],
  );

  /**
   * Jours actifs du lecteur, pour la grille « Contributions » du rail
   * droit. Une seule requête, un seul champ : la grille ne dit rien de
   * plus que les dates de publication — tout compteur vient de la base.
   */
  const [activeDays, setActiveDays] = useState<string[]>([]);
  /* La nature dominante de chaque jour actif, pour que la grille parle la
     langue des quatre natures au lieu d'une échelle de gris : le dépôt est
     du code, le lien une trouvaille, le projet un projet, le reste du
     texte. Même règle que sur la carte, prise à la même source. */
  const [natures, setNatures] = useState<Record<string, string>>({});

  /**
   * Le bas du panneau droit : des portes, pas de la décoration.
   *
   * Trois lectures indépendantes en un aller-retour — des personnes à
   * suivre, des cercles ouverts, des ateliers qui recrutent. Elles ne
   * bloquent jamais le fil : si le rail échoue, la colonne garde sa
   * lecture et le panneau se tait, plutôt que d’afficher des lignes
   * vides qui ressembleraient à un chargement éternel.
   */
  const [rail, setRail] = useState<{
    suggestions: UserLite[];
    cercles: Community[];
    ateliers: Project[];
  }>({ suggestions: [], cercles: [], ateliers: [] });
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [suggestions, cercles, ateliers] = await Promise.all([
          profile?.id ? fetchFollowSuggestions(profile.id, 5) : Promise.resolve([] as UserLite[]),
          fetchCommunities(),
          fetchSeekingProjects(3),
        ]);
        if (!alive) return;
        setRail({
          suggestions,
          cercles: cercles.filter((c) => c.visibility !== "private").slice(0, 4),
          ateliers,
        });
      } catch {
        /* Le panneau se tait : aucune porte inventée, aucune fausse liste. */
      }
    })();
    return () => {
      alive = false;
    };
  }, [profile?.id]);
  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    (async () => {
      try {
        const result = await api
          .from("posts")
          .select("id, created_at, has_code, code, diff, output, link_url")
          .eq("author_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(400);
        if (!alive) return;
        const rows = (result.data ?? []) as {
          id: string;
          created_at: string;
          has_code?: boolean;
          code?: string;
          diff?: string;
          output?: string;
          link_url?: string;
        }[];
        /*
         * Le rattachement à un projet vit dans post_projects, pas sur
         * posts : sélectionner posts.project_id faisait échouer toute la
         * requête en production (42703) et la carte d'activité restait
         * vide. On lit donc la table de liaison, une seule fois.
         */
        let projectPostIds = new Set<string>();
        if (rows.length > 0) {
          const links = await api
            .from("post_projects")
            .select("post_id")
            .in("post_id", rows.map((row) => row.id));
          projectPostIds = new Set(
            ((links.data ?? []) as { post_id: string }[]).map((row) => row.post_id),
          );
        }
        const compte: Record<string, Record<string, number>> = {};
        for (const row of rows) {
          const jour = String(row.created_at).slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) continue;
          const nature = natureDe(row, projectPostIds.has(row.id));
          (compte[jour] ||= {})[nature] = ((compte[jour] || {})[nature] || 0) + 1;
        }
        setActiveDays(Object.keys(compte));
        setNatures(
          Object.fromEntries(
            Object.entries(compte).map(([jour, par]) => [
              jour,
              Object.entries(par).sort((a, b) => b[1] - a[1])[0][0],
            ]),
          ),
        );
      } catch {
        /* la grille reste vide : aucune fausse donnée */
      }
    })();
        return () => {
      alive = false;
    };
  }, [profile?.id]);

  return (
    <AppShell
      da
      daTabs={false}
      path="~/fil"
      rail={
        flamme ? (
          <FlammeRail
            tags={trendingTags}
            suggestions={rail.suggestions}
            me={profile?.id ?? null}
            progress={progress}
            challenge={challenges[0] ?? null}
          />
        ) : (
        <FeedRail
          tags={trendingTags}
          activeDays={activeDays}
          natures={natures}
          nature={nature}
          onNature={setNature}
          compte={compteNature}
          suggestions={rail.suggestions}
          cercles={rail.cercles}
          ateliers={rail.ateliers}
          me={profile?.id ?? null}
          builders={buildersRail}
        />
        )
      }
    >
      <div data-feed-density={classique ? density : undefined}>
        {/*
          Deux volets, et **aucun écrasement**.

          La coquille plafonnait la page à 720 px ; dès que le panneau de
          commentaires s'ouvrait, il prenait 384 px sur ces 720 et la
          colonne des posts tombait à ~310 px. Les cartes n'étaient pas
          décalées, elles étaient comprimées — exactement l'inverse de ce
          qu'on veut sur un grand écran.

          Ici la page est `wide` et c'est **le couple** qui se centre : la
          colonne de lecture garde sa mesure (620 px, une longueur de ligne
          tenable) et le panneau se pose à sa droite. Ouvrir les
          commentaires décale donc le fil vers la gauche et fait apparaître
          la conversation en regard — les deux restent lisibles en même
          temps. `shrink-0` sur la colonne garantit qu'elle ne se laisse
          jamais comprimer par le panneau.
        */}
        <div className="flex w-full min-w-0 items-start gap-6 overflow-x-clip">
        <div className="cl-column w-full min-w-0 flex-1">
        {/* ── Deux têtes, une seule fonction ──
            Le classique reprend l'en-tête de novembre : le titre du fil,
            le choix de densité et la plume. La charte garde son cartouche
            de journal et ses onglets. */}
        {classique ? (
          <div className="cl-head">
            <h1 className="cl-head__title">Fil</h1>
            <div className="cl-head__tools">
              <div role="group" aria-label="Densité des publications" className="cl-seg">
                {([
                  ["comfortable", "Confortable"],
                  ["compact", "Compacte"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={density === value}
                    onClick={() => setDensity(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Publier une publication"
                data-tour="composer"
                className="cl-head__write"
              >
                <Icon name="edit" size={16} strokeWidth={1.8} />
                <span className="cl-head__write-lbl">Publier</span>
              </button>
            </div>
          </div>
        ) : flamme ? null : (
          <FeedHero />
        )}


       {/* Le niveau 2 est l'en-tête de la liste, pas une seconde barre de
           navigation : il se pose sous la tête, sur la mesure. Les deux
           thèmes portent les mêmes sections — Mixte, Populaire, Suivis,
           Récents — pour que le fil se lise et se partage pareil. */}
        {/* La carte de niveau avec les flammes, epinglee en tete du fil
            (demande du 23/12) : elle precede la barre des sections et la
            barre d'ecriture, qui restent visibles au defilement. */}
<FeedProgress profile={profile} progress={progress} challenges={challenges} />
<LevelCelebration xp={progress?.stats.xp} />

       <DaTabs node={destinationActive(pathname)} />

        {/* L'action d'écriture est une ligne, pas un bouton flottant : on
            voit à quoi on écrit, et le geste reste à la même place sur
            téléphone comme sur bureau. L'ancienne interface n'avait pas
            cette ligne : la plume de l'en-tête suffisait. */}
        {!classique && <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Écrire une publication"
          className="da-compose"
        >
          <span className="da-compose__avatar" aria-hidden="true">
            <Avatar
              handle={profile?.pseudo}
              name={profile?.prenom}
              src={profile?.avatar_url}
              color={profile?.avatar_color}
              className="size-full border-0"
            />
          </span>
          <span className="da-compose__hint">
            {flamme ? `Quoi de neuf${profile?.prenom ? `, ${profile.prenom}` : ""} ?` : "Publier une publication…"}
          </span>
          {flamme ? (
            <span className="fx-btn fx-btn--pri fx-compose__go" aria-hidden="true">Publier</span>
          ) : (
            <span className="da-compose__go" aria-hidden="true">
              <Icon name="edit" size={14} strokeWidth={1.8} />
              <span>Écrire</span>
            </span>
          )}
        </button>}

                {/* Flamme : les stories d'abord, puis la progression — l'ordre du
            prototype. Le rail plus bas ne s'affiche alors pas une
            seconde fois. */}
        {flamme && (
          <>
            <div className="da-feed-stories">
              <StoryRail
                stories={stories ?? []}
                me={profile?.id ?? null}
                onOpen={setStoryOpen}
                onPublish={() => setOpenStoryCompose(true)}
              />
            </div>
            {/* Les salons en direct, comme la maquette : chaque live est
                une carte `.show` que le salon en direct ouvre. */}
            {lives && lives.length > 0 ? (
              <div className="lives dn-lives">
                {lives.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="show"
                    aria-label={`Ouvrir le direct : ${l.title}`}
                    onClick={() => setLiveOpen(l.id)}
                  >
                    <pre aria-hidden="true">{"def flaky():\n  random.seed()\n  return run_tests()\n\nassert flaky() == 0\n" .repeat(4)}</pre>
                    <span className="tp">
                      <span className="livepill">
                        <i />
                        EN DIRECT
                      </span>
                    </span>
                    <span className="bt">
                      <b>{l.title}</b>
                      <span className="h">
                        {l.host ? (
                          <Avatar
                            handle={l.host.pseudo}
                            name={l.host.prenom}
                            src={l.host.avatar_url}
                            color={l.host.avatar_color}
                            px={22}
                          />
                        ) : null}
                        {l.host?.prenom ?? "…"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}

        {/* Le rail des statuts est la seule rangée de personnes du fil :
            les cercles ouvrent la série de chacun, et le cercle personnel
            ouvre le studio. Sans lui, la visionneuse restait branchée
            dans le vide. */}
        {!flamme && <div className="da-feed-stories">
          <StoryRail
            stories={stories ?? []}
            me={profile?.id ?? null}
            onOpen={setStoryOpen}
            onPublish={() => setOpenStoryCompose(true)}
          />
        </div>}

        {/* Une ligne, pas une carte : la notice dit un état du jeu de
            données, ce n'est pas un objet à manier. Elle prend la
            verticale du corps et un filet au-dessus. Et elle vouvoie — la
            charte ne tutoie personne. */}
        {posts !== null && hasSamples && (
          <Motion role="none" delay={420}>
            <p className="da-notice">
              <span>
                Publications d&apos;exemple, pour découvrir. Elles ne comptent
                pas dans votre progression.
              </span>
              <button type="button" onClick={unseed} disabled={seeding} className="da-notice__acte">
                Tout retirer
              </button>
            </p>
          </Motion>
        )}


        {pendingNew > 0 && (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              aria-live="polite"
              onClick={() => { setPendingNew(0); void refresh(true); }}
              className="label-micro border border-or bg-or px-3 py-1.5 text-ink
                transition-[filter] hover:brightness-110"
            >
              {pendingNew === 1 ? "1 nouvelle publication" : `${pendingNew} nouvelles publications`}
            </button>
          </div>
        )}

        {posts === null && !feedError && <Loading label="Chargement du fil" />}
        {feedError && (
          <div
            role="alert"
            className="my-3 flex flex-wrap items-center justify-between gap-3
              border border-line-2 px-4 py-3 text-13 text-chalk-2"
          >
            <span>{feedError}</span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="min-h-(--h-tap) px-3 font-bold text-signal
                hover:underline focus-visible:outline-2
                focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              Réessayer
            </button>
          </div>
        )}

        {/* Filtre actif mais personne suivi : ce n'est pas un fil vide,
            c'est un fil qu'on ne peut pas encore remplir. L'écran doit
            proposer l'action qui le rendrait non vide — suivre quelqu'un
            depuis un profil — au lieu d'afficher un vide qui n'explique
            rien. */}
        {posts?.length === 0 && emptyScope && (
          <Motion role="none" delay={200}>
            <EmptyState
              icon={<Icon name="follow" size={20} strokeWidth={1.5} />}
              title="Vous ne suivez personne"
              action={
                <PrimaryButton icon="search" onClick={() => router.push("/search")}>
                  Trouver des gens
                </PrimaryButton>
              }
            />
          </Motion>
        )}

        {posts?.length === 0 && !emptyScope && (
          <Motion role="none" delay={200}>
            <EmptyState
              icon={<Icon name="terminal" size={20} strokeWidth={1.5} />}
              title="Le fil est vide"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <PrimaryButton icon="send" onClick={() => setOpen(true)}>
                    Publier
                  </PrimaryButton>
                  <button
                    type="button"
                    onClick={seed}
                    disabled={seeding}
                    className="inline-flex h-(--h-tap) items-center gap-2
                      rounded-(--radius-input) border border-line-2 px-4
                      text-sm font-bold text-chalk-3 transition-colors
                      hover:border-signal hover:text-signal disabled:opacity-40"
                  >
                    <Icon name="package" size={14} strokeWidth={2} />
                    <span aria-hidden={seeding || undefined}>
                      {seeding ? <Spinner /> : null}
                    </span>
                    {seeding ? null : "Voir des exemples"}
                  </button>
                </div>
              }
            />
          </Motion>
        )}

        {/* Chaque publication est séparée par un filet, sans défilement infini. */}
        {dansLaNature.map((p, i) => (
          <PostCard
            key={p.id}
            post={p}
            index={i + 1}
            meId={profile?.id ?? null}
            liked={likedIds.includes(p.id)}
            voteDirection={voteDirs[p.id] ?? null}
            onToggleVote={onToggleVote}
            reaction={reactions[p.id] ?? null}
            onReact={onReact}
            reposted={repostedIds.includes(p.id)}
            onRepost={onRepost}
            bookmarked={bookmarkedIds.includes(p.id)}
            onBookmark={onBookmark}
            onHide={onHide}
            onQuoted={onQuoted}
            onToggleLike={onToggleLike}
            onOpenComments={setCommentsFor}
            onOpenProfile={onOpenProfile}
            project={postProjects.get(p.id) ?? null}
            onOpenProject={onOpenProject}
            isMine={postActions.isMine(p)}
            {...postActions.cardProps}
          />
        ))}

        {/* Charger la suite, **après** les publications déjà lues.

            Il était rendu au-dessus du fil : l'écran proposait donc d'ajouter
            des posts avant d'avoir montré les premiers, et le bouton séparait
            les onglets de la première publication. Un bouton explicite plutôt
            qu'un défilement infini : ici, le fil est un dossier qu'on
            parcourt, pas un mur qu'on défile. */}
        {posts && posts.length > 0 && hasMore && (
          <Motion role="none">
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="btn-action inline-flex h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-line-2 px-4 text-chalk-3 transition-colors duration-(--d-fast) hover:border-signal hover:text-signal disabled:opacity-40"
              >
                <span aria-hidden={loadingMore || undefined}>
                  {loadingMore ? <Spinner /> : null}
                </span>
                {loadingMore ? null : "Charger plus"}
              </button>
            </div>
          </Motion>
        )}


      <PostOwnerTools actions={postActions} />
        </div>

        <CommentsPanel
          variant={commentsDocked ? "docked" : "sheet"}
          postId={commentsFor}
          open={commentsFor !== null}
          onClose={() => setCommentsFor(null)}
          me={profile?.id ?? null}
          canModerate={
            commentsFor !== null &&
            posts?.find((p) => p.id === commentsFor)?.author_id === profile?.id
          }
        />
        </div>
      </div>

      <Sheet
        open={open}
        onClose={resetSheet}
        title="Nouvelle publication"
        footer={
          <div className="flex gap-2.5">
            {busy ? (
              /* La publication compile : lint → build → ship. Le pipeline
                 tient la place de la barre d'action le temps de la
                 livraison — le geste est lisible, pas un spinner muet. */
              <div className="flex-1">
                <BuildPipeline />
              </div>
            ) : (
              <>
                <button type="button" onClick={resetSheet}
                  className="rounded-(--radius-input) border border-transparent px-5 text-13
                    font-bold text-chalk-2 transition-colors hover:bg-surface-2 hover:text-chalk">
                  Annuler
                </button>
                <button
                  type="button" onClick={publish} disabled={busy || mediaBusy}
                  className="mo-press flex h-(--h-tap) flex-1 items-center justify-center gap-2
                    rounded-(--radius-input) border border-line-3 bg-signal text-15 font-bold
                    text-void shadow-sh-2 disabled:opacity-40"
                >
                  Publier
                </button>
              </>
            )}
          </div>
        }
      >
        <div className="mb-3">
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <label htmlFor="post-title" className="text-12 font-medium text-chalk-3">
              Titre <span className="font-normal text-chalk-4">facultatif</span>
            </label>
            {title.length > 0 && (
              <span id="post-title-count" className="font-mono text-12 text-chalk-4">
                {title.length}/120
              </span>
            )}
          </div>
          <input
            id="post-title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            aria-describedby={title.length > 0 ? "post-title-count" : undefined}
            placeholder="Une ligne qui situe la publication."
            className="h-(--h-tap) w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5
            font-display text-15 font-semibold tracking-tight placeholder:font-sans
            placeholder:font-normal placeholder:tracking-normal placeholder:text-chalk-4
            transition-colors duration-(--d-fast) focus:border-signal"
          />
        </div>

        <div className="relative mb-3">
          <textarea
            ref={composerRef}
            value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // La liste de mentions passe en premier : Entrée y choisit une
              // personne au lieu de publier.
              if (mention.handleKeyDown(e)) return;
            }}
            rows={Math.min(12, Math.max(4, text.split("\n").length))}
            aria-label="Texte de la publication"
            placeholder="Partage une question, un extrait ou une avancée."
            className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
              text-[16px] leading-[1.6] placeholder:text-chalk-4"
          />
          {mention.list}
        </div>

        {/* Une seule barre d'outils, des actions nommées et bornées :
            média, GIF, aperçu de lien, code. Pas de libellé en capitales
            espacées ni d'icône orpheline — chaque outil se voit et se lit. */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className={COMPOSER_TOOL} title="Ajouter une photo">
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                // Reset : choisir deux fois le même fichier doit fonctionner.
                event.target.value = "";
                if (!file) return;
                // Un GIF animé perdrait son animation en passant par le
                // canevas : il part directement. Une vidéo n'est pas
                // hébergée ici — attachMedia renvoie vers le partage par
                // lien. Les photos, elles, passent par le cadrage et
                // l'ambiance.
                if (file.type === "image/gif" || file.type.startsWith("video/")) {
                  void attachMedia(file);
                } else setPendingImage(file);
              }}
              className="sr-only"
            />
            <Icon name="image" size={14} strokeWidth={1.8} />
            Média
          </label>

          <button
            type="button"
            onClick={() => setGifOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={gifOpen}
            className={`${COMPOSER_TOOL} ${gif || gifOpen ? COMPOSER_TOOL_ON : ""}`}
          >
            <Icon name="gif" size={14} />
            {gif ? "Changer le GIF" : "GIF"}
          </button>

          {/* Aperçu d'un lien : facultatif. Une adresse écrite dans le
              texte reste un lien cliquable ; ce panneau ne sert qu'à
              joindre un aperçu quand l'auteur le demande. */}
          <button
            type="button"
            onClick={() => {
              if (link) {
                // « Changer » rouvre le champ : garder la carte affichée
                // sous un panneau fermé donnerait un bouton sans effet.
                setLink(null);
                setLinkOpen(true);
                return;
              }
              const detected = firstUrl(text);
              if (detected) {
                setLinkInput(detected);
                void previewLink(detected);
              } else {
                // Fermer doit aussi effacer l'erreur : sinon le panneau
                // reste affiché par `linkError` et le bouton semble mort.
                const next = !linkOpen;
                setLinkOpen(next);
                if (!next) setLinkError(null);
              }
            }}
            aria-expanded={linkOpen}
            className={`${COMPOSER_TOOL} ${link || linkOpen ? COMPOSER_TOOL_ON : ""}`}
          >
            <Icon name="link" size={14} />
            {link ? "Changer le lien" : "Aperçu de lien"}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !isCode;
              /* Le noyau annoncé dans la barre du haut est Python 3.10 :
                 ouvrir le mode code sans langage ne rendait ni la console
                 ni « Exécuter ». On pose le défaut, toujours modifiable. */
              if (next && !lang) setLang("Python");
              setIsCode(next);
            }}
            aria-pressed={isCode}
            className={`${COMPOSER_TOOL} ${isCode ? COMPOSER_TOOL_ON : ""}`}
          >
            <Icon name="code" size={14} />
            Bloc de code
          </button>

          {/* Sortie de terminal : le champ n'est pas libre, il recopie la
              dernière exécution de la console. Écrire une sortie à la main
              serait publier une preuve fabriquée. */}
          <button
            type="button"
            onClick={() => {
              if (!isCode) { setIsCode(true); if (!lang) setLang("Python"); }
              setOutputShown((v) => !v);
            }}
            aria-expanded={outputShown}
            aria-pressed={output.trim().length > 0}
            className={`${COMPOSER_TOOL} ${output.trim() ? COMPOSER_TOOL_ON : ""}`}
          >
            <Icon name="terminal" size={14} />
            Sortie de terminal
          </button>

          <button
            type="button"
            onClick={() => setDiffOpen((v) => !v)}
            aria-expanded={diffOpen}
            aria-pressed={diff.trim().length > 0}
            className={`${COMPOSER_TOOL} ${diff.trim() ? COMPOSER_TOOL_ON : ""}`}
          >
            <Icon name="branch" size={14} />
            Diff Git
          </button>
        </div>

        {(linkOpen || linkError) && !link ? (
          <div className="mb-3 rounded-(--radius-input) border border-line-2
            bg-surface-2 px-3 py-3">
            <label
              htmlFor="post-link-url"
              className="label-micro mb-1.5 block text-chalk-3"
            >
              Adresse du lien
            </label>
            <div className="flex gap-2">
              <input
                id="post-link-url"
                type="url"
                inputMode="url"
                value={linkInput}
                onChange={(event) => setLinkInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void previewLink(linkInput);
                }}
                placeholder="https://exemple.dev"
                className="h-(--h-input) min-w-0 flex-1 rounded-(--radius-input)
                  border border-line-3 bg-surface px-3 font-mono text-13
                  placeholder:text-chalk-4"
              />
              <button
                type="button"
                onClick={() => void previewLink(linkInput)}
                disabled={linkBusy}
                className="inline-flex min-h-(--h-tap) shrink-0 items-center gap-1.5
                  rounded-(--radius-input) border border-line-3 px-3 font-mono
                  text-12 font-bold text-chalk-2 transition-colors
                  hover:border-signal hover:text-signal disabled:opacity-40"
              >
                {linkBusy ? <Spinner /> : <Icon name="link" size={12} />}
                Aperçu
              </button>
            </div>
            {linkError ? (
              <p role="alert" className="mt-2 text-12 leading-[1.5] text-danger">
                {linkError} — le lien peut quand même être publié tel quel.
              </p>
            ) : (
              <p className="mt-2 text-12 leading-[1.5] text-chalk-4">
                Facultatif. Sans aperçu, l’adresse reste un lien cliquable
                dans le texte.
              </p>
            )}
          </div>
        ) : null}

        {link ? (
          <div className="relative mb-3">
            <LinkPreviewCard
              url={link.url}
              title={link.title}
              description={link.description}
              image={link.image}
              site={link.site}
            />
            <button
              type="button"
              onClick={() => {
                setLink(null);
                setLinkInput("");
                setLinkOpen(false);
              }}
              aria-label="Retirer l’aperçu du lien"
              className="absolute right-2 top-2 z-10 inline-flex size-11
                items-center justify-center rounded-(--radius-pill)
                border border-line-3 bg-void/80 text-chalk shadow-sh-1
                transition-colors hover:border-danger hover:text-danger"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ) : null}

        {gif && (
          <Motion role="none" className="mb-3">
            <div className="relative overflow-hidden rounded-(--radius-input) border border-line-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gif.preview}
                alt={gif.alt}
                className="max-h-55 w-full object-contain bg-surface-2"
              />
              <button
                type="button"
                onClick={() => setGif(null)}
                aria-label="Retirer le GIF"
                className="absolute right-2 top-2 inline-flex size-11 items-center
                  justify-center rounded-[var(--radius-pill)] border border-line-3 bg-void/80
                  text-chalk shadow-sh-1 transition-colors
                  hover:border-danger hover:text-danger"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          </Motion>
        )}

        <GifPicker open={gifOpen} onClose={() => setGifOpen(false)} onPick={setGif} />

        {/* Bouton photo / vidéo */}
        {media && (
          <Motion role="none" className="mb-3">
            <div className="relative overflow-hidden rounded-(--radius-input) border border-line-2">
              {media.kind === "video" ? (
                <video
                  src={media.url}
                  playsInline
                  controls
                  preload="metadata"
                  className="max-h-55 w-full object-contain bg-surface-2"
                />
              ) : (
                <img
                  className="max-h-55 w-full object-contain bg-surface-2"
                  src={media.url}
                  alt="Photo jointe"
                />
              )}
              <button
                type="button"
                onClick={() => setMedia(null)}
                aria-label="Retirer le media"
                className="absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-[var(--radius-pill)] border border-line-3 bg-void/80 text-chalk shadow-sh-1 transition-colors hover:border-danger hover:text-danger"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          </Motion>
        )}

        {isCode && (
          <>
            <div className="mb-4">
              <label className="label mb-1.5 block text-chalk">Langage</label>
              <select
                aria-label="Langage du code"
                value={lang} onChange={(e) => setLang(e.target.value)}
                className="h-(--h-input) w-full cursor-pointer
                  rounded-(--radius-input) border border-line-3 bg-surface
                  px-3.5 text-15 shadow-sh-1"
              >
                {LANG_OPTIONS.map((l) => (
                  <option key={l} value={l}>{l || "Sélectionner…"}</option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="label mb-1.5 block text-chalk">Code</label>
              {/* Aperçu en direct : on voit la coloration avant de publier. */}
              {code.trim() && (
                <div className="mb-3">
                  <CodeBlock
                    code={code.trim()}
                    lang={lang}
                    variant="paper"
                    maxHeight={260}
                    executable
                    onOutput={(text) => {
                      setOutput(text);
                      if (text) setOutputShown(true);
                    }}
                  />
                </div>
              )}
              <textarea
                id="post-code"
                aria-label="Code à publier"
                value={code} onChange={(e) => setCode(e.target.value)} rows={7}
                placeholder="// Ton code ici…"
                className="w-full rounded-(--radius-input) border border-line-3
                  bg-surface-2 px-3.5 py-3 font-mono text-(--text-code)
                  leading-(--lh-code) shadow-sh-1
                  placeholder:text-chalk-4"
              />
            </div>

            {outputShown && (
              <div className="mb-4">
                <label className="label mb-1.5 block text-chalk">Sortie du terminal</label>
                {output.trim() ? (
                  <pre
                    className="max-h-40 overflow-auto rounded-(--radius-input) border
                      border-line-3 bg-surface-2 px-3 py-2.5 font-mono text-12
                      leading-[1.7] text-chalk-2"
                  >{output}</pre>
                ) : (
                  <p className="rounded-(--radius-input) border border-line-2 bg-surface-2
                    px-3 py-2.5 text-13 text-chalk-3">
                    Lance l’exécution avec « Exécuter » : la console recopiera son
                    texte ici. Rien n’est inventé à ta place.
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {diffOpen && (
          <div className="mb-4">
            <label htmlFor="post-diff" className="label mb-1.5 block text-chalk">
              Patch au format unifié
            </label>
            <textarea
              id="post-diff"
              value={diff}
              onChange={(e) => setDiff(e.target.value)}
              rows={6}
              spellCheck={false}
              placeholder={"--- a/src/main.py\n+++ b/src/main.py\n@@ -1,3 +1,4 @@\n+import json"}
              className="w-full rounded-(--radius-input) border border-line-3
                bg-surface-2 px-3.5 py-3 font-mono text-12 leading-[1.7]
                shadow-sh-1 placeholder:text-chalk-4"
            />
            <p className="mt-1.5 text-12 text-chalk-4">
              Colle le patch produit par <span className="font-mono">git diff</span>. Il
              s’affiche en lignes ajoutées et retirées, pas en image.
            </p>
          </div>
        )}


        {/* ── Rattachement à un projet ──
            Facultatif, et explicite : une publication n'appartient pas
            forcément à un dépôt. Mais quand elle en vient, le dire change
            la lecture — la carte affiche alors le projet, et quelqu'un
            qui tombe dessus peut ouvrir le code.

            Rien ne s'affiche si le compte n'a aucun projet : on ne propose
            pas de lien vers une liste vide. */}
        <div className="mb-4">
          <p className="mb-2 text-13 font-semibold text-chalk-2">
            Projet <span className="font-normal text-chalk-4">(facultatif)</span>
          </p>
          {myProjects.length === 0 ? (
            /*
              Ne rien afficher laissait croire que la fonction avait
              disparu : un compte sans projet ne voyait aucun moyen d'en
              rattacher un, ni même de découvrir que c'était possible.
            */
            <p className="text-12 leading-relaxed text-chalk-4">
              Aucun dépôt pour l’instant.{" "}
              <Link href="/projects" className="text-signal underline-offset-2 hover:underline">
                Créez un projet
              </Link>{" "}
              pour pouvoir rattacher vos publications à du code.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setProjectId(null)}
                aria-pressed={projectId === null}
                className={`inline-flex min-h-(--h-tap) items-center gap-1.5
                  rounded-(--radius-chip) border px-3 text-13 transition-colors
                  duration-(--d-fast)
                  ${projectId === null
                    ? "border-signal bg-signal/10 text-signal"
                    : "border-line-3 text-chalk-3 hover:text-chalk"}`}
              >
                Aucun projet
              </button>

              {myProjects.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => setProjectId(pr.id)}
                  aria-pressed={projectId === pr.id}
                  className={`inline-flex min-h-(--h-tap) items-center gap-1.5
                    rounded-(--radius-chip) border px-3 text-13 transition-colors
                    duration-(--d-fast)
                    ${projectId === pr.id
                      ? "border-signal bg-signal/10 text-signal"
                      : "border-line-3 text-chalk-3 hover:border-line-3 hover:text-chalk"}`}
                >
                  <span aria-hidden="true" className="shrink-0 leading-none">
                    <Icon name={asIconName(pr.emoji, "layers")} size={12} strokeWidth={1.9} />
                  </span>
                  {pr.name}
                </button>
              ))}
            </div>
          )}
        </div>

      </Sheet>


      {/* ── Statut : l'atelier est le brouillon, et publie ce qu'on voit. ── */}
      <StatusComposer
        open={openStoryCompose}
        onClose={() => {
          setOpenStoryCompose(false);
          setStoryText("");
        }}
        onLayersChange={setStoryText}
        onUse={(file, audience) => {
          void publishStoryFromStudio(file, audience);
        }}
        onUseGif={(picked, audience) => {
          void publishStoryGifFromStudio(picked.url, audience);
        }}
      />

      {liveOpen ? (
        <LiveRoom
          liveId={liveOpen}
          me={profile?.id ?? null}
          onClose={() => setLiveOpen(null)}
        />
      ) : null}

      {openStories.length > 0 && (
        <StoryViewer
          stories={openStories}
          me={profile?.id ?? null}
          onClose={() => setStoryOpen(null)}
          onDelete={async (id) => {
            const { error } = await deleteStory(id);
            if (error) return toast("Suppression impossible", "err");
            // La série peut se vider : le lecteur ne s’affiche plus quand
            // elle n’a plus de story, donc rien à fermer à la main.
            await refreshStories();
          }}
        />
      )}

      {pendingImage && (
        <FeedImageEditor
          key={`${pendingImage.name}-${pendingImage.lastModified}`}
          file={pendingImage}
          busy={mediaBusy}
          onCancel={() => setPendingImage(null)}
          onConfirm={(edited) => {
            setPendingImage(null);
            void attachMedia(edited);
          }}
        />
      )}

    </AppShell>
  );
}

/*
 * `useSearchParams` a besoin d’une frontière Suspense : le composant qui
 * la lit est donc l’enfant, pas la page. La frontière couvre exactement
 * le fil, et son repli est le même squelette que la lecture initiale —
 * aucune apparition nouvelle pendant l’hydratation.
 */
export default function FeedPage() {
  return (
    <Suspense fallback={<main className="da-page"><Loading label="Chargement du fil" /></main>}>
      <FeedScreen />
    </Suspense>
  );
}
