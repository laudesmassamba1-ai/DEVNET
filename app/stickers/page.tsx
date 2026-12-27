"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { StickerCreator } from "@/components/StickerCreator";
import { StickerFace } from "@/components/StickerFace";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/components/Toast";
import { STICKER_PACKS } from "@/lib/sticker-catalog";
import {
  fetchStickers,
  retireSticker,
  saveSticker,
  type StickerRowView,
} from "@/lib/stickers";

/**
 * La page des stickers : les siens d'abord, puis ceux qu'on garde, puis la
 * maison, planche par planche. Un sticker personnel est privé tant que son
 * auteur n'a pas décidé de le partager.
 */
export default function StickerStudioPage() {
  const { profile } = useSession();
  const toast = useToast();

  const [rows, setRows] = useState<StickerRowView[] | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);

  async function reload() {
    const next = await fetchStickers();
    setRows(next.filter((row) => row.kind === "image"));
  }

  useEffect(() => {
    let alive = true;
    fetchStickers().then((next) => {
      if (alive) setRows(next.filter((row) => row.kind === "image"));
    });
    return () => {
      alive = false;
    };
  }, []);

  async function remove(sticker: StickerRowView) {
    const result = await retireSticker(sticker.id);
    if (!result.ok) {
      toast(result.error, "err");
      return;
    }
    toast("Sticker retiré");
    setRows((current) =>
      current?.map((row) =>
        row.id === sticker.id ? { ...row, status: "retire" as const } : row,
      ) ?? current,
    );
  }

  /**
   * Ajoute ou retire un sticker de la collection.
   *
   * Un sticker de la maison ne se retire pas — il n'appartient à
   * personne — mais il se garde. C'est tout l'intérêt de la collection :
   * elle accueille ce qu'on veut retrouver, d'où qu'il vienne.
   */
  async function toggleCollection(sticker: StickerRowView) {
    const next = !sticker.saved;
    const result = await saveSticker(sticker.id, next);
    if (!result.ok) {
      toast(result.error, "err");
      return;
    }
    setRows((current) =>
      current?.map((row) =>
        row.id === sticker.id ? { ...row, saved: result.value.saved } : row,
      ) ?? current,
    );
    toast(result.value.saved ? "Ajouté à ta collection" : "Retiré de ta collection");
  }

  const live = (rows ?? []).filter((row) => row.status === "actif");
  const mine = live.filter((row) => row.mine);
  const kept = live.filter((row) => row.saved && !row.mine);
  const shared = live.filter((row) => !row.mine && !row.builtin);

  /* Toute la vignette garde ou retire : sur téléphone, une étoile posée sur
     un coin du dessin le rognait et se ratait au doigt. */
  const tile = (sticker: StickerRowView) => (
    <li key={sticker.id}>
      <button
        type="button"
        className="stkpage-one"
        aria-pressed={sticker.saved}
        aria-label={sticker.saved ? `Ne plus garder ${sticker.name}` : `Garder ${sticker.name}`}
        onClick={() => void toggleCollection(sticker)}
      >
        <StickerFace
          kind={sticker.kind}
          glyph={sticker.glyph}
          fg={sticker.fg}
          bg={sticker.bg}
          assetId={sticker.id}
          builtin={sticker.builtin}
          dataUrl={sticker.dataUrl}
          size={92}
          motion="play"
        />
        <span>
          <FxIcon name="star" size={14} />
          {sticker.name}
        </span>
      </button>
      {sticker.mine ? (
        <button type="button" className="stkpage-del" onClick={() => void remove(sticker)}>
          Supprimer
        </button>
      ) : null}
    </li>
  );

  return (
    <AppShell path="~/stickers">
      <div className="stkpage">
        <header className="stkpage-head">
          <StickerFace kind="image" builtin="etoiles-yeux" glyph="" fg="" bg="" assetId="" size={104} motion="play" />
          <div>
            <h2 className="disp">Fais le tien</h2>
            <p>À partir d’une photo, d’un GIF ou d’un mot. Touche un sticker de cette page pour l’ajouter à tes favoris.</p>
          </div>
          <button type="button" onClick={() => setCreatorOpen(true)} disabled={!profile}>
            Créer un sticker
          </button>
        </header>

        {rows === null ? <Loading /> : null}
        {mine.length > 0 ? (
          <section aria-label="Mes stickers">
            <h3 className="disp">Les miens <small>{mine.length}</small></h3>
            <ul>{mine.map(tile)}</ul>
          </section>
        ) : null}
        {kept.length > 0 ? (
          <section aria-label="Stickers gardés">
            <h3 className="disp">Gardés <small>{kept.length}</small></h3>
            <ul>{kept.map(tile)}</ul>
          </section>
        ) : null}
        {STICKER_PACKS.map((pack) => {
          const list = live.filter((row) => row.builtin && row.pack === pack.id);
          return list.length > 0 ? (
            <section key={pack.id} aria-label={pack.label}>
              <h3 className="disp">{pack.label} <small>{list.length}</small></h3>
              <ul>{list.map(tile)}</ul>
            </section>
          ) : null;
        })}
        {shared.length > 0 ? (
          <section aria-label="Stickers du réseau">
            <h3 className="disp">Faits par le réseau <small>{shared.length}</small></h3>
            <ul>{shared.map(tile)}</ul>
          </section>
        ) : null}
      </div>

      <StickerCreator
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => void reload()}
      />
    </AppShell>
  );
}
