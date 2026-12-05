"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import type { ConnectSection } from "@/lib/connect";
import styles from "./ConnectMascot.module.css";

/**
 * Nyota, la mascotte de la tour.
 *
 * Elle n'est pas décorative : chaque section a une explication courte qui
 * rappelle la règle ou le piège de l'écran affiché. La mascotte est un volume
 * CSS unique, sans réseau, sans asset et sans script tiers. Si
 * `NEXT_PUBLIC_SPLINE_SCENE_URL` est défini, la scène Spline prend la place du
 * modèle natif sans toucher au reste.
 */
const TIPS: Record<ConnectSection, string[]> = {
  overview: [
    "Je lis les volumes et la fiabilité. Un chiffre sans période ne veut rien dire : regarde toujours la fenêtre indiquée.",
    "Le taux sans erreur est la mesure la plus honnête de la stabilité. Les visiteurs, eux, ne voient pas les moyennes.",
  ],
  accounts: [
    "La suppression est définitive. Le pseudo exact est exigé pour qu'un clic ne suffise pas.",
    "Un rôle se retire plus vite qu'il ne se rend. Vérifie qu'il reste toujours un administrateur.",
  ],
  team: [
    "Un administrateur peut tout voir. Je vérifie qu'il en reste toujours un, même quand tu retires un rôle.",
    "Les sessions actives comptent les navigateurs ouverts, pas les personnes. Ne confonds pas les deux.",
  ],
  telemetry: [
    "Une session sans erreur ne veut pas dire parfaite : elle veut dire qu'aucun événement d'erreur n'a été reçu.",
    "Les gestes fréquents disent ce que les gens font vraiment, pas ce que le produit imaginait.",
  ],
  moderation: [
    "Classer n'est pas supprimer. Les bots signalent et escaladent ; une décision reste humaine.",
    "Un signalement sans preuve est une rumeur. Ouvre la cible avant de décider.",
  ],
  system: [
    "Si la base ralentit, tout ralentit. La latence est le premier symptôme, pas le dernier.",
    "Une migration non appliquée n'est pas un détail : la fonctionnalité qui en dépend est absente, pas en panne.",
  ],
  audit: [
    "Chaque geste laisse une trace chaînée. Aucune action anonyme, même la mienne.",
    "Le journal ne juge pas. Il permet de reconstruire ce qui s'est passé, dans l'ordre.",
  ],
  bridge: [
    "Un jeton = un usage. Donne à une IA le minimum de portées, jamais le catalogue entier par confort.",
    "Le MCP expose les mêmes garde-fous que la tour. Un outil visible n'est pas un outil forcément autorisé.",
  ],
  bots: [
    "Trois bots, trois mandats. Aucun ne bannit : Atlas ouvre des incidents, Argus escalade, Pulse alerte.",
    "Un constat sans preuve est une alerte qu'on apprend à ignorer. Chaque ligne garde son indice.",
  ],
};

export function ConnectMascot({
  section,
  alert = false,
}: {
  section: ConnectSection;
  alert?: boolean;
}) {
  const [tip, setTip] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHidden(window.localStorage.getItem("devnet.connect.mascot.hidden") === "1");
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setTip(0), 0);
    return () => window.clearTimeout(timer);
  }, [section]);

  function dismiss() {
    setHidden(true);
    try {
      window.localStorage.setItem("devnet.connect.mascot.hidden", "1");
    } catch {
      /* stockage privé : la mascotte reste simplement cachée pour la session */
    }
  }

  function reopen() {
    setHidden(false);
    try {
      window.localStorage.removeItem("devnet.connect.mascot.hidden");
    } catch {
      /* sans stockage, l'état local suffit */
    }
  }

  if (!ready) return null;
  if (hidden) {
    return (
      <button
        type="button"
        onClick={reopen}
        aria-label="Rouvrir Nyota, la mascotte de la tour"
        className="fixed bottom-4 right-4 z-(--z-sticky) inline-flex size-11 items-center justify-center
          rounded-full border border-signal/50 bg-surface text-signal shadow-lg hover:bg-signal hover:text-void"
      >
        <Icon name="star" size={18} />
      </button>
    );
  }

  const script = TIPS[section] ?? TIPS.overview;
  const spline = process.env.NEXT_PUBLIC_SPLINE_SCENE_URL?.trim();

  return (
    <aside
      aria-label="Nyota, mascotte et guide de la tour"
      className="fixed bottom-4 right-4 z-(--z-sticky) w-72 rounded-(--radius-card)
        border border-line-2 bg-surface/95 p-3 shadow-xl backdrop-blur sm:w-80"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-display text-13 font-bold text-chalk">Nyota</span>
          <span className="font-mono text-11 uppercase tracking-wider text-signal">
            guide
          </span>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Masquer Nyota"
          className="inline-flex size-7 items-center justify-center rounded-full text-chalk-4 hover:bg-surface-2 hover:text-chalk"
        >
          <Icon name="close" size={13} />
        </button>
      </div>

      {spline ? (
        <div className="mt-2 overflow-hidden rounded-(--radius-input) border border-line-2 bg-ink">
          <iframe
            src={spline}
            title="Scène Spline de Nyota"
            className="h-40 w-full"
            loading="lazy"
            allow="fullscreen"
          />
        </div>
      ) : (
        <div className={`${styles.stage} mt-1`} aria-hidden="true">
          <div className={styles.float}>
            <span className={styles.sprout} />
            <span className={styles.body} />
            <span className={styles.face}>
              <span className={styles.eye} />
              <span className={styles.eye} />
            </span>
            <span className={styles.mouth} />
            {alert ? <span className={styles.alertDot} /> : null}
          </div>
          <div className={styles.shadow} />
        </div>
      )}

      <p
        role="status"
        aria-live="polite"
        className="mt-2 min-h-16 text-12 leading-relaxed text-chalk-2"
      >
        {alert ? "Je vois un signal à vérifier. " : ""}
        {script[tip]}
      </p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setTip((value) => (value + 1) % script.length)}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-(--radius-input)
            border border-line-2 px-2.5 text-11 font-semibold text-chalk-3 hover:border-signal hover:text-chalk"
        >
          <Icon name="star" size={12} />
          Explique encore
        </button>
        <span className="font-mono text-11 text-chalk-4">
          {tip + 1}/{script.length}
        </span>
      </div>
    </aside>
  );
}
