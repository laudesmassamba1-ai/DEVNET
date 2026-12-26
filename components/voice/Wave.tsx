/**
 * La forme d'une voix, telle qu'elle a été mesurée.
 *
 * Les hauteurs sont ramenées au pic de la note : une voix posée reste
 * lisible, sans rien ajouter à ce que le micro a entendu. La partie écoutée
 * est une seconde couche, découverte au fil de la lecture (`--at`).
 */
import type { CSSProperties } from "react";

function heights(values: number[]): number[] {
  const top = Math.max(0.08, ...values);
  return values.map((value) => Math.max(0.09, Math.sqrt(Math.max(0, value) / top)));
}

export function Wave({ values, played = false }: { values: number[]; played?: boolean }) {
  const bars = heights(values).map((value, index) => (
    <i key={index} style={{ "--h": value.toFixed(3) } as CSSProperties} />
  ));
  return (
    <span className="vw" aria-hidden="true">
      <span className="vw__row">{bars}</span>
      {played ? <span className="vw__row vw__row--on">{bars}</span> : null}
    </span>
  );
}
