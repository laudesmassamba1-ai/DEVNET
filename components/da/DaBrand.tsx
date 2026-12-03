"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/**
 * La marque de la barre du haut — un carré, une bille, un mot.
 *
 * Le mot est déjà là. Au déclenchement, il se replie dans le carré :
 * « Dev » s'efface vers la gauche, « Net » suit la bille. Le carré reste
 * seul avec sa bille, qui fait un tour. Puis il trace « Dev » : un trait
 * noir part de son bord droit, et les lettres se découvrent derrière le
 * trait. La bille, elle, sort du carré, saute, atterrit au début de
 * « Net » et balaie la ligne rouge ; le mot rouge se découvre sous elle.
 * Elle finit en point, puis rentre dans le carré et y roule de nouveau.
 *
 * Rien ne bouge en permanence. Une marque qui vit en continu fatigue :
 * le repos est immobile, le geste est réservé à l'ouverture, au survol
 * et au focus. Les préférences de mouvement réduit annulent tout.
 */
type Phase =
  | "repos"
  | "repli"
  | "bille"
  | "dev"
  | "vol"
  | "net"
  | "souffle"
  | "roule";

/** Les changements de phase, en millisecondes depuis le départ. */
const CALENDRIER: ReadonlyArray<readonly [Phase, number]> = [
  ["bille", 500],
  ["dev", 1000],
  ["vol", 1650],
  ["net", 2030],
  ["souffle", 2650],
  ["roule", 3150],
  ["repos", 3950],
];

const CLE_SESSION = "devnet.brand.morph.v2";
const DUREE_INTRO = 1000;

export function DaBrand() {
  const [phase, setPhase] = useState<Phase>("repos");
  const timers = useRef<number[]>([]);
  const enCours = useRef(false);

  const linkRef = useRef<HTMLAnchorElement>(null);
  const netRef = useRef<HTMLSpanElement>(null);
  const ballRef = useRef<HTMLSpanElement>(null);
  const baseBille = useRef<{ x: number; y: number } | null>(null);

  const nettoyer = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  const jouer = useCallback(() => {
    if (enCours.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(max-width: 819px)").matches) return;

    enCours.current = true;
    try {
      sessionStorage.setItem(CLE_SESSION, "1");
    } catch {
      /* Le stockage peut être refusé : la session ne se souvient pas. */
    }
    nettoyer();
    setPhase("repli");
    timers.current = CALENDRIER.map(([suivante, moment]) =>
      window.setTimeout(() => {
        setPhase(suivante);
        if (suivante === "repos") enCours.current = false;
      }, moment),
    );
  }, [nettoyer]);

  useEffect(() => {
    let dejaVu = false;
    try {
      dejaVu = sessionStorage.getItem(CLE_SESSION) === "1";
    } catch {
      /* Le stockage peut être refusé : la marque reste utilisable. */
    }

    const intro = dejaVu ? 0 : window.setTimeout(jouer, DUREE_INTRO);
    return () => {
      if (intro) window.clearTimeout(intro);
      nettoyer();
    };
  }, [jouer, nettoyer]);

  /* Les distances du saut sont mesurées, pas supposées : la fonte, le
     suivi et la largeur du mot peuvent changer sans casser le vol. */
  useLayoutEffect(() => {
    const lien = linkRef.current;
    const net = netRef.current;
    const bille = ballRef.current;
    if (!lien || !net || !bille) return;

    const poser = () => {
      const lr = lien.getBoundingClientRect();
      const nr = net.getBoundingClientRect();
      if (!nr.width) return;

      if (!baseBille.current) {
        const br = bille.getBoundingClientRect();
        baseBille.current = {
          x: br.x + br.width / 2 - lr.x,
          y: br.y + br.height / 2 - lr.y,
        };
      }

      const base = baseBille.current;
      const depart = nr.x - lr.x - base.x;
      const arrivee = nr.x + nr.width - lr.x + 2 - base.x;
      const ligne = nr.y + nr.height - lr.y - 2 - base.y;

      lien.style.setProperty("--brand-fly-start", `${depart}px`);
      lien.style.setProperty("--brand-fly-end", `${arrivee}px`);
      lien.style.setProperty("--brand-fly-y", `${ligne}px`);
      lien.style.setProperty("--brand-fly-1", `${depart * 0.35}px`);
      lien.style.setProperty("--brand-fly-2", `${depart * 0.85}px`);
      lien.style.setProperty("--brand-fly-3", `${depart * 0.4}px`);
    };

    poser();
    const observateur = new ResizeObserver(poser);
    observateur.observe(lien);
    observateur.observe(net);

    let vivant = true;
    document.fonts?.ready.then(() => {
      if (vivant) poser();
    });

    return () => {
      vivant = false;
      observateur.disconnect();
    };
  }, []);

  return (
    <Link
      ref={linkRef}
      href="/feed"
      className={`da-topbar__wm da-brandm da-brandm--${phase}`}
      aria-label="DevNet, retour au fil"
      onPointerEnter={jouer}
      onFocus={jouer}
    >
      <span className="da-brandm__mark" aria-hidden="true">
        <span ref={ballRef} className="da-brandm__ball" />
      </span>

      <span className="da-brandm__word" aria-hidden="true">
        <span className="da-brandm__part">
          <span className="da-brandm__trace da-brandm__trace--ink" />
          <span className="da-brandm__dev">Dev</span>
        </span>
        <span className="da-brandm__part">
          <span className="da-brandm__trace da-brandm__trace--red" />
          <span ref={netRef} className="da-brandm__net">
            Net
          </span>
        </span>
      </span>
    </Link>
  );
}
