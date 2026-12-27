"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bloomIn, bloomOut, takeSeed } from "@/lib/ui/bloom";
import { Icon } from "./Icon";

/**
 * Bottom sheet — apparaît par glissement, se ferme au swipe vers le bas.
 *
 * ## Pourquoi elle est rendue dans `document.body`
 *
 * Une modale appartient à la **fin** du document, pas à l'endroit du
 * code qui l'a créée. Deux raisons, et la seconde est la grave.
 *
 * 1. **L'ordre d'empilement.** Une feuille dans un panneau de
 *    commentaires s'y trouve dans le DOM — donc *avant* la feuille qui
 *    contient ce panneau. Deux voiles au même `z-index` se peignent
 *    dans l'ordre du document : celui du parent passe par-dessus, il
 *    intercepte les clics, et la feuille enfant devient **inutilisable**.
 *    Symptôme exact : « j'ai cliqué sur Signaler, la fenêtre s'ouvre, je
 *    ne peux rien cocher ». Aucun message d'erreur — la feuille est
 *    visible, donc tout va bien, sauf qu'elle est morte.
 *
 * 2. **Le contexte de positionnement.** `position: fixed` est calculé
 *    par rapport à son ancêtre transformé. Le panneau de commentaires
 *    est animé — donc transformé — donc la feuille à `position: fixed`
 *    qu'il contient se retrouve **encastrée** dans le panneau et
 *    tronquée par son défilement. Un portail évite les deux problèmes
 *    d'un coup.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  size = "default",
  stacked = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /**
   * Barre d'action fixe, hors de la zone qui défile.
   *
   * Un compositeur qui grandit (carte d'article, code, photo) repoussait
   * « Publier » sous le bord de l'écran : l'action existait, mais il
   * fallait deviner qu'un défilement la cachait. Avec un pied, le corps
   * défile et l'action reste à sa place.
   */
  footer?: React.ReactNode;
  /**
   * Ouvre la feuille **au-dessus d'une autre surface plein écran**.
   *
   * Un sélecteur de GIF appelé depuis l'éditeur de statut vivait sous
   * l'éditeur (feuille à 200, éditeur à 300) : elle s'ouvrait, mais
   * derrière un écran opaque. On croyait le bouton mort.
   */
  stacked?: boolean;
  /** `wide` ouvre la feuille aux outils qui ont besoin de deux colonnes
      (studio de statut) ; le reste garde la largeur de lecture. */
  size?: "default" | "wide";
}) {
  const [dragY, setDragY] = useState(0);
  /** Le portail ne peut être posé qu'après le montage côté client. */
  const [monte, setMonte] = useState(false);
  const [swiping, setSwiping] = useState(false);
  const [startY, setStartY] = useState(0);

  // Verrouille le scroll derrière la sheet
  useLayoutEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMonte(true);
  }, []);

  // Fermeture au clavier
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  function handleTouchStart(e: React.TouchEvent) {
    setStartY(e.touches[0].clientY);
    setSwiping(true);
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (!swiping) return;
    const dy = e.touches[0].clientY - startY;
    setDragY(dy > 0 ? dy : dy * 0.2);
  }

  function handleTouchEnd() {
    setSwiping(false);
    if (dragY > 110) {
      onClose();
    }
    setDragY(0);
  }

  if (!open) return null;

  // Le portail n'existe pas pendant le rendu serveur : on attend le
  // premier montage pour le poser. Sans cette garde, `document` serait
  // lu sur le serveur et le rendusequent échouerait sur la moitié des
  // pages — celles qui rendent une feuille ouverte au premier rendu.
  if (typeof document === "undefined" || !monte) return null;

  const body = (
    <>
      <div className="mx-auto my-[13px] h-[5px] w-11 rounded-[var(--radius-pill)] bg-chalk-2 opacity-40 md:invisible md:my-1.5" />
      <div className="mb-[1.15rem] flex items-start justify-between gap-3">
        <h2 className="font-display text-20 font-bold tracking-[-0.02em]">
          {title}
        </h2>
        {/* Une feuille se ferme au glissement, au voile ou à Échap. Ces
            trois gestes ne se devinent pas : sans bouton visible, un
            lecteur d'écran ou une main peu sûre reste coincé dedans. */}
        <button
          type="button"
          onClick={onClose}
          aria-label={`Fermer ${title}`}
          className="-mr-2 -mt-2 inline-flex size-(--h-tap) shrink-0 items-center justify-center
            rounded-(--radius-chip) text-chalk-3 transition-colors hover:bg-surface-2 hover:text-chalk"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      {children}
    </>
  );

  return createPortal(
    <Bloom
      className={`overlay-veil fixed inset-0 flex items-end justify-center md:items-center md:p-6 ${
        stacked ? "z-(--z-modal-stacked)" : "z-(--z-sheet)"
      }`}
      onClick={onClose}
    >
      <div
        className={`w-full ${size === "wide" ? "max-w-[760px]" : "max-w-[520px]"}`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{
            transform: `translateY(${dragY}px)`,
            transition: swiping
              ? "none"
              : "transform var(--d-slow) var(--ease-spring)",
          }}
          className={`sheet-glass depth-panel max-h-[92vh] w-full
            rounded-t-[calc(var(--radius-card)+8px)] border border-b-0 border-edge
            md:max-h-[86vh] md:rounded-[calc(var(--radius-card)+8px)] md:border-b
            px-[1.3rem] shadow-(--shadow-sh-1) ${
              footer
                ? "flex flex-col overflow-hidden pb-0"
                : "overflow-y-auto pb-10 md:pb-6"
            }`}
        >
          {footer ? (
            <>
              <div className="-mr-2 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pr-2">
                {body}
              </div>
              <div className="shrink-0 border-t border-line/70 bg-surface pb-4 pt-3">
                {footer}
              </div>
            </>
          ) : (
            body
          )}
        </div>
      </div>
    </Bloom>,
    document.body,
  );
}

/** Le voile et sa surface : la feuille éclôt du bouton touché, et y retourne. */
function Bloom({ className, onClick, children }: { className: string; onClick: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const veil = ref.current;
    const panel = veil?.querySelector<HTMLElement>("[role='dialog']");
    if (!veil || !panel) return;
    const from = takeSeed();
    const stop = bloomIn(panel, from);
    return () => {
      stop();
      bloomOut(veil, panel, from);
    };
  }, []);
  return (
    <div ref={ref} className={className} onClick={onClick} role="presentation">
      {children}
    </div>
  );
}