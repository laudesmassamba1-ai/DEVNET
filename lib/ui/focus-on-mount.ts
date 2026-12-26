import { useEffect, type RefObject } from "react";

/**
 * Déplace le focus vers un élément quand `active` passe à vrai, sans
 * `autoFocus` (que le cliquet de commit interdit : le navigateur focusse
 * à chaque montage, même quand l'élément n'est pas visible).
 *
 * Utiliser pour les formulaires éphémères (question à épingler) et les
 * boîtes de confirmation, où le clavier doit partir sur le champ ou le
 * bouton sûr plutôt que sur l'arrière-plan.
 */
export function useFocusOnMount(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
): void {
  useEffect(() => {
    if (!active) return;
    ref.current?.focus();
  }, [active, ref]);
}
