"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { frugal, StickerFace } from "@/components/StickerFace";
import { useToast } from "@/components/Toast";
import { haptic } from "@/lib/haptics";
import { houseStickerUrl, matchesSticker, STICKER_PACKS } from "@/lib/sticker-catalog";
import { fetchStickers, saveSticker, type StickerRowView } from "@/lib/stickers";

/**
 * Les planches de stickers, sur le modèle d'une messagerie.
 *
 * Tout est dans une seule liste qui défile : récents, favoris, créés, puis les
 * planches de DevNet. La rangée d'icônes suit le défilement et y saute.
 * Toucher un sticker l'envoie ; un appui long, ou l'étoile au survol et au
 * clavier, le met en favori.
 */
const RECENT_KEY = "devnet:stickers:recents:v1";
const LONG_PRESS_MS = 420;

type Section = { id: string; label: string; icon?: "timer" | "star" | "edit"; cover?: string; list: StickerRowView[] };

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
  onCreate,
  reloadKey = 0,
}: {
  onPick: (sticker: StickerRowView) => void;
  /** Ouvre le créateur, depuis la première case. */
  onCreate?: () => void;
  /** Changer cette valeur recharge la planche, après une création. */
  reloadKey?: number;
}) {
  const toast = useToast();
  const [rows, setRows] = useState<StickerRowView[] | null>(null);
  /* Lus à l'ouverture : un envoi ne déplace pas les cases sous le doigt. */
  const [recents, setRecents] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  /** Un saut est en cours : la rangée reste sur la planche demandée. */
  const jump = useRef(0);
  const press = useRef<{ timer: number; long: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchStickers().then((next) => {
      if (!alive) return;
      setRows(next.filter((row) => row.status === "actif"));
      setRecents(readRecents());
    });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  /* Les images fixes sont légères (660 Ko en tout) : on les charge d'avance,
     pour qu'un saut de planche ne tombe pas sur des cases vides. */
  useEffect(() => {
    if (!rows || frugal()) return;
    const files = rows.flatMap((row) => row.builtin ?? []);
    const timer = window.setInterval(() => {
      for (const file of files.splice(0, 12)) new Image().src = houseStickerUrl(file);
      if (files.length === 0) window.clearInterval(timer);
    }, 80);
    return () => window.clearInterval(timer);
  }, [rows]);

  const sections = useMemo<Section[]>(() => {
    const all = rows ?? [];
    const byId = new Map(all.map((row) => [row.id, row]));
    return [
      { id: "recents", label: "Récents", icon: "timer" as const, list: recents.flatMap((id) => byId.get(id) ?? []).slice(0, 16) },
      { id: "favoris", label: "Favoris", icon: "star" as const, list: all.filter((row) => row.saved) },
      { id: "crees", label: "Créés", icon: "edit" as const, list: all.filter((row) => row.mine || (!row.builtin && row.visibility === "public")) },
      ...STICKER_PACKS.map((pack) => ({ ...pack, list: all.filter((row) => row.builtin && row.pack === pack.id) })),
    ].filter((section) => section.list.length > 0);
  }, [rows, recents]);

  const asked = query.trim();
  const found = asked ? (rows ?? []).filter((row) => matchesSticker(row, asked)) : null;
  const open = sections.some((section) => section.id === current) ? current : (sections[0]?.id ?? "");

  function follow() {
    const box = scroller.current;
    if (!box || jump.current) return;
    let at = "";
    for (const node of box.querySelectorAll<HTMLElement>("[data-pack]")) {
      if (node.offsetTop - box.scrollTop <= 24) at = node.dataset.pack ?? "";
    }
    // Tout en bas, la dernière planche peut être trop courte pour monter.
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) at = sections.at(-1)?.id ?? at;
    if (at) setCurrent(at);
  }

  function goTo(id: string) {
    const box = scroller.current;
    const node = box?.querySelector<HTMLElement>(`[data-pack="${id}"]`);
    if (!box || !node) return;
    setCurrent(id);
    window.clearTimeout(jump.current);
    jump.current = window.setTimeout(() => {
      jump.current = 0;
    }, 150);
    // Sans défilement : traverser mille stickers pour en voir douze serait long.
    box.scrollTop = node.offsetTop;
  }

  function pick(sticker: StickerRowView) {
    haptic("medium");
    const next = [sticker.id, ...readRecents().filter((id) => id !== sticker.id)].slice(0, 24);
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
    toast(next ? "Ajouté aux favoris" : "Retiré des favoris");
  }

  const endPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
  };

  const cell = (sticker: StickerRowView) => (
    <li key={sticker.id}>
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
          size={72}
          motion="play"
        />
      </button>
      <button
        type="button"
        className="stkp-keep"
        aria-pressed={sticker.saved}
        aria-label={sticker.saved ? `Retirer ${sticker.name} des favoris` : `Mettre ${sticker.name} en favori`}
        onClick={() => void keep(sticker)}
      >
        <FxIcon name="star" size={15} />
      </button>
    </li>
  );

  return (
    <div className="stkp">
      <div className="stkp-find">
        <FxIcon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Chercher un sticker"
          placeholder="Chercher un sticker"
          enterKeyHint="search"
        />
        {query ? (
          <button type="button" aria-label="Effacer la recherche" onClick={() => setQuery("")}>
            <FxIcon name="x" size={16} />
          </button>
        ) : null}
      </div>

      {found ? null : (
        <div className="stkp-tabs" role="group" aria-label="Planches de stickers" data-overflow-ok>
          <SlideMark on={open} tone="var(--s2)" />
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              aria-pressed={open === section.id}
              aria-label={section.label}
              title={section.label}
              onClick={() => goTo(section.id)}
            >
              {section.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={houseStickerUrl(section.cover)} alt="" width={26} height={26} />
              ) : (
                <FxIcon name={section.icon ?? "star"} size={20} />
              )}
            </button>
          ))}
        </div>
      )}

      {/* Le geste de fermeture de la feuille ne doit pas prendre le défilement. */}
      <div className="stkp-scroll" ref={scroller} onScroll={follow} onTouchStart={(event) => event.stopPropagation()}>
        {rows === null ? (
          <div className="stkp-grid" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="stkp-wait" />
            ))}
          </div>
        ) : found ? (
          found.length > 0 ? (
            <ul className="stkp-grid">{found.map(cell)}</ul>
          ) : (
            <p className="stkp-empty" role="status">Aucun sticker pour « {asked} ».</p>
          )
        ) : (
          sections.map((section, index) => (
            <section key={section.id} data-pack={section.id} aria-label={section.label}>
              <h3>{section.label}</h3>
              <ul className="stkp-grid">
                {index === 0 && onCreate ? (
                  <li>
                    <button type="button" className="stkp-one stkp-add" onClick={onCreate}>
                      <FxIcon name="plus" size={22} />
                      Créer
                    </button>
                  </li>
                ) : null}
                {section.list.map(cell)}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
