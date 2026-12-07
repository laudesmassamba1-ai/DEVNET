"use client";

/**
 * L'extrait de code, en plein écran.
 *
 * Dans le fil, un bloc se lit vite : trente lignes, une largeur de
 * colonne. Un extrait plus long était donc **coupé** — on ne voyait ni la
 * fin du fichier, ni la fin d'une ligne large, et il fallait deviner ce
 * qui manquait.
 *
 * Ici, tout est là : le code entier, en largeur comme en hauteur, avec
 * ses deux défilements. Le bloc du fil ouvre cette vue au clic ; la
 * feuille se ferme au glissement, à Échap ou sur « Fermer ».
 */

import { useMemo } from "react";

import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { highlight, normalizeLang, toLines } from "@/lib/highlight";

export function CodeViewer({
  open,
  onClose,
  code,
  lang,
  filename,
}: {
  open: boolean;
  onClose: () => void;
  code: string;
  lang?: string | null;
  filename?: string;
}) {
  const key = normalizeLang(lang);
  const label = (lang ?? "").trim() || key;
  const lines = useMemo(() => toLines(highlight(code, key)), [code, key]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="wide"
      title={filename ? `${filename} — ${label}` : `Code ${label}`}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="label-micro text-chalk-3">
            {lines.length} ligne{lines.length > 1 ? "s" : ""}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-(--h-tap) items-center gap-1.5 rounded-(--radius-chip)
              border border-line-2 px-3 text-13 font-medium text-chalk
              hover:border-signal hover:text-signal"
          >
            <Icon name="close" size={14} strokeWidth={2} />
            Fermer
          </button>
        </div>
      }
    >
      {/* Deux défilements, jamais de coupe : le code se parcourt
          horizontalement comme verticalement, et le doigt ne tire pas la
          page derrière (`overscroll-contain`). */}
      <div
        className="code-viewer__pane overflow-auto overscroll-contain rounded-(--radius-card)
          border border-line-3 bg-(--color-code-bg)"
        tabIndex={0}
        role="region"
        aria-label={`Code ${label}, vue complète`}
      >
        <pre
          className="m-0 w-max min-w-full px-3.5 py-3 font-mono text-(--text-code)
            leading-(--lh-code)"
          style={{ color: "var(--color-code-plain)" }}
        >
          <code>
            {lines.map((tokens, n) => (
              <span key={n} className="block">
                <span className="code-line-no mr-3 inline-block select-none text-right">
                  {n + 1}
                </span>
                {tokens.length === 0
                  ? " "
                  : tokens.map((t, j) => (
                      <span key={j} className={`tok-${t.type}`}>
                        {t.value}
                      </span>
                    ))}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </Sheet>
  );
}
