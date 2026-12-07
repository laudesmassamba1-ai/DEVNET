/**
 * Le seul retour haptique accessible au Web : la vibration Android.
 *
 * iOS ne l'expose pas à une PWA. On l'utilise donc comme un accent, jamais
 * comme une information : un appui léger sur la navigation, un appui plus
 * franc sur une action qui engage (publier, aimer). Si l'appareil ne sait
 * pas vibrer, il ne se passe rien — et l'interface reste complète.
 */
type HapticKind = "light" | "medium" | "success";

const PATTERNS: Record<HapticKind, number | number[]> = {
  light: 6,
  medium: 12,
  success: [8, 36, 8],
};

export function haptic(kind: HapticKind = "light"): void {
  try {
    navigator.vibrate?.(PATTERNS[kind]);
  } catch {
    // Un appareil qui refuse la vibration n'est pas une panne.
  }
}
