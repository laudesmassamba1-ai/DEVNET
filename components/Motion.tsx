"use client";

import { createElement, useEffect, useRef, useState, useCallback } from "react";

/* ────────────────────────────────────────────────────────────────────────────
   Motion — système de mouvement DevNet.

   Principe : `Motion` n'ajoute **aucun élément** dans le DOM. Il applique la
   classe d'animation directement sur l'élément rendu (polymorphe via `as`).

   Pourquoi c'est important : un composant d'animation qui enveloppe son
   enfant dans un `<div>` casse toutes les dispositions en flex ou grid —
   la gouttière d'un post, une ligne de liste, une cellule de grille. Le
   mouvement doit être une **propriété** de l'élément, pas un conteneur.

   Les durées, courbes et keyframes vivent dans `app/globals.css`, classées
   par intention (`entrance`, `spring`, `continuous`, `timing`). Ce fichier
   ne fait que l'orchestration : rôle, retard, cascade.
   ──────────────────────────────────────────────────────────────────────────── */

/** Rôles d'animation. Chacun correspond à une grammaire de mouvement. */
export type MotionRole =
  /** Fondu simple — pour le texte secondaire. */
  | "fade"
  /** Ascension + fondu — le défaut : un contenu qui arrive. */
  | "slide"
  /** Ascension avec léger recul — pour les panneaux et cartes. */
  | "rise"
  /** Apparition par l'échelle — pour les surfaces (sheet, carte). */
  | "scale"
  /** Émergence par le flou — la « matière » d'iOS qui se dépose, sans
      glissement. Réservé aux surfaces uniques (héros, en-têtes) : le coût
      du filtre n'est payé qu'une fois, jamais par une liste. */
  | "soft"
  /** Entrée avec une rotation de 4° — pour les marques et prompts. */
  | "rotate"
  /** Retrait — pour les éléments qui sortent. */
  | "exit"
  /** Rebond de compteur — quand une valeur numérique change. */
  | "pop"
  /** Élévation au survol. */
  | "lift"
  /** Compression au clic. */
  | "press"
  /** Rotation continue. */
  | "spin"
  /** Opacité pulsée. */
  | "pulse"
  /** Respiration (échelle + opacité). */
  | "breathe"
  /** Balayage vertical. */
  | "scan"
  /** Éclat d'une réaction posée — l'emoji qui s'appose. */
  | "burst"
  /** Refus : deux secousses, sans déplacement final. */
  | "deny"
  /** Montée d'une feuille depuis le bas du plan de travail. */
  | "sheet"
  /** Assombrissement du voile derrière une feuille. */
  | "veil"
  /** Aucune animation — utile sous `prefers-reduced-motion`. */
  | "none";

/**
 * Table des rôles → classes CSS. Volontairement déclarative.
 *
 * Les rôles d'entrée (fade, slide, rise, scale, soft, rotate) sont
 * **délibérément vides** : les apparitions décoratives ont été retirées du
 * produit — elles se répétaient d'une section à l'autre et finissaient par
 * donner l'impression d'une page qui « joue » la mise en scène. La
 * grammaire reste en place pour ne casser aucun appelant ; elle ne rend que
 * du fonctionnel : réponse au geste (press, pop, lift), chargement (spin,
 * pulse, scan), sortie (exit), états de surface (sheet, veil).
 */
const ROLE_CLASS: Record<MotionRole, string> = {
  fade: "",
  slide: "",
  rise: "",
  scale: "",
  soft: "",
  rotate: "",
  exit: "mo-exit",
  pop: "mo-pop",
  lift: "mo-lift",
  press: "mo-press",
  spin: "mo-spin",
  pulse: "mo-pulse",
  breathe: "mo-breathe",
  scan: "mo-scan",
  burst: "mo-burst",
  deny: "mo-deny",
  sheet: "mo-sheet",
  veil: "mo-veil",
  none: "",
};

/**
 * Retards par rôle, appliqués automatiquement quand aucun `delay` n'est
 * donné. C'est ce qui produit la choreographie : un enfant plus profond
 * arrive plus tard, donc l'œil suit une ligne de lecture.
 */
const ROLE_BASE_DELAY: Record<MotionRole, number> = {
  fade: 0,
  slide: 0,
  rise: 0,
  scale: 0,
  soft: 0,
  rotate: 0,
  exit: 0,
  pop: 0,
  lift: 0,
  press: 0,
  spin: 0,
  pulse: 0,
  breathe: 0,
  scan: 0,
  burst: 0,
  deny: 0,
  sheet: 0,
  veil: 0,
  none: 0,
};

export interface MotionProps {
  children?: React.ReactNode;
  /** Rôle du mouvement. */
  role?: MotionRole;
  /** Retard explicite (ms). Prioritaire sur le retard par rôle. */
  delay?: number;
  /**
   * Elemento rendu. Par défaut `div`.
   *
   * `form` est proposé parce que l'inscription multi-étapes a besoin
   * que le <form> soit lui-même animé : sans cela, il faudrait soit
   * abdiquer l'entrée, soit interdire à l'utilisateur d'appuyer sur
   * Entrée — ce qui est un défaut fonctionnel, pas un détail de style.
   *
   * `h1` et `main` sont proposés pour la même raison, en plus forte : ce
   * sont les deux balises qui portent le sens de la page. Animer un
   * `div` et le nommer `h1` à côté, ou l'inverse, casse soit le document
   * outline, soit l'animation d'entrée — et le premier est invisible pour
   * la personne qui navigue au clavier ou au lecteur d'écran.
   */
  as?: "div" | "span" | "section" | "article" | "li" | "header" | "figure" | "form" | "h1" | "h2" | "h3" | "main";
  className?: string;
  style?: React.CSSProperties;
  /** Accessibilité : lu par les lecteurs d'écran. */
  "aria-hidden"?: boolean;
  /** Pour `as="form"`. */
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  /** Bouton submit implicite, utile pour les formulaires à un champ. */
  type?: "button" | "submit" | "reset";
  /** Attributs HTML additionnels (id, role, aria-*, data-*). */
  attrs?: Record<string, unknown>;
}

/**
 * Applique un mouvement d'entrée sur l'élément lui-même.
 *
 * ```tsx
 * <Motion role="none" delay={80} as="span">…</Motion>
 * ```
 *
 * Pour une cascade, on utilise `<Stagger>` : le même mouvement, retardé
 * d'un cran par enfant.
 */
export function Motion({
  children,
  role = "slide",
  delay,
  as = "div",
  className = "",
  style,
  attrs,
  ...rest
}: MotionProps) {
  const ms = delay ?? ROLE_BASE_DELAY[role];

  // `createElement` plutôt qu'une balise dynamique : TypeScript ne peut
  // pas vérifier le type d'événement selon une balise choisie à
  // l'exécution, et un `any` ne ferait que déplacer l'erreur à
  // l'exécution. Ici le contrat reste explicite à l'appel.
  return createElement(
    as,
    {
      // Une entrée n'est jamais imbriquée dans une autre : un élément
      // animé ne transporte pas d'opacité vers ses enfants. Voir le
      // commentaire de la classe CSS « une entrée par surface ».
      className: `${role === "none" ? "" : ROLE_CLASS[role]} ${className}`
        .trim() || undefined,
      style: { ...style, animationDelay: `${ms}ms` },
      // `attrs` est étalé **avant** le reste : un `id` ou un `title`
      // passé ici doit gagner sur la valeur par défaut du composant, et
      // non l'inverse. Sans cet ordre, `Motion` acceptait `attrs` et
      // l'ignorait — un attribut qui semble écrit et ne l'est pas, la
      // pire des deux situations : le code l'affirmait et rien ne
      // se passait.
      ...attrs,
      ...rest,
    },
    children,
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Stagger — cascade d'un même mouvement sur une liste.

   Le retard est calculé par rang, mais **plafonné** : au-delà de
   `maxDelay`, les éléments restants apparaissent ensemble. Sans ce
   plafond, le vingtième élément d'un fil mettrait trois secondes à
   apparaître — l'utilisateur aurait déjà compris la page.
   ──────────────────────────────────────────────────────────────────────────── */
export function Stagger({
  children,
  /** Nombre d'enfants (reçu automatiquement par `StaggerList`). */
  index = 0,
  step = 60,
  maxDelay = 600,
  role = "rise",
  as: Tag = "div",
  className = "",
  style,
}: MotionProps & { index?: number; step?: number; maxDelay?: number }) {
  const ms = Math.min(index * step, maxDelay);

  return (
    <Tag
      className={`${ROLE_CLASS[role]} ${className}`.trim() || undefined}
      style={{ ...style, animationDelay: `${ms}ms` }}
    >
      {children}
    </Tag>
  );
}

/** Divers utilitaires pour composer une cascade à la main. */
export const cascade = (index: number, step = 60, max = 600): number =>
  Math.min(index * step, max);

/* ────────────────────────────────────────────────────────────────────────────
   CountUp — un nombre qui monte de 0 à sa valeur à l'arrivée.

   Un compteur qui apparaît déjà à sa valeur ne raconte rien : monté, il
   donne la *mesure* du chemin. S'appuie sur `useCount`, donc coupé net
   sous `prefers-reduced-motion` (la valeur s'affiche d'emblée).
   ──────────────────────────────────────────────────────────────────────── */
export function CountUp({
  value,
  durationMs = 700,
  className = "",
}: {
  value: number;
  durationMs?: number;
  className?: string;
}) {
  const current = useCount(value, durationMs);
  return <span className={className}>{current}</span>;
}

/* ────────────────────────────────────────────────────────────────────────────
   Sortie — retenir une ligne le temps de son animation de retrait.

   Une animation de sortie ne peut rien faire d'elle-même : au moment où
   React retire l'élément, il n'est plus dans le document, et une animation
   sur un élément absent ne se voit pas. Il faut donc **retarder le
   retrait** — c'est tout ce que fait `waitForExit`.

   On ne fournit pas de crochet `useExit` : un crochet par ligne est
   impossible, puisque le nombre de lignes change et que React interdit un
   nombre variable de crochets. Les pages marquent donc l'élément qui part,
   attendent, puis le retirent — trois lignes explicites, sans abstraction
   à déboguer.

   La durée est **lue dans le jeton CSS** plutôt que recopiée : si
   `--d-fast` change, l'attente suit. Une valeur recopiée ici finirait
   par diverger de l'animation, et le symptôme — un élément qui clignote ou
   qui disparaît trop tard — ne se voit pas dans le code.
   ──────────────────────────────────────────────────────────────────────────── */

/** Durée de repli si le jeton est introuvable (SSR, navigateur ancien). */
const EXIT_FALLBACK_MS = 140;

/** Lit une durée d'animation (`--d-fast`) et la rend en millisecondes. */
export function motionDuration(token: string, fallback: number): number {
  if (typeof window === "undefined" || typeof getComputedStyle !== "function") {
    return fallback;
  }

  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  if (!raw) return fallback;

  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;

  // `140ms` → 140 ; `0.14s` → 140.
  return raw.endsWith("ms") ? value : value * 1000;
}

/**
 * Attend la fin d'une animation de sortie.
 *
 * Sous `prefers-reduced-motion` il n'y a rien à attendre : l'animation est
 * neutralisée par le CSS, donc attendre ne ferait que ralentir le retrait
 * d'un délai arbitraire — le retrait devient instantané, ce qui est le but.
 */
export async function waitForExit(token = "--d-fast"): Promise<void> {
  if (typeof window === "undefined") return;

  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const ms = motionDuration(token, EXIT_FALLBACK_MS);
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/* ────────────────────────────────────────────────────────────────────────────
   useInView — anime à l'approche du regard, pas au chargement.

   Sans ça, un fil de quarante posts déclenche quarante animations à la
   navigation : la page « pulse » pendant une seconde et demie avant de
   become lisible. On n'anime que ce qui entre réellement dans le champ.
   ──────────────────────────────────────────────────────────────────────────── */
export function useInView<T extends HTMLElement = HTMLDivElement>({
  threshold = 0.08,
  rootMargin = "0px 0px -8% 0px",
  once = true,
  delay = 0,
}: {
  threshold?: number;
  rootMargin?: string;
  once?: boolean;
  delay?: number;
} = {}) {
  const [inView, setInView] = useState(false);
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Pas d'IntersectionObserver (tests, navigateurs anciens, mode
    // serveur) : on montre immédiatement. Une animation perdue vaut mieux
    // qu'un contenu invisible.
    if (typeof IntersectionObserver === "undefined") {
    // eslint-disable-next-line react-hooks/set-state-in-effect
      setInView(true);
      return;
    }

    let raf = 0;
    // Remplacée dès que l'observateur est en place ; lue par `verifier`.
    let range: () => void = () => {};

    /* Le repère est mesuré, pas déduit de l'observateur.

       Un défilement rapide, un saut d'ancre ou un changement de mise en
       page peut faire passer une carte au-dessus du champ entre deux
       cadres : l'observateur ne la voit jamais « dedans », et elle
       resterait figée à `mo-pre`, donc invisible. Ici on demande une
       seule chose — le haut de l'élément a-t-il franchi le bas du champ ?
       — ce qui couvre le cas d'entrée comme le cas de dépassement. */
    const dansLeChamp = () =>
      el.getBoundingClientRect().top < window.innerHeight;

    const verifier = () => {
      if (dansLeChamp()) {
        setInView(true);
        if (once) range?.();
      } else if (!once) {
        setInView(false);
      }
    };

    // Un rAF par rafale : sur un fil long, le défilement déclenche des
    // dizaines d'évènements par seconde.
    const surDefilement = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(verifier);
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setInView(true);
        if (once) range?.();
      } else if (!once) {
        setInView(false);
      }
    }, { threshold, rootMargin });

    range = () => {
      window.removeEventListener("scroll", surDefilement);
      window.removeEventListener("resize", surDefilement);
      observer.disconnect();
      cancelAnimationFrame(raf);
    };

    observer.observe(el);
    window.addEventListener("scroll", surDefilement, { passive: true });
    window.addEventListener("resize", surDefilement, { passive: true });
    verifier(); // déjà en vue au montage ?

    return () => range();
  }, [threshold, rootMargin, once]);

  return {
    ref,
    inView,
    /** Classes à poser : masqué avant l'entrée, ancrée après. */
    className: inView ? "" : "mo-pre",
    delay,
  };
}

/* ────────────────────────────────────────────────────────────────────────────
   usePrefersReducedMotion — laisse la décision au CSS, expose l'info
   pour les cas où le JavaScript doit en tenir compte (timers, springs).
   ──────────────────────────────────────────────────────────────────────────── */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReduced(query.matches);

    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/* ────────────────────────────────────────────────────────────────────────────
   useCount — compteur qui rejoint sa nouvelle valeur quand elle change.

   Un score qui passe de 1400 à 1820 doit être vu comme une progression,
   pas comme un saut. L'animation compte en `requestAnimationFrame` avec
   une courbe d'accélération douce, et s'arrête net si l'utilisateur
   préfère moins de mouvement.
   ──────────────────────────────────────────────────────────────────────────── */
export function useCount(target: number, durationMs = 700): number {
  const reduced = usePrefersReducedMotion();
  // Le premier chiffre affiché est le vrai. Le faire défiler depuis zéro à
  // chaque ouverture agitait la page, et montrait un score faux pendant 0,7 s.
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (reduced) {
      fromRef.current = target;
    // eslint-disable-next-line react-hooks/set-state-in-effect
      setValue(target);
      return;
    }

    const from = fromRef.current;
    const delta = target - from;
    if (delta === 0) return;

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      // `easeOutCubic` : départ rapide, arrivée douce. Un compteur
      // linéaire donne l'impression de(compiler.
      const eased = 1 - (1 - t) ** 3;
      const current = Math.round(from + delta * eased);
      setValue(current);
      // Retenu à chaque image : une cible qui change en route repart du
      // chiffre affiché. Sinon un aller-retour rapide croyait n'avoir rien à
      // faire, et le compteur restait figé sur une valeur intermédiaire.
      fromRef.current = current;

      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, durationMs, reduced]);

  return value;
}

/* ────────────────────────────────────────────────────────────────────────────
   useHoverMotion — état de survol partagé pour les cartes.

   Le survol d'une carte pilote à la fois la carte, sa bordure et son
   ombre. Passé en JS (et non en CSS pur) parce que le retard de la
   bordure est lui-même animé : le filet « rattrape » la carte.
   ──────────────────────────────────────────────────────────────────────────── */
export function useHoverMotion() {
  const [hovered, setHovered] = useState(false);
  const enter = useCallback(() => setHovered(true), []);
  const exit = useCallback(() => setHovered(false), []);
  return { hovered, enter, exit };
}