import type { LiveScene } from "@/lib/live-studio";

type Rect = [x: number, y: number, w: number, h: number, r: number];

/** Chaque scène est le même jeu de cadres, placé autrement. */
const FRAMES: Record<LiveScene, { screen: Rect | null; me: Rect | null }> = {
  voix: { screen: null, me: null },
  camera: { screen: null, me: [2, 2, 60, 36, 7] },
  ecran: { screen: [2, 2, 60, 36, 7], me: null },
  duo: { screen: [2, 2, 60, 36, 7], me: [42, 23, 17, 12, 4] },
  cote: { screen: [2, 2, 40, 36, 7], me: [45, 2, 17, 36, 6] },
  pause: { screen: null, me: null },
};

/** L'écran montre du code : quatre lignes, décalées comme dans un éditeur. */
const CODE = "M9 11h11M24 11h8M14 18h18M14 25h9M9 32h14";

/** Le plan d'une scène : où va l'écran, où va la personne. */
export function SceneMark({ scene }: { scene: LiveScene }) {
  const { screen, me } = FRAMES[scene];
  const box = ([x, y, width, height, rx]: Rect) => ({ x, y, width, height, rx });
  return (
    <svg className="lv-mark" viewBox="0 0 64 40" aria-hidden="true">
      <rect x="2" y="2" width="60" height="36" rx="7" className="lv-mark__bed" />
      {screen ? <rect {...box(screen)} className="lv-mark__screen" /> : null}
      {screen ? <path className="lv-mark__code" d={CODE} /> : null}
      {me ? <rect {...box(me)} className="lv-mark__me" /> : null}
      {me ? (
        <g className="lv-mark__face">
          <circle cx={me[0] + me[2] / 2} cy={me[1] + me[3] * 0.4} r={Math.min(me[2], me[3]) * 0.17} />
          <path d={`M${me[0] + me[2] / 2 - me[3] * 0.24} ${me[1] + me[3] * 0.86}a${me[3] * 0.24} ${me[3] * 0.24} 0 0 1 ${me[3] * 0.48} 0z`} />
        </g>
      ) : null}
      {scene === "voix" ? <path className="lv-mark__wave" d="M9 20h7l4-9 6 19 6-22 6 19 4-7h13" /> : null}
      {scene === "pause" ? <path className="lv-mark__wave" d="M27 13v14M37 13v14" /> : null}
    </svg>
  );
}
