"use client";

import { FxIcon } from "@/components/flamme/FxIcon";
import { hideAnnonce, useHiddenAnnonces } from "@/lib/annonces/client";
import type { Communique } from "@/lib/annonces/model";

const LOOK = {
  info: { tone: 2, icon: "info" },
  warning: { tone: 4, icon: "mega" },
  critical: { tone: 3, icon: "shield" },
} as const;

/** Ce que l'équipe a publié depuis la console, tant qu'on ne l'a pas fermé. */
export function Communiques({ list }: { list: Communique[] }) {
  const hidden = useHiddenAnnonces();
  const shown = list.filter((one) => !hidden.includes(`note:${one.id}`)).slice(0, 2);
  if (shown.length === 0) return null;
  return (
    <div className="an-n">
      {shown.map((one) => {
        const look = LOOK[one.level] ?? LOOK.info;
        return (
          <section key={one.id} aria-label="Annonce de DevNet" style={{ "--bgc": `var(--av-${look.tone})`, "--fgc": `var(--av-${look.tone}-fg)` } as React.CSSProperties}>
            <FxIcon name={look.icon} size={22} />
            <div>
              <h2>{one.title}</h2>
              <p>{one.body}</p>
            </div>
            <button type="button" aria-label={`Fermer « ${one.title} »`} onClick={() => hideAnnonce(`note:${one.id}`)}>
              <FxIcon name="x" size={19} />
            </button>
          </section>
        );
      })}
    </div>
  );
}
