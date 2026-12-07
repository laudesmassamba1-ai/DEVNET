"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "./Icon";
import { SectionIcon, type SectionIconName } from "./SectionIcon";
import { Logo } from "./Logo";
import { PendingStatus, usePendingVisible } from "./Pending";
import { Sheet } from "./Sheet";
import { haptic } from "@/lib/haptics";
import { useStatus } from "./StatusBar";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";

const LINKS: { href: string; label: string; icon: IconName; key: string }[] = [
  { href: "/feed", label: "Fil", icon: "feed", key: "fil" },
  { href: "/search", label: "Recherche", icon: "search", key: "recherche" },
  { href: "/groups", label: "Groupes", icon: "groups", key: "groupes" },
  { href: "/messages", label: "Messages", icon: "messages", key: "messages" },
  { href: "/profile", label: "Profil", icon: "profile", key: "profil" },
];

// Cinq destinations au maximum : au-delà, les libellés se tronquent et la
// barre cesse d'être lisible à 320 px. Les autres destinations restent
// accessibles depuis la feuille « Plus » de la barre mobile.
const MOBILE_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/feed", label: "Fil", icon: "feed" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/profile", label: "Profil", icon: "profile" },
];

const MOBILE_MORE_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/search", label: "Recherche", icon: "search" },
  { href: "/groups", label: "Groupes", icon: "groups" },
  { href: "/communities", label: "Communautés", icon: "globe" },
  { href: "/projects", label: "Projets", icon: "package" },
  { href: "/github", label: "GitHub", icon: "code" },
  { href: "/signets", label: "Signets", icon: "bookmark" },
  { href: "/notifications", label: "Notifications", icon: "notifications" },
  { href: "/moderation", label: "Modération", icon: "flag" },
  { href: "/settings", label: "Paramètres", icon: "settings" },
];

const MOBILE_INFO_LINKS: { href: string; label: string }[] = [
  { href: "/aide", label: "Aide" },
  { href: "/a-propos", label: "À propos" },
  { href: "/confidentialite", label: "Confidentialité" },
  { href: "/cgu", label: "Conditions d'utilisation" },
  { href: "/setup", label: "Diagnostic" },
];

/**
 * Barre d'onglets — l'aile basse sur mobile.
 *
 * L'onglet actif se décolle par un liseré d'accent et un fond plus clair :
 * la logique d'un onglet d'éditeur, où seul l'onglet courant quitte le
 * fond. Les libellés sont en minuscules — ce sont des onglets, pas des
 * titres.
 *
 * Au-dessus de 768 px elle cède la place à `<Sidebar>` : sur un écran large,
 * une barre fixe en bas force le regard vers le bas pour rien.
 */
/**
 * Liens de la barre latérale qui n'allaient pas dans la barre basse.
 *
 * Le dépôt est un espace de travail, pas un onglet de navigation
 * quotidienne. Il reste dans la barre latérale sur bureau et dans la
 * feuille « Plus » sur mobile.
 */
const WORKSPACE: { href: string; label: string; icon: IconName }[] = [
  { href: "/communities", label: "Communautés", icon: "globe" },
  { href: "/projects", label: "Projets", icon: "package" },
  { href: "/github", label: "GitHub", icon: "code" },
];

/**
 * Le centre de notifications, côté panneau.
 *
 * Il a déjà son point d'entrée **dans la barre de titre** — la cloche,
 * avec son compteur — et c'est là qu'il faut le trouver : une icône
 * dans une liste demande qu'on soit déjà dans le bon écran, tandis
 * qu'une cloche visible partout annonce qu'il y a quelque chose à
 * voir.
 *
 * Le lien du panneau n'est donc pas un second point d'entrée : c'est le
 * même endroit, nommé. Sur un grand écran, les liens restent dans la
 * barre latérale ; sur mobile, la feuille « Plus » rend accessibles les
 * sections qui ne tiennent pas dans la barre basse.
 *
 * Pas de compteur ici : il serait identique à celui de la cloche, et
 * deux chiffres pour la même valeur finissent par diverger.
 */
const ACTIVITY: { href: string; label: string; icon: IconName }[] = [
  // Les signets restent dans le panneau d'activité et la feuille « Plus ».
  { href: "/signets", label: "Signets", icon: "bookmark" },
  { href: "/notifications", label: "Notifications", icon: "notifications" },
  // La modération rejoint l'activité, pas l'explorateur : on ne va pas y
  // chercher du contenu, on y va traiter ce qui a été signalé sur le
  // sien.
  { href: "/moderation", label: "Modération", icon: "flag" },
  // Accès direct au panneau d'administration réservé au rôle de compte.
  { href: "/admin", label: "Admin", icon: "lock" },
];

export function BottomNav({ isAdmin }: { isAdmin: boolean }) {
  // La barre ne change pas de destinations avec le thème : Fil, Messages
  // et Profil restent, et « Plus » ouvre toutes les sections.
  const leftLinks = MOBILE_LINKS.slice(0, 2);
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive =
    MOBILE_MORE_LINKS.some((link) => pathname.startsWith(link.href)) ||
    (isAdmin && pathname.startsWith("/admin"));

  function openComposer() {
    if (pathname === "/feed") {
      window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT));
      return;
    }
    router.push("/feed?compose=1");
  }

  return (
    <nav
      data-tour="nav-main"
      data-shell="dock"
      aria-label="Navigation principale"
      data-allow-tiny
      className={`fixed inset-x-0 bottom-0 z-(--z-nav) grid
        grid-cols-5
        h-(--h-bottomnav) items-stretch border-t-(--bw-heavy)
        border-edge glass-strong pb-[env(safe-area-inset-bottom)]
        rounded-(--radius-card) shell:hidden`}
    >
      {leftLinks.map((l) => {
        const active = pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={`glass-pill relative mx-0 my-1 flex min-w-0 flex-col items-center
              justify-center gap-[4px] rounded-(--radius-chip)
              text-12 max-[340px]:text-12 font-medium tracking-[-0.02em] normal-case
              transition-[color,background-color] duration-(--d-fast)
              ease-(--ease-continuous) active:translate-y-px
              ${active
                ? "bg-surface-2 text-signal shadow-(--glass-rim)"
                : "text-chalk-4 hover:bg-surface-2/60 hover:text-chalk-2"}`}
          >
            {/* L'onglet actif est une gélule : la capsule translucide
                et son reflet suffisent à le désigner — pas de repère
                sérigraphié en plus sur une surface de verre. */}

            {/* L'icône de l'onglet actif se redresse d'un demi-trait :
                le passage de 1.6 à 2 px est le seul « gras » du jeu,
                donc il ne peut pas être contesté. La `key` rejoue le
                rebond (`mo-pop`) à chaque activation : la sélection est
                acquittée, pas seulement recolorée. */}
            <span
              key={String(active)}
              className={`flex items-center justify-center ${active ? "mo-pop" : ""}`}
              style={{
                transition: "transform var(--d-base) var(--ease-spring)",
                transform: active ? "translateY(-1px)" : "none",
              }}
            >
              <Icon name={l.icon} size={20} strokeWidth={active ? 2 : 1.8} />
            </span>

            <span className="w-full truncate text-center">{l.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => {
          haptic("medium");
          openComposer();
        }}
        aria-label="Créer une publication"
        aria-haspopup="dialog"
        className="mo-press mx-0 my-1 flex min-w-0 flex-col items-center
          justify-center gap-[4px] rounded-(--radius-chip) bg-signal
          text-12 max-[340px]:text-12 font-semibold text-void transition-opacity
          duration-(--d-fast) hover:opacity-90"
      >
        <Icon name="plus" size={20} strokeWidth={2} />
        <span className="w-full truncate text-center">Créer</span>
      </button>
      {MOBILE_LINKS.slice(2).map((l) => {
        const active = pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={`glass-pill relative mx-0 my-1 flex min-w-0 flex-col items-center
              justify-center gap-[4px] rounded-(--radius-chip)
              text-12 max-[340px]:text-12 font-medium tracking-[-0.02em] normal-case
              transition-[color,background-color] duration-(--d-fast)
              ease-(--ease-continuous) active:translate-y-px
              ${active
                ? "bg-surface-2 text-signal shadow-(--glass-rim)"
                : "text-chalk-4 hover:bg-surface-2/60 hover:text-chalk-2"}`}
          >
            {/* Même acquittement que les onglets de gauche : l'icône
                qui devient active rebondit. */}
            <span
              key={String(active)}
              className={`flex items-center justify-center ${active ? "mo-pop" : ""}`}
            >
              <Icon name={l.icon} size={20} strokeWidth={active ? 2 : 1.8} />
            </span>
            <span className="w-full truncate text-center">{l.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => setMoreOpen(true)}
        aria-label="Ouvrir les autres sections"
        aria-expanded={moreOpen}
        aria-haspopup="dialog"
        className={`glass-pill mo-press mx-0 my-1 flex min-w-0 flex-col items-center
          justify-center gap-[4px] rounded-(--radius-chip)
          text-12 max-[340px]:text-12 font-medium tracking-[-0.02em] normal-case
          transition-[color,background-color] duration-(--d-fast)
          ${moreActive || moreOpen
            ? "bg-surface-2 text-signal shadow-(--glass-rim)"
            : "text-chalk-4 hover:bg-surface-2/60 hover:text-chalk-2"}`}
      >
        <Icon name="menu" size={20} strokeWidth={1.8} />
        <span className="w-full truncate text-center">Plus</span>
      </button>
      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Toutes les sections"
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-12 text-chalk-4">Navigation</p>
          <button
            type="button"
            onClick={() => setMoreOpen(false)}
            className="min-h-(--h-tap) rounded-(--radius-input)
              px-3 text-13 text-chalk-3 hover:bg-surface-2"
          >
            Fermer
          </button>
        </div>
        <nav aria-label="Autres sections" className="grid gap-1">
          {MOBILE_MORE_LINKS.map((link) => {
            const active = pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={false}
                onClick={() => setMoreOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-(--h-tap) items-center gap-3
                  rounded-(--radius-input) px-3 text-15
                  ${active ? "bg-surface-2 text-signal" : "text-chalk-2 hover:bg-surface-2"}`}
              >
                <SectionIcon name={link.icon as SectionIconName} size={18} />
                {link.label}
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              href="/admin"
              prefetch={false}
              onClick={() => setMoreOpen(false)}
              aria-current={pathname.startsWith("/admin") ? "page" : undefined}
              className={`flex min-h-(--h-tap) items-center gap-3
                rounded-(--radius-input) px-3 text-15
                ${pathname.startsWith("/admin")
                  ? "bg-surface-2 text-signal"
                  : "text-chalk-2 hover:bg-surface-2"}`}
            >
              <Icon name="lock" size={18} />
              Administration
            </Link>
          )}
          <div className="my-2 border-t border-line-2" />
          {MOBILE_INFO_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMoreOpen(false)}
              className="flex min-h-(--h-tap) items-center gap-3
                rounded-(--radius-input) px-3 text-15 text-chalk-3
                hover:bg-surface-2"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </Sheet>
    </nav>
  );
}

/**
 * Sidebar — l'explorateur, au-dessus de 768 px.
 *
 * C'est la réponse au problème le plus visible du design mobile : à 1280 px,
 * une colonne de 520 px perdue dans le vide donne une application qui a l'air
 * cassée. Ici l'espace gagné devient un **panneau de navigation réel**, à
 * l'image de la barre latérale d'un éditeur — et la ligne d'état, qui est
 * normalement tout en bas d'un terminal, y trouve sa place naturelle.
 *
 * Le panneau est `sticky` et non `fixed` : il reste visible au défilement
 * sans se désynchroniser du flux, et il disparaît avec la page.
 */
export function Sidebar({
  path,
  isAdmin,
  onCollapse,
}: {
  path?: string;
  isAdmin: boolean;
  /** Replier le panneau. Absent, aucun bouton n'est montré. */
  onCollapse?: () => void;
}) {
  const pathname = usePathname();
  const { demo, clock } = useStatus();
  const pending = usePendingVisible();

  return (
    <nav
      data-tour="nav-main"
      data-shell="side"
      /* Une `<aside>` sans nom accessible devient un repère « complementary »
         générique — et dès qu'une page ajoute un rail de contexte, la page a
         deux repères identiques. C'est ici un vrai élément `nav` : un
         `role="navigation"` posé sur une `<aside>` serait un rôle non
         autorisé, et axe le signale. Nommer le repère le rend utilisable
         comme destination directe. */
      aria-label="Navigation des sections"
      className="sticky top-[var(--h-banner,0px)] hidden h-[calc(100dvh-var(--h-banner,0px))]
        w-59 shrink-0 flex-col rounded-(--radius-card) border-r-(--bw-heavy) border-edge
        glass shell:flex"
    >
      {/* Marque */}
      <div className="flex h-[calc(var(--h-topbar)-var(--h-safe-top))] shrink-0 items-center gap-2.5
        border-b-(--bw-thin) border-line px-4">
        <Logo size={26} className="mo-pop" key={path} />
        <span className="font-display text-17 font-bold
          tracking-[-0.02em] leading-none text-chalk">
          DevNet<span className="text-signal">.</span>
        </span>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Replier la navigation"
            title="Replier la navigation"
            className="mo-press ml-auto flex size-(--h-action) shrink-0 items-center
              justify-center rounded-[var(--radius-pill)] border-(--bw-thin) border-line-2/40 text-chalk-4
              transition-colors hover:border-signal hover:bg-signal hover:text-void"
          >
            <Icon name="chevron-left" size={14} />
          </button>
        )}
      </div>

      {/* Explorateur */}
      <div className="flex-1 overflow-y-auto py-3">
        <p className="label-micro px-4 pb-2 text-chalk-4">Explorateur</p>
        <ul>
          {LINKS.map((l) => {
            const active = pathname.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={`glass-pill relative mx-2 flex items-center gap-2.5 rounded-[var(--radius-pill)]
                    px-3.5 py-2.5 text-13
                    transition-[color,background-color] duration-(--d-fast)
                    ease-(--ease-continuous)
                    ${active
                      ? "bg-surface-2 font-semibold text-signal shadow-(--glass-rim)"
                      : "text-chalk-3 hover:bg-surface-2/60 hover:text-chalk"}`}
                >
                  <span
                    key={String(active)}
                    className={`inline-flex ${active ? "mo-pop" : ""}`}
                  >
                    <Icon name={l.icon} size={16} strokeWidth={active ? 2 : 1.6} />
                  </span>
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="label-micro px-4 pt-4 pb-2 text-chalk-4">Activité</p>
        <ul>
          {ACTIVITY.filter((l) => l.href !== "/admin" || isAdmin).map((l) => {
            const active = pathname.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={`glass-pill relative flex items-center gap-2.5 py-2.5 pl-4 pr-3
                    rounded-(--radius-input) text-13
                    transition-[color,background-color] duration-(--d-fast)
                    ease-(--ease-continuous)
                    ${active
                      ? "bg-surface-2 font-semibold text-signal"
                      : "text-chalk-3 hover:bg-surface-2/60 hover:text-chalk"}`}
                >
                  {active && (
                    <span
                      className="absolute inset-y-0 left-0 w-[3px] origin-top border-signal"
                      style={{
                        background: "var(--gradient-amber-fire)",
                        boxShadow: "var(--shadow-sh-1)",
                        animation: "enterRise var(--d-base) var(--ease-spring) both",
                      }}
                    />
                  )}
                  <Icon name={l.icon} size={16} strokeWidth={active ? 2 : 1.6} />
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="label-micro px-4 pt-4 pb-2 text-chalk-4">Espace de travail</p>
        <ul>
          {WORKSPACE.map((l) => {
            const active = pathname.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={`glass-pill relative flex items-center gap-2.5 py-2.5 pl-4 pr-3
                    rounded-(--radius-input) text-13
                    transition-[color,background-color] duration-(--d-fast)
                    ease-(--ease-continuous)
                    ${active
                      ? "bg-surface-2 font-semibold text-signal"
                      : "text-chalk-3 hover:bg-surface-2/60 hover:text-chalk"}`}
                >
                  {active && (
                    <span
                      className="absolute inset-y-0 left-0 w-[3px] origin-top border-signal"
                      style={{
                        background: "var(--gradient-amber-fire)",
                        boxShadow: "var(--shadow-sh-1)",
                        animation: "enterRise var(--d-base) var(--ease-spring) both",
                      }}
                    />
                  )}
                  <Icon name={l.icon} size={16} strokeWidth={active ? 2 : 1.6} />
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Le pied de la barre était un flux de liens monospace qui, à
          240 px de large, se repliait en trois lignes inégales : « CGU »
          tout seul, « Confidentialité » coupé en deux. Une liste verticale
          à une entrée par ligne, avec la même grille icône + libellé que
          le menu principal au-dessus — le pied devient une continuation du
          menu, pas un paragraphe de mentions. */}
      <nav
        aria-label="Informations"
        className="shrink-0 border-t-(--bw-thin) border-line py-1.5"
      >
        <ul className="flex flex-col">
          {([
            { href: "/settings", label: "Paramètres", icon: "settings" },
            { href: "/aide", label: "Aide", icon: "help" },
            { href: "/a-propos", label: "À propos", icon: "info" },
            { href: "/confidentialite", label: "Confidentialité", icon: "lock" },
            { href: "/cgu", label: "Conditions d'utilisation", icon: "file" },
            { href: "/setup", label: "Diagnostic", icon: "terminal" },
          ] as const).map((l) => (
            <li key={l.href}>
              {/* Ces pages publiques sont précachées en HTML par le service
                  worker : un `<a>` simple les rouvre hors-ligne sans payer
                  un payload RSC. */}
              <a
                href={l.href}
                className="flex min-h-8 items-center gap-2 px-4 font-mono text-12
                  text-chalk-4 transition-colors duration-(--d-fast) hover:text-chalk-2"
              >
                <Icon name={l.icon} size={11} strokeWidth={1.8} className="shrink-0" />
                <span className="truncate">{l.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* Ligne d'état : sur grand écran elle rejoint le pied du panneau,
          qui est exactement où un éditeur la place. */}
      <div className="shrink-0 border-t-(--bw-thin) border-line px-4 py-2.5">
        {path && (
          <p className="label-micro flex items-center gap-1.5 text-chalk-4">
            <Icon name="terminal" size={11} />
            <span className="truncate">{path}</span>
          </p>
        )}
        <div className="mt-1.5 flex items-center gap-2">
          {demo ? (
            /* « démo » est un état du produit, pas une action : il n'a
               jamais été cliquable, mais sa pastille orange pleine lui en
               donnait l'air, au point de se confondre avec les badges de
               non-lus. Une puce et un libellé éteint disent la même chose
               sans emprunter la grammaire de l'action. */
            <span className="label-micro flex items-center gap-1.5 text-chalk-3">
              <span
                aria-hidden="true"
                className="block size-[5px] rounded-[var(--radius-pill)] bg-signal"
              />
              démonstration
            </span>
          ) : pending ? (
            /* Le réseau travaille : le mini-logo suit le vrai temps des
               requêtes (lib/pending), sur la ligne d'état aussi. */
            <PendingStatus />
          ) : (
            <span className="label-micro flex items-center gap-1 text-phosphor">
              <span className="mode-live block size-[5px] bg-phosphor" />
              en ligne
            </span>
          )}
          <span className="label-micro tnum ml-auto text-chalk-4">{clock}</span>
        </div>

      </div>
    </nav>
  );
}
