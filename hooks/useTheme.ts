"use client";

/**
 * Le thème courant, en lecture et en écriture — un seul canal.
 *
 * Le réglage vit dans `localStorage` (`lib/themes.ts`) et est appliqué sur
 * `<html>` **avant** la première peinture par le script de `app/layout.tsx`.
 * Ce hook observe cette vérité unique : lire le thème au montage dans un
 * `useEffect` ferait un second canal (état React vs attribut), et deux
 * sources de vérité finissent par diverger — l'écran croirait un thème que
 * l'appareil ne peint pas.
 *
 * `useSyncExternalStore` est la mécanique prévue pour cela : le rendu
 * serveur annonce la charte, le client annonce le thème posé, et chaque
 * changement (sélecteur, autre onglet) revient partout sans code d'effet.
 */
import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_THEME,
  THEME_EVENT,
  applyTheme,
  normalizeTheme,
  readStoredTheme,
  type ThemeId,
} from "@/lib/themes";

function currentTheme(): ThemeId {
  if (typeof document === "undefined") return DEFAULT_THEME;
  const applied = document.documentElement.dataset.theme;
  return normalizeTheme(applied ?? readStoredTheme() ?? DEFAULT_THEME);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange);
  // Un autre onglet qui change de thème doit se voir ici aussi.
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useTheme(): [ThemeId, (id: ThemeId) => void] {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => DEFAULT_THEME);

  // `applyTheme` pose l'attribut, mémorise et émet `THEME_EVENT` : les
  // abonnés (y compris ce hook) suivent sans double annonce.
  const setTheme = useCallback((id: ThemeId) => {
    applyTheme(id);
  }, []);

  return [theme, setTheme];
}