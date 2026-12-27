"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { FolderBar, FolderPick, useFolders } from "@/components/feed/Folders";
import { PostCard } from "@/components/PostCard";
import { FxIcon } from "@/components/flamme/FxIcon";
import { movePostScore, usePostGestures } from "@/hooks/usePostGestures";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/components/Toast";
import { fetchBookmarks, toggleBookmark } from "@/lib/signets";
import type { PostWithAuthor } from "@/lib/types";
import { HouseArt } from "@/components/flamme/HouseArt";

/**
 * La liste de lecture — « mes signets ».
 *
 * ## Pourquoi cet écran vit, et pas dans le profil
 *
 * Un profil montre ce qu'un compte **fait** ; une liste de lecture montre
 * ce qu'un compte a choisi de **garder**. Ce n'est pas la même
 * information, et la confusion est courante : on met tout dans l'onglet
 * « publications » et la liste se retrouve enterrée sous deux pages de
 * fil.
 *
 * ## Pourquoi elle est privée
 *
 * Le signet est la seule action du produit qui ne parle à personne.
 * Un like se voit, une réaction se voit, un repost se voit ; un signet
 * est exactement le contraire. C'est pour cela que la lecture de
 * `bookmarks` est restreinte à son auteur, en base comme en
 * démonstration : ce n'est pas une précaution technique, c'est le
 * sens même de la fonctionnalité.
 */
export default function BookmarksPage() {
  const { profile } = useSession();
  const router = useRouter();
  const toast = useToast();

  const [rows, setRows] = useState<PostWithAuthor[] | null>(null);
  /** Une lecture ratée n'est pas une collection vide : elle se dit. */
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) {
      setRows([]);
      setLoadError(null);
      return;
    }
    const res = await fetchBookmarks(profile.id);
    setRows(res.rows);
    setLoadError(res.error);
  }, [profile]);

  const filing = useFolders(profile?.id);
  const { propsFor } = usePostGestures({
    me: profile?.id,
    posts: rows,
    onScore: (id, delta) => setRows((prev) => (prev ? movePostScore(prev, id, delta) : prev)),
  });

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /**
   * Retirer un signet depuis cette page.
   *
   * On **retire la ligne** au lieu de recharger : l'écran n'affiche que
   * des signets, donc retirer l'élément revient à retirer le signet. Un
   * rechargement ferait clignotter toute la liste pour une ligne en
   * moins — et ferait perdre la position de lecture.
   */
  async function onBookmark(id: string) {
    if (!profile) return;

    setRows((prev) => (prev ?? []).filter((p) => p.id !== id));

    const { error } = await toggleBookmark(id, profile.id, true);
    if (error) {
      toast("Retrait impossible", "err");
      // On relit la source plutôt que de deviner quoi remettre : le
      // signet est peut-être resté, et une ligne inventee ici
      // mentirait sur l'état.
      const res = await fetchBookmarks(profile.id);
      setRows(res.rows);
      setLoadError(res.error);
    }
  }

  return (
    <AppShell
      path="~/signets"
      rail={
        <div style={{ display: "grid", gap: 14 }}>
          <div className="rcard">
            <h3 className="disp">Ta collection</h3>
            <div className="rline">
              <span className="t2">gardées</span>
              <b className="mono">{rows?.length ?? "—"}</b>
            </div>
            <div className="rline">
              <span className="t2">auteurs distincts</span>
              <b className="mono">
                {rows
                  ? new Set(rows.map((r) => r.author?.id ?? r.author_id)).size
                  : "—"}
              </b>
            </div>
            <div className="rline">
              <span className="t2">avec du code</span>
              <b className="mono">
                {rows
                  ? rows.filter((r) => (r as { code?: unknown }).code).length
                  : "—"}
              </b>
            </div>
          </div>
          <div className="rcard">
            <h3 className="disp">Confidentialité</h3>
            <p className="t2" style={{ fontSize: 14, lineHeight: 1.5 }}>
              Toi seul vois tes signets. L&apos;auteur n&apos;est pas prévenu.
            </p>
          </div>
        </div>
      }
    >
      <div data-tour="signets-list">
        <p className="meta" style={{ padding: "0 16px 12px" }}>
          Les publications que tu as enregistrées.
        </p>

        {rows === null && !loadError && (
          <p className="meta" style={{ padding: "24px 16px" }}>Lecture de tes signets…</p>
        )}

        {loadError && (
          <div className="rcard" style={{ margin: "0 16px", display: "grid", gap: 10, justifyItems: "start" }}>
            <h3 className="disp">Signets indisponibles</h3>
            <p className="meta">{loadError}</p>
            <button
              type="button"
              className="btn out"
              style={{ height: 38, padding: "0 16px", fontSize: 13 }}
              onClick={() => void load()}
            >
              Réessayer
            </button>
          </div>
        )}

        {!loadError && rows !== null && rows.length === 0 && (
          <div className="dn-empty">
            <HouseArt file="livres" />
            <b>Aucun signet</b>
            <p>Garde une publication pour la relire plus tard.</p>
            <div className="dn-empty__act">
              <button type="button" className="btn pri" onClick={() => router.push("/feed")}>
                <FxIcon name="house" size={17} />
                Parcourir le fil
              </button>
            </div>
          </div>
        )}

        {profile && !loadError && rows && rows.length > 0 ? <FolderBar me={profile.id} filing={filing} /> : null}
        {rows && rows.length > 0 && !rows.some((p) => filing.keeps(p.id)) ? <p className="meta" style={{ padding: "16px" }}>Ce dossier est vide. Range une publication depuis « Tout ».</p> : null}

        {!loadError && rows?.filter((p) => filing.keeps(p.id)).map((p) => (
          <Fragment key={p.id}>
          <PostCard
            post={p}
            meId={profile?.id ?? null}
            {...propsFor(p.id)}
            bookmarked
            onBookmark={onBookmark}
            onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)}
            onOpenComments={(id) => router.push(`/post/${id}`)}
          />
          {profile ? <FolderPick me={profile.id} post={p.id} filing={filing} /> : null}
          </Fragment>
        ))}
      </div>
    </AppShell>
  );
}
