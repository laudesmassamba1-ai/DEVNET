"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon, type IconName } from "./Icon";
import { BottomNav } from "./BottomNav";
import { FloatingDock } from "./FloatingDock";
import { Loading } from "./Avatar";
import { Logo } from "./Logo";
import { Motion } from "./Motion";
import { NotificationBell } from "./NotificationBell";
import { StatusBar, StatusProvider } from "./StatusBar";
import { useSession } from "@/hooks/useSession";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { getBackFallback } from "@/lib/navigation";
import { GlobalSearch } from "@/components/GlobalSearch";
import { PublicFooter } from "@/components/PublicFooter";
import { DaShell } from "@/components/da/DaShell";

/** Navigation par clavier, comme dans un terminal : une touche, un écran. */
const KEY_FOCUS: Record<string, string> = {
  g: "/feed",
  m: "/messages",
  n: "/notifications",
  s: "/search",
  p: "/profile",
  b: "/signets",
  v: "/decouvrir",
};

/**
 * Détermine si l'élément cible reçoit du texte.
 * Couvre : INPUT, TEXTAREA, contentEditable, Monaco editor, rôle textbox/searchbox,
 * et les éditeurs custom (CodeEditor avec textarea transparent).
 */
function isTypingTarget(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  const role = el.getAttribute("role");
  if (role === "textbox" || role === "searchbox" || role === "combobox") return true;
  // Monaco editor : l'éditeur principal a la classe .monaco-editor
  if (el.closest(".monaco-editor")) return true;
  // CodeEditor maison : textarea transparent dans .code-editor
  if (el.closest(".code-editor")) return true;
  // Tout champ avec data-typing="true" (escape hatch pour composants custom)
  if (el.getAttribute("data-typing") === "true") return true;
  return false;
}

/**
 * Coquille commune aux pages protégées.
 *
 * **Deux dispositions, une seule métaphore.**
 *
 * - En dessous de 880 px : la colonne unique. Onglet de titre en haut,
 *   contenu, onglets en bas, ligne d'état — la disposition qu'on
 *   attend d'un mobile.
 * - Au-dessus : **aucune colonne de navigation** — le dock flottant
 *   (`FloatingDock`) est centré en bas de l'écran, masqué par défaut,
 *   et n'apparaît que lorsqu'on l'appelle. Le contenu occupe 100 % de
 *   la largeur : c'est la disposition d'un éditeur de code, où chaque
 *   colonne permanente est une colonne perdue.
 *
 * Le basculement passe par une requête média et non par un rendu
 * différent : le DOM doit rester unique, sinon on perd l'état, le focus et
 * la position de défilement à chaque rotation d'écran.
 *
 * **Mouvement de la coque.** La coque est le repère fixe de
 * l'application ; elle ne doit donc pas bouger quand on navigue, sinon
 * l'utilisateur perdrait le fil de l'interface. Seule l'onglet de titre
 * change — et il glisse, parce que c'est bien un onglet qu'on ouvre. Le
 * panneau de gauche n'a aucune animation d'entrée : il est *là*, comme
 * l'établi d'un atelier.
 */
export function AppShell({
  title,
  /** Chemin affiché dans la ligne d'état, ex. `~/fil`. */
  path,
  action,
  /** Pleine largeur : pour les écrans à deux volets (messages, groupe). */
  wide = false,
  /** Coque DA à trois colonnes, sans barre supérieure. */
  da = false,
  daTabs = true,
  /**
   * Immersif : la page occupe exactement le reste de la fenêtre, sans
   * défilement. C'est le mode de l'**IDE** — la coquille cesse d'être un
   * cadre qui défile et devient un simple conteneur, l'éditeur gérant son
   * propre défilement.
   *
   * Sans cela, la page défilerait sous l'éditeur : la barre d'outils
   * sortirait par le haut dès qu'on lit la fin d'un fichier, et le panneau
   * de sortie serait à mille pixels sous les yeux.
   *
   * Sur un téléphone, le mode reste non immersif : un IDE plein écran sur
   * 6 pouces de haut n'est pas un IDE, c'est une fente.
   */
  immersive = false,
  /**
   * Rail de contexte : une colonne secondaire à droite du contenu, sur les
   * écrans larges uniquement. Il ne prend jamais de place sur la colonne de
   * lecture — il occupe l'espace qui, sinon, restait vide.
   *
   * C'est la réponse à la question que posait la composition desktop :
   * agrandir la colonne de texte aurait cassé la longueur de ligne, laisser
   * l'écran vide aurait fait de 1920 px un simple centrage. Le couple
   * { contenu, rail } se compose à la place, comme le font un dépôt GitHub
   * ou une fiche linéaire.
   */
  rail,
  /**
   * Visible sans session — le profil public, par exemple.
   *
   * Une coquille d'application suppose un membre : navigation, cloche,
   * composeur. Une page partageable suppose l'inverse. Ce drapeau rend
   * une coque publique minimale (logo, connexion, pied de page) au lieu
   * de rediriger vers `/login` et de casser le lien reçu.
   */
  publicView = false,
  children,
}: {
  title?: string;
  path?: string;
  action?: React.ReactNode;
  wide?: boolean;
  da?: boolean;
  /** Faux quand la page place elle-même ses onglets de niveau 2. */
  daTabs?: boolean;
  immersive?: boolean;
  rail?: React.ReactNode;
  publicView?: boolean;
  children: React.ReactNode;
}) {
  const { session, profile, loading } = useSession();
  const router = useRouter();
  /* Le pathname est le battement du re-tampon : à chaque navigation,
     le logo de la barre se « tamponne » à nouveau et la barre de
     progression se re-trace — la navigation a un pouls. */
  const pathname = usePathname();
  const desktop = useIsDesktop();
  const backFallback = getBackFallback(pathname);

  function navigateBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    if (backFallback) router.push(backFallback);
  }

  // Raccourcis clavier. Ignorés quand on tape dans un champ : « g » dans
  // le composeur veut dire « g », pas « aller au fil ».
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && isTypingTarget(t)) return;
      // Dans la coque DA, « N » publie : c'est le raccourci écrit sur le
      // bouton. La carte historique des raccourcis ne doit pas le doubler.
      if (da && e.key.toLowerCase() === "n") return;
      const dest = KEY_FOCUS[e.key.toLowerCase()];
      if (dest) {
        e.preventDefault();
        router.push(dest);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, da]);

  useEffect(() => {
    if (!loading && !session && !publicView) router.replace("/login");
  }, [loading, session, router, publicView]);

  if (loading) {
    return (
      <div className="flex min-h-[calc(100dvh-var(--h-banner,0px))] items-center justify-center">
        <Loading label="Ouverture de la session" />
      </div>
    );
  }

  if (!session && publicView) {
    return (
      <div className="min-h-[100dvh] bg-page">
        <header className="sticky top-0 z-(--z-sticky) flex h-(--h-topbar) items-center
          justify-between border-b-(--bw-heavy) border-edge glass-strong px-(--gutter) safe-top">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Logo size={26} />
            <span className="font-display text-15 font-bold tracking-[-0.02em] leading-none">
              DevNet<span className="text-signal">.</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/register"
              className="inline-flex h-(--h-tap) items-center whitespace-nowrap rounded-(--radius-input)
                px-2 font-mono text-11 text-chalk-2 hover:text-signal max-[359px]:hidden sm:px-3 sm:text-12"
            >
              <span className="sm:hidden">S’inscrire</span>
              <span className="hidden sm:inline">Créer un compte</span>
            </Link>
            <Link
              href="/login"
              className="inline-flex h-(--h-tap) items-center whitespace-nowrap rounded-(--radius-input)
                border border-signal bg-signal px-3 font-mono text-11 font-bold text-void sm:px-4 sm:text-12"
            >
              Se connecter
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[720px] px-(--gutter) py-4">
          {children}
        </main>
        <PublicFooter />
      </div>
    );
  }

  if (!session) return null;

  /* La DA est l'habillage de l'application, pas du seul Fil — c'est ce que
     demande Laudes. Trois exceptions assumées : l'éditeur immersif (il doit
     garder 100 % de la largeur), la console d'administration (métier
     différent) et les vues publiques (un lien partagé n'a pas de session à
     encadrer).

     Le point soulevé dans la version précédente est repris ici plutôt que
     d'abandonner l'extension : `action` est passé à DaShell, donc
     « Nouveau projet », « Nouvelle conversation » et « Nouveau groupe »
     restent à l'écran. La ligne d'onglet (« DevNet / [Vue_] ») a été
     retirée sur demande de Laudes : le rail de gauche montre déjà la
     section. Le rail de contexte, lui, arrive dans la colonne
     « Inspecteur », qui porte maintenant son titre. */
  const daFrame =
    da || (!immersive && !publicView && !pathname.startsWith("/admin"));

  if (daFrame) {
    return (
      <StatusProvider>
        <DaShell rail={rail} action={action} tabs={daTabs}>
          {children}
        </DaShell>
      </StatusProvider>
    );
  }

  return (
    <StatusProvider>
      {/* La navigation de bureau est un dock flottant centré en bas : aucune
          colonne permanente — l'éditeur de code récupère 100 % de la largeur,
          et le dock ne remonte que lorsqu'on l'appelle. */}
      <div className={desktop ? "min-h-[calc(100dvh-var(--h-banner,0px))]" : ""}>
        <div className="min-w-0 flex-1">
          <header
            data-shell="topbar"
            className="sticky top-[var(--h-banner,0px)] z-(--z-sticky) relative flex
              h-(--h-topbar) items-stretch justify-between
              border-b-(--bw-heavy) border-edge glass-strong
              rounded-none safe-top"
          >
            {/* La barre de progression de navigation : tracée à chaque
                changement de route, de gauche à droite, puis rendue à
                l'écran du contenu. Une ligne fine — la coque est déjà
                là ; elle raconte juste « ça avance ». */}
            {/* Un `span` natif suffit ici : le `key={pathname}` rejoue
                la classe `mo-grow` à chaque navigation. `Motion` n'est
                intervenu que pour le retard, dont ce trait n'a pas
                besoin. */}
            <span
              key={pathname}
              aria-hidden
              className="mo-grow pointer-events-none absolute inset-x-0 bottom-0 h-0.5
                origin-left bg-signal opacity-60"
            />
            {backFallback && (
              <div className="flex items-center border-r-(--bw-thin) border-line px-1">
                <IconButton label="Retour" name="arrow-left" onClick={navigateBack} />
              </div>
            )}

            {/* La marque reste visible sur les écrans larges : elle ancre la
                barre, au lieu de laisser un chemin technique seul à gauche. */}
            <Link
              href="/feed"
              aria-label="DevNet, aller au fil"
              className="hidden shrink-0 items-center gap-2 border-r border-line
                px-3 transition-colors hover:text-signal shell:flex"
            >
              <Logo size={22} />
              <span className="font-display text-14 font-bold tracking-[-0.03em]">
                DevNet<span className="text-signal">.</span>
              </span>
            </Link>

            {/* Navigation stable sur grand écran : le dock du bas reste un
                raccourci, pas la seule porte. */}
            {!immersive && (
              <nav
                aria-label="Navigation principale"
                className="hidden items-center gap-0.5 px-2 shell:flex"
              >
                {([
                  ["/feed", "Fil", "home"],
                  ["/decouvrir", "Découvrir", "compass"],
                  ["/projects", "Projets", "folder"],
                  ["/groups", "Groupes", "groups"],
                  ["/messages", "Messages", "messages"],
                ] as const).map(([href, label, icon]) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex min-h-(--h-tap) items-center gap-1.5
                        rounded-(--radius-chip) px-2.5 text-13 font-medium
                        transition-colors ${active
                          ? "bg-surface-2 text-chalk"
                          : "text-chalk-3 hover:bg-surface-2/60 hover:text-chalk"}`}
                    >
                      <Icon name={icon} size={14} strokeWidth={active ? 2 : 1.7} />
                      <span className="hidden wide:inline">{label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}

            {title ? (
              /* Deux enfants, donc un fragment : le titre de section et
                 la recherche globale partagent la même place dans la
                 barre. Le bloc titre avait `bg-surface-2` en pleine
                 hauteur, un filet orange sur sa gauche et une icône en
                 tête — la silhouette exacte d'un champ de saisie. On
                 cliquait dedans, rien ne se passait, et le produit
                 n'avait aucune recherche globale. Le fond et le filet
                 tombent : un titre n'a pas besoin d'être creusé. La
                 recherche, elle, devient un vrai champ, à côté. */
              <>
              {/* Onglet ouvert : il partage la ligne avec le contenu, et
                 l'absence de coins le distingue de la barre qui le porte.
                 La `key` force le remontage à chaque navigation — sans elle,
                 React réutilise le nœud et l'animation ne se rejoue pas,
                 ce qui est exactement le comportement voulu d'un onglet
                 qu'on rouvre. */}
              <Motion
                key={title}
                role="slide"
                as="h1"
                className="flex min-w-0 items-center gap-2 self-center px-(--gutter)
                  text-chalk font-display text-15 font-semibold tracking-[-0.02em]"
              >
                <Icon name="file" size={12} className="shrink-0 text-chalk-4" />
                {/* Le titre cède avant les icônes : sur un écran de 320 px,
                    quatre commandes à droite laissent peu de place, et un
                    titre tronqué vaut mieux qu'une barre qui déborde. */}
                <span className="truncate">{title}</span>
              </Motion>

              {/* Recherche globale : présente sur tous les écrans non
                  immersifs, en une seule touche d'entrée. `submit` va
                  sur /search?q=…, qui existe et filtre déjà ; rien n'est
                  simulé ici. */}
              <GlobalSearch />
              </>
            ) : (
              <div className="flex flex-1 items-center gap-2.5 px-(--gutter) shell:hidden">
                <Logo size={26} className="mo-pop" key={pathname} />
                <span className="font-display text-15 font-bold
                  tracking-[-0.02em] leading-none">
                  DevNet<span className="text-signal">.</span>
                </span>
              </div>
            )}

            {!title && (
              <div className="hidden flex-1 items-center shell:flex">
                {/* Le chemin `~/fil` est un fil d'Ariane, pas le titre du
                   document. En `h1`, il doublait celui de la page — deux
                   `h1` sur /feed, et le lecteur d'écran annonçait « ~/fil »
                   comme titre avant le vrai. `nav` + `aria-label` lui garde
                   une sémantique, sans voler le niveau 1. */}
                <p className="label text-chalk-3">{path ?? "~"}</p>
              </div>
            )}

            {action && (
              <div className="flex shrink-0 items-center gap-2 border-l-(--bw-thin)
                border-line px-(--gutter)">
                {action}
              </div>
            )}

            {/* La cloche vit dans la barre de titre, **avant** l'action
                de la page, et non à côté : elle est la seule icône qui
                existe sur tous les écrans, donc elle a besoin d'une
                position stable — celle qu'occupe toujours l'action à sa
                droite. Sans cela, la cloche sauterait d'une colonne de
                quelques pixels selon les écrans, et l'œil la perdrait
                en la cherchant. */}
            <div className="flex shrink-0 items-center border-l-(--bw-thin)
              border-line px-1 sm:px-(--gutter)">
              <NotificationBell />
            </div>
          </header>

          {/* La colonne entre par une ascension de 8 px seulement : assez
              pour qu'on perçoive un changement de page, pas assez pour
              qu'on ait l'impression que la page « saute ».

              **Largeur : 560 px sur mobile, 720 px au-delà du seuil coque,
              et plus d'élargissement ensuite.** Le palier de 960 px qui
              existait au-delà de 1440 donnait des lignes de ~110 caractères
              dans le fil : lisible pour un tableau, épuisant pour un texte
              suivi. Une colonne de lecture ne s'élargit pas parce qu'un
              écran est plus grand ; les surfaces qui ont besoin de largeur
              (IDE, messagerie à deux volets) passent `wide` ou `immersive`
              et ne sont pas concernées. */}
          <div
            className={`${
              rail && desktop && !immersive && !wide
                ? /* Le rail de contexte change la géométrie du groupe, pas la
                    colonne de lecture : main reste à 720 px (décision typographique
                    documentée plus bas), mais le couple { contenu, rail } se centre
                    comme une seule composition. Sans lui, un écran de 1920 px
                    n'utilisait que 31 % de sa surface.

                    `items-start` plutôt que `items-stretch` : le rail suit la
                    page au défilement (il est collant chez l'appelant), il ne
                    doit pas s'étirer sur la hauteur d'un contenu plus long. */
                  "mx-auto flex w-full min-w-0 max-w-[1180px] items-start justify-center gap-6 px-(--gutter)"
                : "px-(--gutter)"
            }`}
          >
          <Motion
            key={path}
            role={immersive ? "none" : "slide"}
            delay={60}
            as="main"
            className={`mx-auto
              ${immersive
                ? "h-[calc(100dvh-var(--h-topbar)-var(--h-banner,0px))] w-full max-w-none overflow-hidden"
                : desktop
                  ? wide
                    ? "min-h-[calc(100dvh-var(--h-topbar)-var(--h-banner,0px))] max-w-none"
                    : "min-h-[calc(100dvh-var(--h-topbar)-var(--h-banner,0px))] w-full max-w-[720px]"
                  : "max-w-[560px] min-h-0"}
              ${immersive
                ? "pb-0"
                : desktop && !wide ? "pb-10" : desktop ? "pb-0" : "pb-[calc(var(--h-bottomnav)+var(--h-status)+var(--space-lg))]"}
              ${rail && desktop && !immersive && !wide ? "min-w-0 flex-1" : ""}`}
          >
            {children}
          </Motion>
          {rail && desktop && !immersive && !wide && (
            <div className="w-[19rem] shrink-0 pt-2">
              {rail}
            </div>
          )}
          </div>
        </div>

        {!desktop && !immersive && (
          <>
            <BottomNav isAdmin={profile?.is_admin === true} />
            <StatusBar path={path} />
          </>
        )}

        {/* Le dock de bureau : rendu une seule fois, hors du flux — fixé au
            bas, centré, au-dessus de tout le contenu (z-50). Sur mobile et
            petit écran, la barre d'onglets continue de porter la
            navigation. Dans la DA, il se retire : la colonne de gauche
            porte déjà les sections et la porte d'écriture, et le dock
            repassait par-dessus le pied de cette colonne. */}
        {desktop && !daFrame && (
          <FloatingDock isAdmin={profile?.is_admin === true} />
        )}
      </div>
    </StatusProvider>
  );
}

/**
 * Le bouton d'en-tête.
 *
 * Sa taille est **le jeton**, jamais une valeur écrite : `--h-tap` est
 * déclaré « cible tactile minimale, règle dure » dans `globals.css`, et
 * une valeur écrite ici la contourne. C'était le cas : 34 px en dur, sur
 * tous les en-têtes de l'application — le bouton le plus proche du pouce
 * était le plus petit, ce qui est l'inverse de ce qu'on veut.
 *
 * La barre fait 56 px de haut : un bouton de 44 px y entre avec 6 px de
 * respiration. Il n'y a donc pas de conflit à arbitrer.
 */
export function IconButton({
  onClick,
  name,
  label,
  dataTour,
}: {
  onClick?: () => void;
  name: IconName;
  label: string;
  /** Ancre de la prise en main — `data-tour` posé sur le bouton. */
  dataTour?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      data-tour={dataTour}
      className="glass-pill mo-press flex size-(--h-tap) items-center justify-center
        rounded-[var(--radius-pill)] border-(--bw-thin) border-line-2/40 text-chalk
        transition-[background-color,color,border-color]
        duration-(--d-fast) ease-(--ease-spring)
        hover:border-signal hover:bg-signal hover:text-void"
    >
      <Icon name={name} size={16} />
    </button>
  );
}
