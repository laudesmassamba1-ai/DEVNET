"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Avatar";
import { SectionIcon } from "@/components/SectionIcon";
import { StickerCreator } from "@/components/StickerCreator";
import { StickerFace } from "@/components/StickerFace";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/components/Toast";
import {
  fetchStickers,
  retireSticker,
  saveSticker,
  type StickerRowView,
} from "@/lib/stickers";

/**
 * Studio de stickers.
 *
 * Un sticker est un **média**, pas un caractère. Le studio n'offre donc plus
 * de glyphe ni de palette : on importe une image ou un GIF, le serveur la
 * borne, la ré-encode en WebP (animé pour un GIF) et retire ses métadonnées.
 * Un sticker de texte n'a pas sa place dans une messagerie où il finirait par
 * se confondre avec un emoji.
 *
 * Privé par défaut : un sticker personnel n'est visible par le réseau que si
 * son auteur le décide.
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

  /* Un sticker de la maison n'appartient à personne : il peut être affiché,
     mais pas retiré. La liste est donc coupée en deux plutôt que de montrer
     « Retirer » sur des vignettes qui refuseront toujours l'action. */
  const mine = (rows ?? []).filter((row) => row.mine);
  const catalog = (rows ?? []).filter((row) => !row.mine);
  /* La collection, elle, ne demande pas de propriété : on y garde ce qui
     nous plaît, y compris un sticker de la maison. */
  const kept = (rows ?? []).filter((row) => row.saved);

  return (
    <AppShell path="~/stickers">
      <header className="mb-6">
        <p className="label-micro text-chalk-3">Studio</p>
        <h1 className="mt-1 text-2xl font-semibold text-chalk">Tes stickers</h1>
        <p className="mt-2 max-w-prose text-sm text-chalk-2">
          Images et GIF uniquement. Le serveur borne le média à 512 px, le
          ré-encode en WebP — animé s’il s’agit d’un GIF — et retire ses
          métadonnées. Rien de ce que tu envoies n’est publié tel quel.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section
          aria-labelledby="composer-title"
          className="rounded-(--radius-card) card-flat p-5"
        >
          <h2 id="composer-title" className="label-micro text-chalk-3">
            Nouveau sticker
          </h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-chalk-2">
            Ouvre l&apos;éditeur : recadre en carré, pivote, retourne, zoome,
            ou choisis l&apos;image fixe d&apos;une vidéo de 5 secondes maximum.
          </p>
          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            disabled={!profile}
            className="mo-press mt-4 inline-flex h-(--h-tap) items-center justify-center gap-2
              rounded-(--radius-input) border border-line-3 bg-signal px-4
              text-sm font-bold text-void shadow-sh-1
              hover:border-signal hover:shadow-sh-2
              disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SectionIcon name="plus" size={15} strokeWidth={2.2} />
            Créer un sticker
          </button>
          {!profile ? (
            <p className="mt-2 text-xs text-chalk-3">
              Connecte-toi pour créer un sticker.
            </p>
          ) : null}
        </section>

        <section aria-labelledby="library-title">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="library-title" className="label-micro text-chalk-3">
              Ma bibliothèque
            </h2>
            <span className="label-micro text-chalk-3">{mine.length} / 50</span>
          </div>

          {rows === null ? (
            <Loading />
          ) : mine.length === 0 ? (
            <p className="rounded-(--radius-card) border border-line-2 p-6 text-sm text-chalk-3">
              Aucun sticker personnel. Le premier est à gauche.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {mine.map((sticker) => (
                <li
                  key={sticker.id}
                  className="rounded-(--radius-card) border border-line-2 bg-surface p-2"
                >
                  <div className="flex aspect-square items-center justify-center">
                    {sticker.status === "actif" ? (
                      /* Même rendu que la messagerie et les stories : une
                         image du catalogue de la maison vient de
                         `public/stickers/`, une image créée passe par la
                         route d'actif. Le `<img>` direct pointait toujours
                         sur la route et cassait la vignette en démo, où il
                         n'y a pas de dépôt à interroger. */
                      <StickerFace
                        kind={sticker.kind}
                        glyph={sticker.glyph}
                        fg={sticker.fg}
                        bg={sticker.bg}
                        assetId={sticker.id}
                        builtin={sticker.builtin}
                        dataUrl={sticker.dataUrl}
                        size={64}
                        alt={sticker.name}
                      />
                    ) : (
                      <span className="label-micro text-chalk-4">retiré</span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-chalk" title={sticker.name}>
                    {sticker.name}
                  </p>
                  <p className="text-12 text-chalk-3">
                    {sticker.visibility === "public" ? "public" : "privé"}
                    {sticker.byteSize > 0
                      ? ` · ${Math.round(sticker.byteSize / 1024)} Ko`
                      : ""}
                  </p>
                  {sticker.status === "actif" ? (
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => remove(sticker)}
                        aria-label={`Retirer ${sticker.name}`}
                        className="flex min-h-11 items-center gap-1 text-xs text-chalk-3 hover:text-danger"
                      >
                        <SectionIcon name="trash" size={14} /> Retirer
                      </button>
                      <CollectionButton sticker={sticker} onToggle={toggleCollection} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {kept.length > 0 ? (
        /* La collection est un second tiroir : on y garde ce qu'on veut
           retrouver, sans le possessif. Le catalogue de la maison y entre
           aussi — c'est même là qu'il est le plus utile. */
        <section aria-labelledby="collection-title" className="mt-8">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="collection-title" className="label-micro text-chalk-3">
              Ma collection
            </h2>
            <span className="label-micro text-chalk-3">
              {kept.length} gardé{kept.length > 1 ? "s" : ""}
            </span>
          </div>
          <p className="mb-2 text-xs text-chalk-3">
            Retrouvables dans la messagerie et les statuts, d&apos;un onglet à
            l&apos;autre.
          </p>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {kept.map((sticker) => (
              <li
                key={sticker.id}
                className="rounded-(--radius-card) border border-line-2 bg-surface p-2"
              >
                <div className="flex aspect-square items-center justify-center">
                  <StickerFace
                    kind={sticker.kind}
                    glyph={sticker.glyph}
                    fg={sticker.fg}
                    bg={sticker.bg}
                    assetId={sticker.id}
                    builtin={sticker.builtin}
                    dataUrl={sticker.dataUrl}
                    size={48}
                    alt={sticker.name}
                  />
                </div>
                <p
                  className="mt-1 truncate text-center text-12 text-chalk-3"
                  title={sticker.name}
                >
                  {sticker.name}
                </p>
                <div className="mt-0.5 flex justify-center">
                  <CollectionButton sticker={sticker} onToggle={toggleCollection} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {catalog.length > 0 ? (
        /* Le catalogue embarqué apparaissait dans « Ma bibliothèque » avec un
           bouton « Retirer » alors que ces stickers ne sont à personne : en
           démonstration, l'action échouait systématiquement. Il a sa propre
           section, en lecture seule. */
        <section aria-labelledby="catalog-title" className="mt-8">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="catalog-title" className="label-micro text-chalk-3">
              Catalogue de la maison
            </h2>
            <span className="label-micro text-chalk-3">fournis</span>
          </div>
          <p className="mb-2 text-xs text-chalk-3">
            Utilisables dans les messages et les stories, non modifiables.
          </p>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {catalog.map((sticker) => (
              <li
                key={sticker.id}
                className="rounded-(--radius-card) border border-line-2 bg-surface p-2"
              >
                <div className="flex aspect-square items-center justify-center">
                  <StickerFace
                    kind={sticker.kind}
                    glyph={sticker.glyph}
                    fg={sticker.fg}
                    bg={sticker.bg}
                    assetId={sticker.id}
                    builtin={sticker.builtin}
                    dataUrl={sticker.dataUrl}
                    size={48}
                    alt={sticker.name}
                  />
                </div>
                <p className="mt-1 truncate text-center text-12 text-chalk-3" title={sticker.name}>
                  {sticker.name}
                </p>
                <div className="mt-0.5 flex justify-center">
                  <CollectionButton sticker={sticker} onToggle={toggleCollection} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <StickerCreator
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => {
          setCreatorOpen(false);
          void reload();
        }}
      />
    </AppShell>
  );
}

/**
 * Le bouton de collection.
 *
 * Il dit l'état par le fond et par le nom : une icône seule oblige à
 * deviner si le sticker est gardé ou sur le point de l'être.
 */
function CollectionButton({
  sticker,
  onToggle,
}: {
  sticker: StickerRowView;
  onToggle: (sticker: StickerRowView) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(sticker)}
      aria-pressed={sticker.saved}
      aria-label={
        sticker.saved
          ? `Retirer ${sticker.name} de ta collection`
          : `Garder ${sticker.name} dans ta collection`
      }
      title={sticker.saved ? "Retirer de la collection" : "Garder dans la collection"}
      className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-(--radius-chip)
        border px-2 text-12 font-semibold transition-colors ${
          sticker.saved
            ? "border-signal bg-signal/10 text-signal"
            : "border-line-3 text-chalk-3 hover:border-signal hover:text-signal"
        }`}
    >
      <SectionIcon
        name="bookmark"
        size={14}
        fill={sticker.saved ? "currentColor" : "none"}
      />
      {sticker.saved ? "Gardé" : "Garder"}
    </button>
  );
}
