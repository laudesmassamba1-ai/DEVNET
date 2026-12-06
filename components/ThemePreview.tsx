"use client";

/**
 * La fenêtre de prévisualisation d'un thème.
 *
 * Une miniature du fil DevNet — barre haute, repères du jour, une
 * publication avec son bloc de code, la barre basse — peinte **avec les
 * vrais jetons** du thème qu'elle présente : la racine porte
 * `data-theme={id}`, et le miroir d'alias de `globals.css` relit les
 * utilitaires dans la portée. Ce que l'œil voit ici est donc ce que
 * l'écran peindra — pas une illustration qui pourrait dériver.
 *
 * Le contenu de la maquette est décoratif (d'où `aria-hidden`) : le nom
 * et la description du thème, eux, sont portés par `components/ThemePicker`.
 */
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import type { ThemeId } from "@/lib/themes";

export function ThemePreview({
  theme,
  className = "",
}: {
  theme: ThemeId;
  className?: string;
}) {
  return (
    <div
      data-theme={theme}
      aria-hidden="true"
      className={`overflow-hidden rounded-(--radius-card) border border-line-2 bg-page shadow-sh-1 ${className}`}
    >
      {/* Barre haute : la marque, la recherche, la cloche. */}
      <div className="flex items-center gap-2 border-b border-line-2 bg-surface px-3 py-2">
        <Logo size={16} className="shrink-0" />
        <span className="font-display text-13 font-bold tracking-[-0.03em] text-chalk">
          DevNet<span className="text-signal">.</span>
        </span>
        <span className="ml-auto flex items-center gap-2.5 text-chalk-3">
          <Icon name="search" size={14} />
          <span className="relative">
            <Icon name="notifications" size={14} />
            <span
              className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-signal"
            />
          </span>
        </span>
      </div>

      {/* Les repères du jour : la donnée en mono, les chiffres en display. */}
      <div className="tp-metrics flex items-start gap-4 px-3 py-2.5">
        <div className="shrink-0">
          <p className="whitespace-nowrap font-mono text-12 text-chalk-3">Preuves · 7 j</p>
          <p className="font-display text-18 font-bold tabular-nums text-chalk">3</p>
        </div>
        <div className="shrink-0">
          <p className="whitespace-nowrap font-mono text-12 text-chalk-3">Ta marche</p>
          <p className="font-display text-18 font-bold tabular-nums text-chalk">—</p>
        </div>
        <div className="shrink-0">
          <p className="whitespace-nowrap font-mono text-12 text-chalk-3">XP</p>
          <p className="font-display text-18 font-bold tabular-nums text-signal">140</p>
        </div>
      </div>

      {/* Une publication : auteur, texte, code, actions. */}
      <div className="mx-3 rounded-(--radius-card) border border-line-2 bg-surface p-3">
        <div className="flex items-center gap-2">
          <span className="tp-avatar flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-(--radius-chip)">
            <svg viewBox="0 0 68 68" className="size-full" aria-hidden="true">
              <rect width="68" height="68" fill="var(--av-3)" />
              <path d="M10 58 34 10l24 48Z" fill="var(--av-3-fg)" />
              <rect x="10" y="10" width="14" height="14" fill="var(--av-3-ink)" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-13 font-semibold text-chalk">
              Priscille L.
              <Icon name="verified" size={11} className="text-signal" />
            </p>
            <p className="truncate font-mono text-12 text-chalk-3">@extends08 · 1 j</p>
          </div>
        </div>

        <p className="mt-2 text-12 leading-relaxed text-chalk-2">
          Tip SQL : DISTINCT ON garde la dernière ligne par entité, sans
          trois GROUP BY imbriqués.
        </p>

        <div className="mt-2 rounded-(--radius-chip) border border-line-2 bg-code-bg p-2 font-mono text-12">
          <p>
            <span className="text-code-comment">1 </span>
            <span className="text-code-keyword">SELECT</span>{" "}
            <span className="text-code-type">DISTINCT ON</span>{" "}
            <span className="text-code-plain">(user_id)</span>
          </p>
          <p>
            <span className="text-code-comment">2 </span>
            <span className="text-code-keyword">FROM</span>{" "}
            <span className="text-code-string">sessions</span>
          </p>
          <p>
            <span className="text-code-comment">3 </span>
            <span className="text-code-keyword">ORDER BY</span>{" "}
            <span className="text-code-prop">created_at</span>{" "}
            <span className="text-code-function">DESC</span>
          </p>
        </div>

        <div className="mt-2.5 flex items-center gap-3 text-12 text-chalk-3">
          <span className="flex items-center gap-1">
            <Icon name="heart" size={12} /> 1
          </span>
          <span className="flex items-center gap-1">
            <Icon name="comment" size={12} /> 0
          </span>
          <span className="ml-auto flex items-center gap-0.5 font-semibold text-signal">
            Lire <Icon name="chevron-right" size={12} />
          </span>
        </div>
      </div>

      {/* Barre basse : cinq destinations, la publication au centre. */}
      <div className="tp-dock mt-2.5 flex items-center justify-between border-t border-line-2 bg-surface px-2 pb-2.5 pt-2">
        <span className="tp-tab-on flex flex-col items-center gap-1 text-chalk-3">
          <Icon name="feed" size={15} />
          <span className="text-12">Fil</span>
        </span>
        <span className="flex flex-col items-center gap-1 text-chalk-3">
          <Icon name="compass" size={15} />
          <span className="text-12">Explorer</span>
        </span>
        <span className="flex flex-col items-center gap-1">
          <span className="tp-fab flex size-8 items-center justify-center rounded-(--radius-input) bg-signal text-void shadow-action">
            <Icon name="plus" size={15} strokeWidth={2.5} />
          </span>
          <span className="text-12 text-signal">Créer</span>
        </span>
        <span className="flex flex-col items-center gap-1 text-chalk-3">
          <Icon name="messages" size={15} />
          <span className="text-12">Messages</span>
        </span>
        <span className="flex flex-col items-center gap-1 text-chalk-3">
          <Icon name="profile" size={15} />
          <span className="text-12">Profil</span>
        </span>
      </div>
    </div>
  );
}