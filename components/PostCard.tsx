"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { LinkPreviewCard } from "./LinkPreviewCard";
import { CodeBlock } from "./CodeBlock";
import { Icon, asIconName } from "./Icon";
import { Motion, useCount, useInView } from "./Motion";
import { ReactionPicker } from "./ReactionPicker";
import { ReportButton } from "./ReportButton";
import { ACTION, ACTION_ICON, MENU_ROW, InlineVideo } from "./feed/PostCardMedia";
import { PostShareButton } from "./PostShareButton";
import { QuoteComposer } from "./QuoteComposer";
import { QuotedPostCard } from "./QuotedPostCard";
import { Sheet } from "./Sheet";
import { VerifiedBadge } from "./VerifiedBadge";
import { badgeFor } from "@/lib/verification";
import { profileMeta, timeAgo } from "@/lib/utils";
import { splitContent } from "@/lib/text";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import type { PostWithAuthor } from "@/lib/types";

/**
 * Vidéo jointe à une publication.
 *
 * Deux détails font la différence entre « la vidéo ne se lance pas » et une
 * lecture immédiate : le fragment `#t=0.1` demande la première image au lieu
 * d'un rectangle noir tant qu'on n'a pas appuyé sur play (Safari n'affiche
 * rien sans lui), et un échec de décodage devient un message lisible — un
 * `.mov` en HEVC, courant sur iPhone, ne se lit ni dans Chrome ni dans
 * Firefox, et une zone noire ne dit pas pourquoi.
 */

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
export function PostCard({
  post,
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
  onQuoted,
}: {
  post: PostWithAuthor;
  liked: boolean;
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

  /**
   * La feuille des gestes secondaires.
   *
   * Sept boutons de 44 px ne tiennent pas sur la largeur d'un téléphone :
   * la barre cassait en deux rangs, et le menu se retrouvait seul en
   * dessous. Le déclencheur vit donc dans l'en-tête, à sa place
   * habituelle, et la barre ne garde que les gestes quotidiens.
   */
  const [menuOpen, setMenuOpen] = useState(false);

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
  const color = author?.avatar_color ?? "av-sage";
  const meta = profileMeta(author?.filiere, author?.niveau);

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
      className={`${entranceClass} feed-post relative flex flex-col overflow-hidden
        border border-line-2 bg-surface/80 transition-[background-color,border-color,box-shadow]
        duration-(--d-fast) ease-(--ease-spring)
        hover:border-line-3 hover:bg-surface`}
    >
      <div className="feed-post__content min-w-0 flex-1 px-4 py-4">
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
        {/* ── En-tête ── */}
        <Motion
          role="rise"
          className="mb-3 flex items-center gap-3"
        >
          <Avatar
            name={name}
            color={color}
            src={author?.avatar_url}
            /* Un anneau, pas une lueur : le cachet se lit à son filet.
               Une ombre colorée autour de l'avatar faisait briller la
               personne vérifiée — le privilège devenait un reflet. */
            className={`size-10 text-15 ${author?.verified ? "ring-1 ring-level/50" : ""}`}
          />
          <div className="min-w-0 flex-1">
            {pseudo ? (
              <button
                type="button"
                onClick={() => onOpenProfile?.(pseudo)}
                className="group/author -ml-0.5 flex min-h-(--h-tap) flex-col
                  justify-center py-1 text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-[16px]
                  font-semibold leading-tight transition-colors group-hover/author:text-signal">
                  {name}
                  {author?.verified && (
                    <VerifiedBadge
                      tier={badgeFor(author, author?.xp ?? 0)}
                      size="inline"
                    />
                  )}
                </span>
                <span
                  className="text-13 font-normal text-chalk-3
                    transition-colors group-hover/author:text-signal/80"
                >
                  @{pseudo}
                </span>
              </button>
            ) : (
              <div className="text-13 font-semibold">{name}</div>
            )}
            <div className="mt-1 text-13 text-chalk-4">
              {meta ? `${meta} · ` : ""}
              {timeAgo(post.created_at)}
            </div>
          </div>

          {/* Le menu des gestes rares vit dans l'en-tête, comme partout
              ailleurs : la barre d'actions reste une ligne de gestes
              quotidiens, et le déclencheur ne tombe jamais seul sur un
              second rang. */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Plus d'actions sur cette publication"
            aria-haspopup="dialog"
            className="relative z-10 -mr-2 inline-flex size-11 shrink-0
              items-center justify-center rounded-(--radius-chip) text-chalk-4
              transition-colors hover:bg-surface-2 hover:text-chalk"
          >
            <Icon name="dots" size={16} />
          </button>
        </Motion>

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
          className="feed-post__text mb-3 text-[16px] leading-[1.65] break-words
            whitespace-pre-wrap text-chalk"
        >
          {splitContent(post.text).map((segment, i) =>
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
              rounded-(--radius-input) border border-dashed border-line-2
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
            geste « ouvrir la publication ». */}
        {post.link_url ? (
          <LinkPreviewCard
            url={post.link_url}
            title={post.link_title}
            description={post.link_description}
            image={post.link_image}
            site={post.link_site}
          />
        ) : null}

        {/* ── GIF : le média est du contenu, il vient après le texte. ──
            `loading="lazy"` évite de charger les GIF des posts qu'on n'a
            pas encore atteints ; `object-contain` garde le cadrage du
            fournisseur sans le rogner. L'`alt` vient de la description
            du fournisseur : un GIF sans description reste annoncé
            comme un GIF, jamais comme une image muette. */}
        {post.gif_url ? (
          <Motion role="scale">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.gif_url}
              alt={post.gif_alt || "GIF joint à la publication"}
              loading="lazy"
              decoding="async"
              className="mb-2.5 max-h-105 w-full rounded-(--radius-input)
                border border-line-2 bg-surface-2 object-contain"
            />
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
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={post.media_url}
                alt="Photo jointe à la publication"
                loading="lazy"
                decoding="async"
                className="mb-2.5 max-h-105 w-full rounded-(--radius-input)
                  border border-line-2 bg-surface-2 object-contain"
              />
            )}
          </Motion>
        ) : null}

        {/* ── Code : s'insère après le texte, à sa place dans la lecture. ── */}
        {post.has_code && (
          <Motion role="scale">
            <CodeBlock code={post.code} lang={post.lang} variant="paper" lineNumbers />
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
          className="feed-post__actions mt-1 flex flex-wrap items-center gap-0 border-t border-line/70 pt-2.5"
        >
          <button
            type="button"
            onClick={() => onToggleLike?.(post.id)}
            aria-pressed={liked}
            // Le nombre est visible : sous 2.5.3, le nom accessible doit le
            // contenir. « Aimer cette publication, 12 » se lit, se cherche
            // à la voix et garde le compte annoncé.
            aria-label={`${liked ? "Ne plus aimer cette publication" : "Aimer cette publication"}, ${likes}`}
            className={`${ACTION} ${
              liked
                ? "text-signal"
                : "text-chalk-3 hover:bg-surface-2 hover:text-chalk"
            }`}
          >
            {/* Le cœur ne « remplit » pas : il se contracte puis revient.
                Un remplissage instantané est un changement d'état ; la
                contraction est une réaction. */}
            <Motion key={String(liked)} role="pop" as="span" delay={0}>
              <Icon
                name="like"
                size={14}
                fill={liked ? "currentColor" : "none"}
                strokeWidth={liked ? 1.7 : 1.9}
              />
            </Motion>
            <span className="hidden sm:inline">J’aime</span>
            <span className="tnum">{likes}</span>
          </button>

          {/* Le nombre de commentaires est un **bouton**. Il l'était
              pendant longtemps un `<span>` : l'icône d'une bulle de
              conversation invite à cliquer, et un élément sur lequel on
              ne peut pas cliquer est un mensonge de l'interface. Il est
              donc actionnable, avec le même relief que les autres
              actions de la barre, et il annonce son effet aux lecteurs
              d'écran. */}
          <button
            type="button"
            onClick={() => onOpenComments?.(post.id)}
            /* WCAG 2.5.3 : le nom calculé doit contenir le texte visible.
               Le bouton montre un nombre nu ; « Ouvrir les 7 commentaires »
               ne contenait pas « 7 » seul sous cette forme, et une commande
               vocale « clique 7 » ne trouvait pas la cible. Le nombre ouvre
               désormais le nom, comme il ouvre l'écran. */
            aria-label={`${comments} commentaire${comments === 1 ? "" : "s"} — ouvrir le fil`}
            className={`${ACTION} text-chalk-3 hover:bg-surface-2 hover:text-chalk`}
          >
            <Icon name="comment" size={14} />
            <span className="hidden sm:inline">Commenter</span>
            <span className="tnum">{comments}</span>
          </button>

          {/* Réaction : le sélecteur s'ouvre au survol du bouton, et
              la ligne de réactions déjà posées se lit juste au-dessus.
              L'emoji affiché dans le bouton est celui du lecteur : un
              bouton qui ne montre pas son propre état oblige à ouvrir
              le sélecteur pour savoir si on a déjà réagi. */}
          <ReactionPicker
            mine={reaction ?? null}
            onPick={(emoji) => onReact?.(post.id, emoji)}
          />

          {/* Repost : ni like, ni partage. Le like dit « j'ai vu », le
              partage dit « envoie-le à quelqu'un », le repost dit « il
              fait partie de mon fil ». Le confondre avec le partage
              était le défaut d'origine : les deux sont deux gestes et
              deux destinations différentes. */}
          <button
            type="button"
            onClick={() => onRepost?.(post.id)}
            aria-pressed={reposted}
            aria-label={`${
              reposted
                ? "Retirer cette publication de ton fil"
                : "Republier dans mon fil"
            }${post.reposts ? `, ${post.reposts}` : ""}`}
            className={`${ACTION} ${
              reposted
                ? "text-ok"
                : "text-chalk-3 hover:bg-surface-2 hover:text-chalk"
            }`}
          >
            <Motion key={String(reposted)} role="rotate" as="span" delay={0}>
              <Icon name="repost" size={14} />
            </Motion>
            <span className="hidden sm:inline">
              {reposted ? "Republié" : "Republier"}
            </span>
            {post.reposts ? <span className="tnum">{post.reposts}</span> : null}
          </button>

          {/* Le signet ne parle qu'à soi : son icône suffit dans la barre,
              et il reste ainsi à portée sans ajouter un cinquième mot. */}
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
            className={`${ACTION_ICON} ${
              bookmarked
                ? "text-signal"
                : "text-chalk-4 hover:bg-surface-2 hover:text-chalk"
            }`}
          >
            <Motion key={String(bookmarked)} role="pop" as="span" delay={0}>
              <Icon
                name="bookmark"
                size={14}
                fill={bookmarked ? "currentColor" : "none"}
              />
            </Motion>
          </button>

          {/* Partager reste dans la barre : c'est le geste le plus
              courant, il ne mérite pas une feuille. */}
          <PostShareButton
            title={post.text || post.link_title || "Publication DevNet"}
            url={`${origin}/post/${post.id}`}
          />

        </Motion>

        <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Actions">
          <div className="grid gap-1 px-(--gutter) pb-2">
            {meId ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setQuoteOpen(true);
                }}
                className={MENU_ROW}
              >
                <Icon name="reply" size={18} />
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
              <Icon name="bookmark" size={18} fill={bookmarked ? "currentColor" : "none"} />
              {bookmarked ? "Retirer des signets" : "Enregistrer dans les signets"}
            </button>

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
                  <Icon name="edit" size={18} />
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
                  <Icon name="trash" size={18} />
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
      </div>
    </article>
  );
}