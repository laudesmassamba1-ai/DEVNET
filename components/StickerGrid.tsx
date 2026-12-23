"use client";

/**
 * Grille de stickers : le catalogue, et la collection.
 *
 * ## Un clic, deux destinations
 *
 * Un sticker est un média qu'on **envoie** ou qu'on **garde**. Les deux
 * gestes méritent le même point d'entrée : on touche une vignette, et
 * l'action apparaît — envoyer, ou mettre dans la collection. Envoyer
 * directement au premier clic était plus rapide, mais retirait le second
 * geste : celui qui consiste à garder un sticker pour plus tard.
 *
 * ## La collection est personnelle, et elle survit au catalogue
 *
 * Un sticker de la maison n'appartient à personne : on ne peut pas le
 * retirer, mais on peut le garder. La collection est donc une liste
 * d'identifiants, pas une colonne sur le sticker : elle accueille les
 * stickers de la maison comme les siens.
 */

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { StickerFace } from "@/components/StickerFace";
import { fetchStickers, saveSticker, type StickerRowView } from "@/lib/stickers";
import { useToast } from "@/components/Toast";

type Tab = "catalogue" | "collection";

export function StickerGrid({
  onPick,
  /** Le parent veut savoir ce qui a changé, pour rafraîchir sa propre liste. */
  onSavedChange,
  /** Changer cette valeur recharge la grille — après une création, par exemple. */
  reloadKey = 0,
  /**.Types proposés. Par défaut : tous. */
  kinds,
}: {
  onPick: (sticker: StickerRowView) => void;
  onSavedChange?: (sticker: StickerRowView, saved: boolean) => void;
  reloadKey?: number;
  kinds?: StickerRowView["kind"][];
}) {
  const toast = useToast();
  const [rows, setRows] = useState<StickerRowView[] | null>(null);
  const [tab, setTab] = useState<Tab>("catalogue");
  const [selected, setSelected] = useState<StickerRowView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchStickers().then((next) => {
      if (alive) setRows(next);
    });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  /* Le sticker sélectionné suit la collection : si on le retire pendant
     qu'il est ouvert, la vignette doit dire « pas gardé » sans
     rechargement. */
  const current = selected
    ? rows?.find((row) => row.id === selected.id) ?? null
    : null;

  function allowed(row: StickerRowView): boolean {
    return !kinds || kinds.includes(row.kind);
  }

  const kept = (rows ?? []).filter((row) => row.saved && allowed(row));
  const shown = tab === "collection" ? kept : (rows ?? []).filter(allowed);

  async function toggle() {
    if (!current || busy) return;
    const next = !current.saved;
    setBusy(true);
    const result = await saveSticker(current.id, next);
    setBusy(false);
    if (!result.ok) {
      toast(result.error, "err");
      return;
    }
    setRows((previous) =>
      (previous ?? []).map((row) =>
        row.id === current.id ? { ...row, saved: result.value.saved } : row,
      ),
    );
    onSavedChange?.(current, result.value.saved);
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="Origine des stickers"
        className="mb-3 grid grid-cols-2 gap-1 rounded-(--radius-input) border border-line-2 bg-surface-2 p-1"
      >
        {([
          ["catalogue", "Catalogue"],
          ["collection", `Ma collection${kept.length > 0 ? ` (${kept.length})` : ""}`],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => {
              setTab(value);
              setSelected(null);
            }}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-(--radius-chip) text-13 font-semibold transition-colors ${
              tab === value ? "bg-surface text-chalk shadow-sh-1" : "text-chalk-3 hover:text-chalk"
            }`}
          >
            {value === "collection" ? <Icon name="bookmark" size={13} /> : null}
            {label}
          </button>
        ))}
      </div>

      {rows === null && (
        <div className="grid grid-cols-4 gap-2" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, index) => (
            <span
              key={index}
              className="mo-pulse block aspect-square rounded-(--radius-input) bg-surface-2"
            />
          ))}
        </div>
      )}

      {rows !== null && shown.length === 0 && (
        <div className="rounded-(--radius-input) border border-line-2 bg-surface-2 px-3.5 py-3">
          <p className="text-13 font-semibold text-chalk">
            {tab === "collection"
              ? "Ta collection est vide."
              : "Aucun sticker dans ton catalogue."}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-chalk-2">
            {tab === "collection"
              ? "Touche un sticker du catalogue pour le garder ici."
              : "Crée ton premier sticker à partir d'une image : un sticker est un média, pas un emoji."}
          </p>
        </div>
      )}

      {rows !== null && shown.length > 0 && (
        <ul className="dn-stk-grid grid grid-cols-3 gap-2">
          {shown.map((sticker) => {
            const isSelected = current?.id === sticker.id;
            return (
              <li key={sticker.id}>
                <button
                  type="button"
                  onClick={() => setSelected(sticker)}
                  aria-pressed={isSelected}
                  aria-label={`Choisir le sticker ${sticker.name}`}
                  className={`relative flex aspect-square w-full items-center justify-center
                    rounded-(--radius-input) border bg-surface-2
                    transition-[border-color,transform] duration-(--d-fast)
                    hover:border-signal active:translate-y-px
                    ${isSelected ? "border-signal" : "border-line-2"}`}
                >
                  <StickerFace
                    kind={sticker.kind}
                    glyph={sticker.glyph}
                    fg={sticker.fg}
                    bg={sticker.bg}
                    assetId={sticker.id}
                    builtin={sticker.builtin}
                    dataUrl={sticker.dataUrl}
                    size={52}
                    alt={sticker.name}
                  />
                  {sticker.saved ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center
                        rounded-full bg-signal text-void"
                    >
                      <Icon name="bookmark" size={11} fill="currentColor" />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {current ? (
        <div
          role="group"
          aria-label={`Actions sur le sticker ${current.name}`}
          className="mt-3 rounded-(--radius-input) border border-line-2 bg-surface-2 p-2"
        >
          <p className="truncate px-1 text-12 text-chalk-3">{current.name}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onPick(current)}
              className="mo-press inline-flex min-h-11 flex-1 items-center justify-center gap-2
                rounded-(--radius-chip) bg-signal px-3 text-13 font-bold text-void"
            >
              <Icon name="send" size={14} />
              Envoyer
            </button>
            <button
              type="button"
              onClick={() => void toggle()}
              disabled={busy}
              aria-pressed={current.saved}
              className="mo-press inline-flex min-h-11 flex-1 items-center justify-center gap-2
                rounded-(--radius-chip) border border-line-3 bg-surface px-3
                text-13 font-semibold text-chalk-2 hover:border-signal hover:text-signal
                disabled:opacity-50"
            >
              <Icon
                name={current.saved ? "bookmark" : "plus"}
                size={14}
                fill={current.saved ? "currentColor" : "none"}
              />
              {current.saved ? "Retirer de la collection" : "Ajouter à la collection"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
