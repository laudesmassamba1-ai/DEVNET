"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { deletePost, updatePost } from "@/lib/social";
import type { PostWithAuthor } from "@/lib/types";

/**
 * Modification et suppression d'un post, pour les écrans qui les proposent.
 *
 * Le fil et le profil public offrent les deux mêmes gestes sur les mêmes
 * cartes. Ce hook existe pour que cette logique — l'état d'édition, la
 * demande de confirmation, les messages d'erreur — n'ait qu'un endroit.
 * L'alternative était de la copier dans chaque page, et c'est
 * exactement le genre de duplication qui diverge en silence : un
 * raccourci oublié d'un côté, un message d'erreur retaillé de l'autre.
 *
 * La feuille de modification reste dans la page : sa présentation dépend
 * du gabarit de chaque écran, et un composant ne devrait pas choisir à la
 * place d'un écran. Ce hook tient l'état et fournit les actions.
 */
export function usePostActions(options?: {
  /** Rappelé après une suppression, avec l'identifiant du post retiré. */
  onDeleted?: (postId: string) => void | Promise<void>;
  /** Rappelé après une modification, avec le texte retenu. */
  onUpdated?: (postId: string, text: string) => void | Promise<void>;
  /**
   * Identifiant du lecteur. C'est ce qui décide, post par post, si les
   * actions d'auteur sont proposées — et non un drapeau global : un
   * profil affiche aussi les posts des autres, et le fil affiche les siens
   * au milieu de ceux de tout le monde.
   */
  meId?: string | null;
}) {
  const toast = useToast();

  /** Post en cours de modification — `null` quand la feuille est fermée. */
  const [editing, setEditing] = useState<PostWithAuthor | null>(null);
  /** Texte du post en cours de modification. */
  const [editText, setEditText] = useState("");
  /** Post dont la suppression attend confirmation. */
  const [pendingDelete, setPendingDelete] = useState<PostWithAuthor | null>(null);
  const [busy, setBusy] = useState(false);

  /* Les callbacks d'option passent par un miroir : leur identité vient de
     l'écran appelant, qui les recrée parfois à chaque rendu — et une
     identité qui bouge emporterait toutes les cartes avec elle. */
  const optionsRef = useRef(options);
  useEffect(() => {
    // Miroir lu par les rappels, écrit après le rendu : toucher une ref
    // pendant le rendu sort du modèle de React (`react-hooks/refs`), et la
    // valeur est de toute façon celle de ce rendu, que l'effet recopie.
    optionsRef.current = options;
  }, [options]);
  const meId = options?.meId ?? null;

  /** Ouvre la modification, amorcée avec le texte existant. */
  const startEdit = useCallback((post: PostWithAuthor) => {
    setEditing(post);
    setEditText(post.text);
  }, []);

  /** Referme la feuille sans écrire. */
  const cancelEdit = useCallback(() => {
    setEditing(null);
  }, []);

  /** Enregistre la modification du texte. */
  const saveEdit = useCallback(async () => {
    if (!editing) return;

    const body = editText.trim();
    // Un post vide n'est pas un post : on le dit ici plutôt que de
    // laisser la base refuser une écriture qui n'a pas de sens.
    if (!body) return toast("Le post ne peut pas être vide", "err");

    setBusy(true);
    const { error } = await updatePost(editing.id, { text: body });
    setBusy(false);

    if (error) return toast(`Erreur : ${error}`, "err");

    await optionsRef.current?.onUpdated?.(editing.id, body);
    setEditing(null);
    toast("Post modifié");
  }, [editing, editText, toast]);

  /**
   * Première étape : la suppression est **demandée**, pas faite.
   *
   * La confirmation est rendue par `PostOwnerTools` en barre fixe : sur
   * un fil plus haut que l'écran, une barre posée en fin de liste
   * échappait au regard et le geste semblait ne rien faire. La barre
   * fixe garde la question visible quel que soit le défilement.
   */
  /* Les gestes posés sur une carte — modifier, supprimer — doivent garder
     une identité stable, sinon chaque rendu de l'écran re-rend toutes les
     cartes du fil. `askDelete` ne touche qu'à un `setState`, il n'a aucune
     dépendance. */
  const askDelete = useCallback((post: PostWithAuthor) => {
    setPendingDelete(post);
  }, []);

  function cancelDelete() {
    setPendingDelete(null);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setPendingDelete(null);

    const { error } = await deletePost(id);
    if (error) return toast(`Erreur : ${error}`, "err");

    await optionsRef.current?.onDeleted?.(id);
    toast("Post supprimé");
  }

  /** Ce post est-il à toi ? Les actions d'auteur ne s'affichent que là. */
  const isMine = useCallback(
    (post: PostWithAuthor) => Boolean(meId) && post.author_id === meId,
    [meId],
  );

  /** À étaler tel quel sur un `PostCard`, avec `isMine` calculé à part. */
  const cardProps = useMemo(
    () => ({ onEdit: startEdit, onDelete: askDelete }),
    [startEdit, askDelete],
  );

  return {
    editing,
    editText,
    setEditText,
    pendingDelete,
    busy,
    startEdit,
    cancelEdit,
    saveEdit,
    askDelete,
    cancelDelete,
    confirmDelete,
    isMine,
    cardProps,
  };
}