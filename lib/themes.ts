/**
 * Les deux thèmes de DevNet — registre, réglage, application.
 *
 * La communauté habite trois habillages, une seule application :
 *
 *   flamme     — l'orange vivant : la DA par défaut depuis le 21/12.
 *   charte     — papier, encre et rouge : la charte (`app/tokens.css`).
 *   classique  — orange sur noir : le thème d'origine, revenu sur demande.
 *
 * Même structure, mêmes écrans, mêmes fonctions : les composants
 * consomment les alias de `globals.css`, qui relisent les rôles de
 * `tokens.css`. Changer de thème, c'est changer `data-theme` sur `<html>` —
 * rien d'autre ne bouge.
 *
 * Où vit le réglage :
 *
 * - **l'appareil** (`localStorage`, clé `devnet:theme`) est la source de
 *   vérité du rendu : le script de `app/layout.tsx` la lit avant la
 *   première peinture, donc aucun écran ne clignote en thème d'un autre.
 *   C'est le même régime que la densité du fil et le mouvement ;
 * - **le compte** garde le thème choisi à la création (`user_metadata`).
 *   Sur un appareil qui n'a jamais rien choisi, il sert de valeur de
 *   départ (`components/ThemeSync.tsx`). Un choix explicite sur l'appareil
 *   gagne toujours.
 *
 * Aucune couleur ici : les aperçus (`components/ThemePreview.tsx`) peignent
 * avec les jetons, et la couleur de barre d'état est lue sur `--bg`.
 */
import type { AuthUser } from "@/lib/rest/client";

export type ThemeId = "flamme" | "charte" | "classique";

export interface ThemeDef {
  id: ThemeId;
  /** Nom du thème dans l'interface. */
  name: string;
  /** Une ligne qui situe la matière. */
  tagline: string;
  /** Ce que le thème change — et ce qu'il ne change pas. */
  description: string;
}

export const THEMES: readonly ThemeDef[] = [
  {
    id: "flamme",
    name: "Flamme",
    tagline: "L’orange de DevNet, vif et animé",
    description:
      "Le DevNet d’aujourd’hui : un noir neutre, des cartes cernées d’un trait fin, l’orange pour agir et une flamme orange, rose et ambre pour les séries, les niveaux et les stories.",
  },
  {
    id: "charte",
    name: "Charte",
    tagline: "Papier chaud, encre franche, un seul rouge",
    description:
      "Le thème actuel de DevNet : angles droits, ombres d’encre à peine posées — le papier se soulève, il ne brille pas — et le rouge réservé à ce qui agit.",
  },
  {
    id: "classique",
    name: "Classique",
    tagline: "Orange sur noir, le thème d’origine",
    description:
      "Le DevNet de toujours : noir chaud, surfaces arrondies, ombres douces et l’orange qui éclaire les actions.",
  },
] as const;

export const DEFAULT_THEME: ThemeId = "flamme";

/** Clé du réglage d'apparence — même régime que `devnet:motion-level`. */
export const THEME_KEY = "devnet:theme";

/** Événement émis quand le thème peint change — lu par `hooks/useTheme.ts`. */
export const THEME_EVENT = "devnet:theme";

export function isThemeId(value: unknown): value is ThemeId {
  return value === "flamme" || value === "charte" || value === "classique";
}

/** Toute valeur inconnue retombe sur le thème par défaut : jamais de thème cassé. */
/**
 * Thème verrouillé (décision de Laudes, 21/12) : l'ancienne direction
 * artistique ne s'affiche plus. Charte et classique restent dans le code
 * le temps de la refonte, mais aucun réglage enregistré ne les rallume.
 */
export const THEME_LOCKED = true;

export function normalizeTheme(value: string | null | undefined): ThemeId {
  if (THEME_LOCKED) return DEFAULT_THEME;
  return isThemeId(value) ? value : DEFAULT_THEME;
}

export function themeDef(id: ThemeId): ThemeDef {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

/** Le thème explicitement choisi sur cet appareil, ou `null`. */
export function readStoredTheme(): ThemeId | null {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return isThemeId(stored) ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Pose le thème sur `<html>` et rafraîchit la couleur de barre d'état.
 *
 * La couleur de barre d'état n'est pas un second lieu de palette : elle
 * est lue sur `--bg` une fois le thème posé. Le manifeste, lui, est
 * statique — c'est le seul aperçu qui ne suit pas le thème.
 *
 * Toute pose de thème émet `THEME_EVENT` : les écrans qui affichent le
 * thème courant (`hooks/useTheme.ts`) suivent, quel que soit le chemin
 * qui l'a changé — sélecteur, choix du compte, autre onglet.
 */
export function setThemeAttribute(id: ThemeId): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = id;
  const painted =
    getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "";
  if (painted) {
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute("content", painted);
    }
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Applique le thème et le mémorise sur l'appareil. */
export function applyTheme(requested: ThemeId): boolean {
  const id = THEME_LOCKED ? DEFAULT_THEME : requested;
  setThemeAttribute(id);
  try {
    localStorage.setItem(THEME_KEY, id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Le thème qu'un compte a choisi à son inscription, ou `null`.
 *
 * Il voyage dans les métadonnées de session (`user_metadata.theme`) —
 * pas une colonne de profil : c'est un réglage d'appareil qui commence
 * par un choix de compte, pas une donnée publique.
 */
export function themeFromAccount(
  user: Pick<AuthUser, "user_metadata"> | null | undefined,
): ThemeId | null {
  const value = user?.user_metadata?.theme;
  return isThemeId(value) ? value : null;
}