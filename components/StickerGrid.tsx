"use client";

import { useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { StickerFace } from "@/components/StickerFace";
import { useToast } from "@/components/Toast";
import { haptic } from "@/lib/haptics";
import { houseStickerUrl, STICKER_PACKS } from "@/lib/sticker-catalog";
import { fetchStickers, saveSticker, type StickerRowView } from "@/lib/stickers";
import { SlideMark } from "@/components/flamme/SlideMark";

/**
 * La planche de stickers.
 *
 * Toucher un sticker l'envoie, tout de suite : c'est un geste, pas un
 * formulaire. Le garder est l'autre geste, plus rare — un appui long, un
 * clic droit, ou l'étoile de la vignette au survol et au clavier.
 *
 * Les planches vont des plus proches aux plus générales : les récents, les
 * gardés, les siens, puis la maison.
 */
const RECENT_KEY = "devnet:stickers:recents:v1";
const LONG_PRESS_MS = 420;

type Tab = "recents" | "gardes" | "miens" | (typeof STICKER_PACKS)[number]["id"];

function readRecents(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function StickerGrid({
  onPick,
  onSavedChange,
  onCreate,
  reloadKey = 0,
  kinds,
}: {
  onPick: (sticker: StickerRowView) => void;
  /** Le parent veut savoir ce qui a changé, pour rafraîchir sa propre liste. */
  onSavedChange?: (sticker: StickerRowView, saved: boolean) => void;
  /** Ouvre le créateur, depuis la planche « Les miens ». */
  onCreate?: () => void;
  /** Changer cette valeur recharge la planche — après une création. */
  reloadKey?: number;
  /** Types proposés. Par défaut : tous. */
  kinds?: StickerRowView["kind"][];
}) {
  const toast = useToast();
  const [rows, setRows] = useState<StickerRowView[] | null>(null);
  const [recents, setRecents] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("okapi");
  const press = useRef<{ timer: number; long: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchStickers().then((next) => {
      if (!alive) return;
      const usable = next.filter((row) => row.status === "actif" && (!kinds || kinds.includes(row.kind)));
      const last = readRecents().filter((id) => usable.some((row) => row.id === id));
      setRows(usable);
      setRecents(last);
      if (reloadKey > 0) setTab("miens");
      else if (last.length >= 4) setTab("recents");
    });
    return () => {
      alive = false;
    };
    // `kinds` est une liste littérale chez l'appelant : elle ne change pas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const all = rows ?? [];
  const shown =
    tab === "recents"
      ? recents.flatMap((id) => all.find((row) => row.id === id) ?? [])
      : tab === "gardes"
        ? all.filter((row) => row.saved)
        : tab === "miens"
          ? all.filter((row) => row.mine || (!row.builtin && row.visibility === "public"))
          : all.filter((row) => row.builtin && row.pack === tab);

  const tabs: { id: Tab; label: string; icon?: "timer" | "star" | "edit"; cover?: string }[] = [
    ...(recents.length > 0 ? [{ id: "recents" as const, label: "Récents", icon: "timer" as const }] : []),
    { id: "gardes", label: "Gardés", icon: "star" },
    { id: "miens", label: "Créés", icon: "edit" },
    ...STICKER_PACKS.map((pack) => ({ id: pack.id, label: pack.label, cover: pack.cover })),
  ];

  function pick(sticker: StickerRowView) {
    haptic("medium");
    const next = [sticker.id, ...recents.filter((id) => id !== sticker.id)].slice(0, 20);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* stockage plein : les récents ne sont qu'un raccourci. */
    }
    onPick(sticker);
  }

  async function keep(sticker: StickerRowView) {
    const next = !sticker.saved;
    const place = (saved: boolean) =>
      setRows((prev) => prev?.map((row) => (row.id === sticker.id ? { ...row, saved } : row)) ?? prev);
    place(next);
    haptic("light");
    const result = await saveSticker(sticker.id, next);
    if (!result.ok) {
      place(!next);
      toast(result.error, "err");
      return;
    }
    toast(next ? "Gardé dans tes stickers" : "Retiré de tes stickers gardés");
    onSavedChange?.(sticker, result.value.saved);
  }

  const endPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
  };

  return (
    <div className="stkp">
      <div className="stkp-tabs" role="tablist" aria-label="Planches de stickers" data-overflow-ok>
          <SlideMark on={tab} tone="var(--s2)" />
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-label={item.label}
            title={item.label}
            onClick={() => setTab(item.id)}
          >
            {item.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={houseStickerUrl(item.cover)} alt="" width={30} height={30} />
            ) : (
              <FxIcon name={item.icon ?? "star"} size={21} />
            )}
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="stkp-grid" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className="stkp-wait" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="stkp-empty">
          <p>
            {tab === "gardes"
              ? "Appuie longtemps sur un sticker pour le garder ici."
              : tab === "miens"
                ? "Tu n'as pas encore créé de sticker."
                : "Cette planche n'est pas disponible."}
          </p>
          {tab === "miens" && onCreate ? (
            <button type="button" className="btn-flamme" onClick={onCreate}>
              Créer un sticker
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="stkp-grid" key={tab}>
          {shown.map((sticker, i) => (
            <li key={sticker.id} style={{ "--i": Math.min(i, 15) } as React.CSSProperties}>
              <button
                type="button"
                className="stkp-one"
                aria-label={sticker.name}
                title={sticker.name}
                onPointerDown={() => {
                  endPress();
                  const state = { long: false, timer: 0 };
                  state.timer = window.setTimeout(() => {
                    state.long = true;
                    void keep(sticker);
                  }, LONG_PRESS_MS);
                  press.current = state;
                }}
                onPointerUp={endPress}
                onPointerLeave={endPress}
                onPointerCancel={endPress}
                onContextMenu={(event) => event.preventDefault()}
                onClick={() => {
                  if (press.current?.long) {
                    press.current = null;
                    return;
                  }
                  pick(sticker);
                }}
              >
                <StickerFace
                  kind={sticker.kind}
                  glyph={sticker.glyph}
                  fg={sticker.fg}
                  bg={sticker.bg}
                  assetId={sticker.id}
                  builtin={sticker.builtin}
                  dataUrl={sticker.dataUrl}
                  size={84}
                  motion="hover"
                />
              </button>
              <button
                type="button"
                className="stkp-keep"
                aria-pressed={sticker.saved}
                aria-label={sticker.saved ? `Ne plus garder ${sticker.name}` : `Garder ${sticker.name}`}
                onClick={() => void keep(sticker)}
              >
                <FxIcon name="star" size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
