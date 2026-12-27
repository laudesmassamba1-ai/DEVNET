/** Le mouvement est-il coupé, par l'appareil ou par les réglages ? */
export function stillness(): boolean {
  return (
    document.documentElement.dataset.reduceMotion === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Départ et arrivée doux, sans dépassement. */
export const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10));
/** Part vite, se pose longuement. */
export const settle = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3.4);
