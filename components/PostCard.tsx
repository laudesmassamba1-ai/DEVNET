"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { PostLinkBlock } from "./feed/PostLinkBlock";
import { MediaLightbox, type LightboxImage } from "./MediaLightbox";
import { RemoteImage } from "./RemoteImage";
import { natureDe } from "@/lib/ui/nature";
import { CodeBlock } from "./CodeBlock";
import { DiffBlock } from "./DiffBlock";
import { Icon, asIconName } from "./Icon";
import { Motion, useCount, useInView } from "./Motion";
import { ReactionPicker } from "./ReactionPicker";
import { ReportButton } from "./ReportButton";
import { ACTION, MENU_ROW, InlineVideo } from "./feed/PostCardMedia";
import { PostShareButton } from "./PostShareButton";
import { QuoteComposer } from "./QuoteComposer";
import { QuotedPostCard } from "./QuotedPostCard";
import { Sheet } from "./Sheet";
import { VerifiedBadge } from "./VerifiedBadge";
import { badgeFor } from "@/lib/verification";
import { timeAgo } from "@/lib/utils";
import { splitContent, splitSujet } from "@/lib/text";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import type { PostWithAuthor } from "@/lib/types";

/** Les deux encres du signet. `.da-rempli` décide ensemble l'aplat et
 * l'encre du survol, d'après `data-invert` : aucune couleur locale ici. */
const BOOKMARK = {
  on: "text-signal",
  off: "text-chalk-3",
} as const;

/**
 * Carte de post.
 *
 * Une publication se lit comme une page, pas comme un fichier :
 * l'en-tête donne l'auteur et l'horodatage, le corps porte le texte et
 * ses pièces jointes, la barre garde les gestes quotidiens. Les gestes
 * rares (citer, enregistrer, signaler, modifier, supprimer) vivent dans
 * la feuille ouverte depuis l'en-tête — jamais dans une gouttière
 * décorative qui ne dit rien.
 */
/* Mémoïsé : dans le fil, une seule carte doit re-rendre quand elle est
   touchée — un like ne doit pas repeindre les douze autres. Les gestion
   naires arrivent d'identités stables (voir le fil), sinon `memo` ne
   protège de rien. */
function PostCardInner({
  post,
  index,
  liked,
  onToggleLike,
  onOpenComments,
  onOpenProfile,
  isMine = false,
  onEdit,
  onDelete,
  project = null,
  onOpenProject,
  meId = null,
  reaction = null,
  onReact,
  reposted = false,
  onRepost,
  bookmarked = false,
  onBookmark,
  onHide,
  onQuoted,
}: {
  post: PostWithAuthor;
  liked: boolean;
  /** Rang dans le fil, affiché dans la marge de titre. */
  index?: number;
  onToggleLike?: (id: string) => void;
  /** Ouvre le fil de commentaires du post. */
  onOpenComments?: (id: string) => void;
  onOpenProfile?: (pseudo: string) => void;
  /**
   * Le post appartient-il au lecteur ? C'est la seule condition pour
   * proposer de le modifier ou de le supprimer — et elle est vérifiée
   * une seconde fois par la RLS, qui refuse l'écriture à quiconque
   * n'est pas l'auteur. L'interface ne fait qu'éviter d'afficher une
   * action qui échouerait.
   */
  isMine?: boolean;
  onEdit?: (post: PostWithAuthor) => void;
  onDelete?: (post: PostWithAuthor) => void;
  /**
   * Projet auquel cette publication est rattachée.
   *
   * Optionnel par conception : la plupart des publications n'ont pas de
   * dépôt derrière, et afficher un emplacement vide sur chacune
   * à leur place serait du bruit. Le rattachement se voit **s'il
   * existe** — et il est alors un lien, pas une étiquette.
   */
  project?: { id: string; name: string; emoji: string; default_branch?: string } | null;
  onOpenProject?: (id: string) => void;
  /**
   * Identifiant du lecteur.
   *
   * Passé en prop et non lu par un `useSession` dans la carte : le fil
   * affiche trente cartes, et trente abonnements à la même session
   * pour savoir la même chose. La carte ne répond qu'à « à qui
   * appartient ce post ».
   */
  meId?: string | null;
  /**
   * La réaction du lecteur sur ce post, si elle en a posé une.
   *
   * Passée en prop comme `liked` : les deux décrivent la même chose —
   * « qu'est-ce que j'ai fait sur cette carte » — et les lire depuis
   * la base à chaque rendu coûterait une requête par carte.
   */
  reaction?: string | null;
  /** Pose, remplace ou retire la réaction. `null` retire. */
  onReact?: (id: string, emoji: string | null) => void;
  /** Le lecteur a-t-il republié ce post ? */
  reposted?: boolean;
  /** Republie ou retire le repost. */
  onRepost?: (id: string) => void;
  /** Le lecteur a-t-il enregistré ce post dans ses signets ? */
  bookmarked?: boolean;
  /** Enregistre ou retiré le signet. */
  onBookmark?: (id: string) => void;
  /** Retire la publication du fil sans bloquer son auteur. */
  onHide?: (post: PostWithAuthor) => void;
  /** Une citation vient d'être publiée : le parent peut rafraîchir sa vue. */
  onQuoted?: (id: string) => void;
}) {
  const router = useRouter();

  /**
   * Origine du site, lue **après le montage**.
   *
   * Le bouton de partage construisait `${window.location.origin}/post/…`
   * pendant le rendu. Or la carte est rendue une première fois côté
   * serveur, où `window` n'existe pas : la page entière tombait, et le
   * partage « ne marchait pas » — pas parce que la feuille était fausse,
   * parce qu'elle n'était jamais atteinte. On initialise vide et on
   * remplit à l'hydratation ; d'ici là, l'adresse relative suffit.
   */
  const [origin] = useState(() =>
    typeof window === "undefined" ? "" : window.location.origin,
  );

  /* Voter fait remonter la publication dans le fil. La carte doit monter
     avec — sinon le geste n'a aucune conséquence visible et le lecteur
     ne voit pas le lien entre son vote et l'ordre de lecture. Un état
     transitoire qui retombe tout seul, pas une classe collée : le
     mouvement dit « c'est fait », il ne reste pas. */
  const [monte, setMonte] = useState(false);
  const monteTimer = useRef<number | null>(null);
  const monter = useCallback(() => {
    setMonte(false);
    requestAnimationFrame(() => setMonte(true));
    if (monteTimer.current) window.clearTimeout(monteTimer.current);
    monteTimer.current = window.setTimeout(() => setMonte(false), 700);
  }, []);
  useEffect(() => () => {
    if (monteTimer.current) window.clearTimeout(monteTimer.current);
  }, []);

  /* Le clic de vote : il déclenche la montée puis passe la main. */
  const voter = useCallback(
    (id: string) => {
      monter();
      onToggleLike?.(id);
    },
    [monter, onToggleLike],
  );

  /**
   * La feuille des gestes secondaires.
   *
   * Sept boutons de 44 px ne tiennent pas sur la largeur d'un téléphone :
   * la barre cassait en deux rangs, et le menu se retrouvait seul en
   * dessous. Le déclencheur vit donc dans l'en-tête, à sa place
   * habituelle, et la barre ne garde que les gestes quotidiens.
   */
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  /** Compositeur de citation propre à la carte : il existe sur tous les
   *  écrans qui rendent une carte, sans que chacun doive le câbler. */
  const [quoteOpen, setQuoteOpen] = useState(false);

  // L'auteur vient de la jointure, jamais des colonnes recopiées sur le
  // post : une recopie est figée à l'insertion, donc un changement de nom,
  // de pseudo ou de filière resterait invisible sur les posts anciens.
  // La jointure peut échouer (mode démo, réseau) — on affiche alors un
  // repli neutre, ce qui se voit, plutôt qu'un nom périmé, qui ne se voit pas.
  const author = post.author;
  const name = author?.prenom ?? "?";
  const pseudo = author?.pseudo ?? "";

  /* Les quatre natures de contenu, dérivées de ce que la publication
     porte réellement — la gouttière, la puce et le panneau lisent la même
     chose : le code s'exécute, la trouvaille se découvre, le projet se
     construit, le texte se dit. */
  const kind = natureDe(post, Boolean(project));
  const kindLabel =
    kind === "projet" ? "Projet" : kind === "code" ? "Code" : kind === "trouvaille" ? "Trouvaille" : "Texte";

  /* Le titre, quand il existe, prend la place du sujet. Sinon on
     retombe sur la première ligne du texte — les publications
     antérieures à la migration 088 gardent exactement leur dessin. Un
     titre explicite ne retire surtout pas la première ligne du corps :
     elle a été écrite pour être lue, pas pour servir de doublon. */
  const titreExplicite = post.title?.trim() || null;
  const { sujet, texte } = splitSujet(post.text);
  const titre = titreExplicite ?? sujet;
  const corps = titreExplicite ? post.text : texte;

  const likes = useCount(post.likes ?? 0);
  const comments = useCount(post.comments ?? 0);

  /* L'entrée de la carte est déclenchée à l'approche du regard, pas au
     chargement : un fil de quarante publications ne doit pas déclencher
     quarante animations d'un coup — la page « pulse » pendant une
     seconde, puis l'œil a déjà perdu l'effet. `useInView` anime chaque
     carte quand elle entre réellement dans le champ ; sous
     `prefers-reduced-motion`, le CSS neutralise l'animation et `mo-pre`
     rend l'opacité. La carte est animée sur elle-même (pas de conteneur
     ajouté) : la disposition flex de `feed-post` reste intacte. */
  const { ref: cardRef, className: entranceClass } = useInView<HTMLElement>();

  return (
    <article
      ref={cardRef}
      /*
        Une publication est une **carte de lecture**, pas une ligne de
        terminal. Le fond légèrement plus clair que la page, un seul
        filet et un rayon franc suffisent à la poser ; le survol ne
        déplace rien, il éclaire à peine le bord.
      */
      className={`${entranceClass} feed-post relative
        transition-colors duration-(--d-fast)`}
      data-kind={kind}
      data-rise={monte ? "1" : undefined}
    >
      {/* ── La gouttière ──
          Une bande de 5 px dont la texture dit ce qu'on va lire avant
          qu'on l'ait lu : trait plein = code, double trait = projet,
          filet doux = texte. C'est la seule pièce de l'app qu'aucune
          autre n'a, et elle revient dans les rails, les onglets, les
          blocs. */}
      <div className="feed-post__gutter" aria-hidden="true" />

      {/* ── La marge de titre (77 → 146) ──
          Elle ne porte que deux choses : le rang et le vote. Pas
          l'avatar — la maquette l'a retiré de là, et un visage dans la
          marge concurrence le nom. Les deux pièces s'alignent à droite,
          à 18 px du bord du rectangle. */}
      <div className="feed-post__rail">
        <div className="feed-post__index" aria-hidden="true">
          {typeof index === "number" ? String(index).padStart(2, "0") : null}
        </div>
        <button
          type="button"
          onClick={() => voter(post.id)}
          aria-pressed={liked}
          aria-label={`${liked ? "Retirer mon vote" : "Voter pour cette publication"}, ${likes}`}
          className={`feed-post__vote${liked ? " feed-post__vote--on" : ""}`}
        >
          <Motion className="chev" key={String(liked)} role="pop" as="span" delay={0}>
            {/* Deux signes pour un seul geste : le triangle de la charte,
                le cœur de l'ancienne interface. Le thème décide lequel se
                montre (`app/classique.css`) — le compte et l'état, eux, ne
                changent pas. */}
            <svg className="feed-post__vote-tri" viewBox="0 0 17 11" width="17" height="11" aria-hidden="true">
              <path d="M8.5 0L17 11H0z" fill="currentColor" />
            </svg>
            <svg className="feed-post__vote-heart" viewBox="0 0 24 22" width="16" height="15" aria-hidden="true">
              <path
                d="M12 21.35 10.55 20C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z"
                fill="currentColor"
              />
            </svg>
          </Motion>
          <span className="n tnum">{likes}</span>
        </button>
      </div>

      {/* ── Le rectangle de contenu (146 → 786) ── */}
      <div className="feed-post__main min-w-0">
        {/* ── Attribution des reprises historiques ──
            Les lignes `reposts` antérieures à la migration 086 réaffichent
            l'original avec « a republié ». Les republications créées depuis
            sont des publications à part entière : elles ont leur propre
            carte et ne passent pas par ce badge. */}
        {post.reposted_by ? (
          <div className="mb-3 flex items-center gap-1.5 text-12 font-medium text-ok">
            <Icon name="repost" size={12} strokeWidth={2.2} />
            <span className="truncate">
              <span className="font-semibold">{post.reposted_by.prenom}</span>
              {" "}a republié
            </span>
          </div>
        ) : null}
        {/* Lien principal de la carte : toute la surface devient
            atteignable, sans imbriquer d'interactif dans un <a> (illégal)
            ni voler le focus des boutons. L'anneau de focus est reporté
            sur la carte par `.feed-post:focus-within` ; les interactifs
            de la carte passent au-dessus du masque via globals.css. */}
        <a
          href={`/post/${post.id}`}
          className="absolute inset-0 z-0"
          aria-label={`Ouvrir la publication de ${name}`}
        />
        {/* ── La ligne du haut (146) ──
            Nom, nature, date — une seule ligne de base, les trois pièces
            ne cèdent pas leur place. Le pseudo n'y est pas : il redit le
            nom, et la maquette ne le porte pas. Le menu des gestes rares
            n'y est pas non plus : il descend en fin de carte, avec les
            autres gestes. */}
        <Motion role="rise" className="feed-post__l1">
          {/* Le visage de l'auteur dans la carte : l'ancienne interface le
              posait là, et il ne sert qu'au thème classique — il reste dans
              le document pour la charte, simplement hors de la vue
              (`app/classique.css`), sans changer le rendu. */}
          <Avatar
            name={name}
            handle={pseudo}
            color={author?.avatar_color}
            src={author?.avatar_url}
            size="md"
            className="feed-post__avatar"
          />
          {pseudo ? (
            <button
              type="button"
              onClick={() => onOpenProfile?.(pseudo)}
              className="feed-post__who relative z-10 inline-flex items-center gap-1.5"
            >
              {name}
              {author?.verified && (
                <VerifiedBadge tier={badgeFor(author, author?.xp ?? 0)} size="inline" />
              )}
            </button>
          ) : (
            <span className="feed-post__who">{name}</span>
          )}
          <span className="feed-post__kind">{kindLabel}</span>
          <span className="feed-post__when">{timeAgo(post.created_at)}</span>
        </Motion>

        {/* ── Le sujet ──
            La première ligne du texte, quand elle tient en un sujet : le
            même contrat que le message de commit. Elle mène à 146, le
            corps la suit à 178. */}
        {titre ? (
          <Motion as="h2" role="rise" className="feed-post__sujet">
            {titre}
          </Motion>
        ) : null}

        <div className="feed-post__txt">

        {/* ── Corps ──
            Le texte est rendu segment par segment, pas en HTML : un
            hashtag devient un lien, une mention aussi, et le reste du
            texte passe par `esc` comme avant. On ne peut donc pas
            injecter de balise dans un post, et un `#python` écrit dans
            le texte mène quelque part.

            Écrire un hashtag sans pouvoir le suivre serait une promesse
            non tenue : c'est pour ça que le mot existe dans le texte et
            pas seulement dans une colonne invisible. La mention suit la
            même règle, et pour une raison plus forte encore : on écrit
            `@koffi` pour le citer, et un texte qui cite sans lien oblige
            à recopier le pseudo. */}
        <Motion
          role="slide"
          className="feed-post__corps mb-3 break-words whitespace-pre-wrap"
        >
          {splitContent(corps).map((segment, i) =>
            segment.href ? (
              <InlineExternalLink key={i} href={segment.href} text={segment.text} />
            ) : segment.tag ? (
              <button
                key={i}
                type="button"
                onClick={() => router.push(`/search?tag=${encodeURIComponent(segment.tag!)}`)}
                title={`Voir les publications #${segment.tag}`}
                data-inline-link
                className="font-medium text-signal underline-sweep"
              >
                {segment.text}
              </button>
            ) : segment.mention ? (
              <button
                key={i}
                type="button"
                onClick={() => router.push(`/u/${encodeURIComponent(segment.mention!)}`)}
                title={`Ouvrir le profil de @${segment.mention}`}
                data-inline-link
                className="font-medium text-chalk underline-sweep hover:text-signal"
              >
                {segment.text}
              </button>
            ) : (
              // React échappe déjà le texte : passer par `esc()` ici
              // doublait l'échappement, et les entités s'affichaient en
              // clair — « &#39; » au lieu d'un apostrophe, « <br/> » au lieu
              // d'un retour à la ligne (que `whitespace-pre-wrap` rend
              // déjà). Le HTML se protège en ne l'injectant pas, pas en
              // rééchappant ce que React protège déjà.
              <span key={i}>{segment.text}</span>
            ),
          )}
        </Motion>

        {/* ── Publication citée (migration 083) ──
            Le bloc entier est un bouton : il mène à l'original. Un
            `<a href="/post/…">` serait resté sous le masque de la carte
            (globals.css réserve l'étirement au lien principal), tandis
            qu'un bouton est déjà au-dessus. */}
        {post.quoted ? (
          <button
            type="button"
            onClick={() => router.push(`/post/${post.quoted!.id}`)}
            aria-label={`Ouvrir la publication citée de ${
              post.quoted.author?.prenom ?? "cet auteur"
            }`}
            className="mb-2.5 block w-full text-left"
          >
            <QuotedPostCard post={post.quoted} />
          </button>
        ) : post.quoted_post_id ? (
          <button
            type="button"
            onClick={() => router.push(`/post/${post.quoted_post_id}`)}
            className="mb-3 flex min-h-(--h-tap) w-full items-center gap-2
              rounded-(--radius-input) border border-line-2
              px-3 text-13 text-chalk-3 transition-colors
              hover:border-line-3 hover:text-chalk"
          >
            <Icon name="reply" size={12} />
            Publication citée — voir l’original
          </button>
        ) : null}

        {/* ── Article partagé (migration 082) ──
            La carte est une **ancre sortante** : elle mène au site de
            l'article, pas à la publication. Le clic est déjà au-dessus
            du masque de la carte (globals.css), donc il ne vole pas le
            geste « ouvrir la publication ».

            Sauf si le lien est une **vidéo** : la vidéo est du contenu,
            elle se lit dans le fil — c'est `PostLinkBlock` qui choisit. */}
        <PostLinkBlock post={post} />

        {/* ── GIF : le média est du contenu, il vient après le texte. ──
            `loading="lazy"` évite de charger les GIF des posts qu'on n'a
            pas encore atteints ; `object-contain` garde le cadrage du
            fournisseur sans le rogner. L'`alt` vient de la description
            du fournisseur : un GIF sans description reste annoncé
            comme un GIF, jamais comme une image muette. */}
        {post.gif_url ? (
          <Motion role="scale">
            <button
              type="button"
              onClick={() =>
                setLightbox({
                  src: post.gif_url as string,
                  alt: post.gif_alt || "GIF joint à la publication",
                  caption: titre ?? undefined,
                })
              }
              aria-label="Agrandir le GIF"
              className="feed-post__media-open group relative mb-2.5 block w-full
                cursor-zoom-in overflow-hidden rounded-(--radius-input)
                border border-line-2 bg-surface-2"
            >
              <RemoteImage
                src={post.gif_url}
                alt={post.gif_alt || "GIF joint à la publication"}
                loading="lazy"
                decoding="async"
                className="h-auto max-h-105 w-full object-contain"
              />
              <span
                aria-hidden="true"
                className="feed-post__media-zoom pointer-events-none absolute right-2.5 top-2.5
                  inline-flex items-center gap-1.5 rounded-(--radius-chip) border border-line-3
                  bg-void/80 px-2 py-1 text-11 font-medium text-chalk opacity-80
                  transition-opacity group-hover:opacity-100"
              >
                <Icon name="search" size={12} />
                Agrandir
              </span>
            </button>
          </Motion>
        ) : null}

        {/* ── Photo ou vidéo jointe (migration 056) ──
            La vidéo se lit sur place, muette jusqu'au premier geste —
            `playsInline` évite le plein écran automatique d'iOS, et
            `preload="metadata"` ne télécharge que l'en-tête tant qu'on
            n'a pas cliqué. */}
        {post.media_url ? (
          <Motion role="scale">
            {post.media_type === "video" ? (
              <InlineVideo src={post.media_url} />
            ) : (
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    src: post.media_url as string,
                    alt: titre
                      ? `Photo jointe — ${titre}`
                      : "Photo jointe à la publication",
                    caption: titre ?? undefined,
                  })
                }
                aria-label="Agrandir la photo"
                className="feed-post__media-open group relative mb-2.5 block w-full
                  cursor-zoom-in overflow-hidden rounded-(--radius-input)
                  border border-line-2 bg-surface-2"
              >
                <RemoteImage
                  src={post.media_url}
                  alt={titre ? `Photo jointe — ${titre}` : "Photo jointe à la publication"}
                  loading="lazy"
                  decoding="async"
                  className="h-auto max-h-105 w-full object-contain"
                />
                <span
                  aria-hidden="true"
                  className="feed-post__media-zoom pointer-events-none absolute right-2.5 top-2.5
                    inline-flex items-center gap-1.5 rounded-(--radius-chip) border border-line-3
                    bg-void/80 px-2 py-1 text-11 font-medium text-chalk opacity-80
                    transition-opacity group-hover:opacity-100"
                >
                  <Icon name="search" size={12} />
                  Agrandir
                </span>
              </button>
            )}
          </Motion>
        ) : null}

        {/* ── Code : s'insère après le texte, à sa place dans la lecture. ── */}
        {post.has_code && (
          <Motion role="scale">
            <CodeBlock code={post.code} lang={post.lang} variant="paper" lineNumbers />
          </Motion>
        )}

        {/* ── Le patch est une pièce jointe réelle, collée depuis un
 `git diff`. Rien n'est simulé ici : sans champ, rien ne se dessine.
 La sortie console, elle, ne s'affiche plus dans une publication :
 le code se lit, il ne se rejoue pas dans le fil. */}
 {post.diff && (
          <Motion role="fade">
            <DiffBlock patch={post.diff} />
          </Motion>
        )}

        {/* ── Le projet d'origine ──
            Une publication qui vient d'un dépôt le dit, et le dit
            cliquable : c'est le chemin le plus court entre « j'ai lu
            quelque chose d'intéressant » et « voici le code ». Sans ce
            lien, le lien post↔projet n'existerait que dans la base. */}
        {project && (
          <Motion role="fade">
            <button
              type="button"
              onClick={() => onOpenProject?.(project.id)}
              className="mb-2.5 inline-flex min-h-(--h-tap) items-center gap-1.5
                rounded-(--radius-chip) border border-line-3 px-3
                text-12 text-chalk-3 transition-colors duration-(--d-fast)
                hover:border-signal hover:text-signal"
            >
              <span aria-hidden="true" className="shrink-0 leading-none">
                <Icon name={asIconName(project.emoji, "layers")} size={14} strokeWidth={1.8} />
              </span>
              <span className="truncate">{project.name}</span>
              {project.default_branch && (
                <span className="label-micro flex items-center gap-0.5 text-chalk-4">
                  <Icon name="branch" size={9} />
                  {project.default_branch}
                </span>
              )}
              <Icon name="chevron-right" size={11} />
            </button>
          </Motion>
        )}

        {/* ── Actions ── */}
        <Motion
          role="slide"
          className="feed-post__acts justify-between"
        >
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => onOpenComments?.(post.id)}
              aria-label={`${comments} commentaire${comments === 1 ? "" : "s"} — ouvrir le fil`}
              /* L'encre et l'aplat du survol se décident ensemble, dans
                 `.da-rempli` : ce bouton ne déclare donc pas sa couleur de
                 survol, il déclare seulement ce qu'il est — neutre. */
              className={`${ACTION} feed-post__act--reply da-rempli text-chalk-3`}
            >
              <Icon name="comment" size={15} strokeWidth={1.7} />
              <span aria-hidden="true" className="hidden text-12 sm:inline">
                Répondre
              </span>
              <span aria-hidden="true" className="tnum text-11 text-chalk-4">
                {comments}
              </span>
            </button>

            {/* Le repost vit dans la ligne, pas seulement dans la feuille
                des gestes rares : c'est un des quatre gestes du quotidien,
                et un bouton caché est un bouton qui n'existe pas. Le mot
                visible change d'état — « Republié » — pour que l'encre
                rouge ne soit pas la seule à dire ce qui s'est passé. */}
            <button
              type="button"
              onClick={() => onRepost?.(post.id)}
              aria-pressed={reposted}
              aria-label={
                reposted
                  ? "Republié — retirer de mon fil"
                  : "Republier — ajouter à mon fil"
              }
              title={reposted ? "Retirer de mon fil" : "Republier dans mon fil"}
              data-invert={reposted ? "mark" : "neutral"}
              className={`${ACTION} da-rempli ${reposted ? "text-signal" : "text-chalk-3"}`}
            >
              <Motion key={String(reposted)} role="pop" as="span" delay={0}>
                <Icon name="repost" size={16} strokeWidth={1.7} />
              </Motion>
            </button>
          </div>
          <div className="ml-auto flex flex-wrap items-center">
            <button
              type="button"
              onClick={() => onBookmark?.(post.id)}
              aria-pressed={bookmarked}
              aria-label={
                bookmarked
                  ? "Retirer des signets"
                  : "Enregistrer dans les signets"
              }
              title={bookmarked ? "Retirer des signets" : "Enregistrer"}
              /* `data-invert` dit à l'aplat de survol quelle encre il doit
                 porter : la teintée tant que le bouton est enclenché, celle
                 de la page sinon — c'est l'inversion, pas une couleur locale. */
              data-invert={bookmarked ? "mark" : "neutral"}
              className={`${ACTION} da-rempli ${BOOKMARK[bookmarked ? "on" : "off"]}`}
            >
              <Motion key={String(bookmarked)} role="pop" as="span" delay={0}>
                <Icon
                  name="bookmark"
                  size={15}
                  fill={bookmarked ? "currentColor" : "none"}
                  strokeWidth={1.7}
                />
              </Motion>
            </button>

            <PostShareButton
              title={post.text || post.link_title || "Publication DevNet"}
              url={`${origin}/post/${post.id}`}
            />

            {/* Les gestes rares (citer, réagir, masquer) vivaient dans une
                feuille qui n'avait aucun déclencheur : le menu existait mais
                restait inaccessible. Ce bouton est ce déclencheur, au même
                rang que les autres actions de la carte. */}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Plus d'actions"
              title="Plus d'actions"
              className={`${ACTION} da-rempli text-chalk-3`}
            >
              <Icon name="dots" size={16} strokeWidth={1.8} />
            </button>
          </div>
        </Motion>
        </div>

        <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Actions">
          <div className="grid gap-1 px-(--gutter) pb-2">
            {/* Le repost est dans la ligne d'actions, au même rang que
                les autres bascules. Citer et réagir restent ici : deux
                gestes qui demandent un choix, pas un appui. */}
            <div className={MENU_ROW}>
              <span className="mr-1">Réagir</span>
              <ReactionPicker
                mine={reaction ?? null}
                onPick={(emoji) => {
                  setMenuOpen(false);
                  onReact?.(post.id, emoji);
                }}
              />
            </div>

            {meId ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setQuoteOpen(true);
                }}
                className={MENU_ROW}
              >
                <Icon name="reply" size={15} />
                Citer cette publication
                {post.quotes ? (
                  <span className="tnum ml-auto text-chalk-4">{post.quotes}</span>
                ) : null}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                onBookmark?.(post.id);
                setMenuOpen(false);
              }}
              aria-pressed={bookmarked}
              className={`${MENU_ROW} ${bookmarked ? "text-signal" : ""}`}
            >
              <Icon name="bookmark" size={15} fill={bookmarked ? "currentColor" : "none"} />
              {bookmarked ? "Retirer des signets" : "Enregistrer dans les signets"}
            </button>

            {meId && !isMine && onHide ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onHide(post);
                }}
                className={MENU_ROW}
              >
                <Icon name="eye-off" size={15} />
                Pas intéressé
              </button>
            ) : null}

            <ReportButton
              me={meId ?? null}
              targetId={post.id}
              targetType="post"
              targetLabel="cette publication"
              targetAuthorId={post.author_id}
              className={`${MENU_ROW} text-chalk-3 hover:text-danger`}
            />

            {isMine && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit?.(post);
                  }}
                  className={MENU_ROW}
                >
                  <Icon name="edit" size={15} />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete?.(post);
                  }}
                  className={`${MENU_ROW} hover:text-danger`}
                >
                  <Icon name="trash" size={15} />
                  Supprimer
                </button>
              </>
            )}
          </div>
        </Sheet>

        <QuoteComposer
          post={post}
          meId={meId ?? null}
          open={quoteOpen}
          onClose={() => setQuoteOpen(false)}
          onQuoted={onQuoted}
        />

        <MediaLightbox image={lightbox} onClose={() => setLightbox(null)} />
      </div>
    </article>
  );
}

export const PostCard = memo(PostCardInner);