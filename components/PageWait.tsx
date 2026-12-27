"use client";

import { createPortal } from "react-dom";
import { useOutlet } from "@/lib/ui/shell-slots";

type Kind = "list" | "cards" | "split";

/**
 * L'attente d'une page.
 *
 * Des blocs calmes, à la forme de ce qui vient ; rien ne clignote. Ils
 * n'apparaissent qu'après un court délai (`.pw`) : une page déjà prête ne
 * montre jamais son attente.
 *
 * Dès que la coque est là, c'est elle qui la pose (`ShellWait`) ; ce composant
 * ne sert alors qu'à marquer la limite de chargement de la route.
 */
export function PageWait({ kind = "list" }: { kind?: Kind }) {
  const main = useOutlet("main");
  return main ? null : <Blocks kind={kind} />;
}

/** La forme de l'attente, d'après la section où l'on va. */
export function ShellWait({ pathname }: { pathname: string }) {
  const main = useOutlet("main");
  const kind: Kind = /^\/(messages|groups\/.)/.test(pathname)
    ? "split"
    : /^\/(projects|communities|stickers|shift180)/.test(pathname)
      ? "cards"
      : "list";
  return main ? createPortal(<Blocks kind={kind} />, main) : null;
}

function Blocks({ kind }: { kind: Kind }) {
  return (
    <div className={`pw pw--${kind}`} role="status" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      {Array.from({ length: kind === "split" ? 7 : kind === "cards" ? 4 : 5 }, (_, i) => (
        <div key={i} aria-hidden="true">
          <i />
          <b />
          <b />
        </div>
      ))}
    </div>
  );
}
