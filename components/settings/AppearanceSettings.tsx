"use client";

import { FxIcon } from "@/components/flamme/FxIcon";
import { Section } from "@/components/Section";
import type { Mode } from "@/lib/apparence";
import type { MotionLevel } from "@/lib/ui-preferences";

type Props = {
  mode: Mode;
  onMode: (value: Mode) => void;
  motionLevel: MotionLevel;
  onMotionLevel: (value: MotionLevel) => void;
  motionMessage: string;
  motionError: string;
};

const MODES: [Mode, string][] = [["sombre", "Noir"], ["clair", "Clair"]];

const LEVELS: [MotionLevel, string, string][] = [
  ["standard", "Complet", "Toutes les animations."],
  ["essentiel", "Essentiel", "Moins d’animations."],
  ["sobre", "Aucun", "Aucune animation."],
];

/** Apparence et mouvement : deux réglages gardés sur l'appareil. */
export function AppearanceSettings({ mode, onMode, motionLevel, onMotionLevel, motionMessage, motionError }: Props) {
  return (
    <Section
      icon="contrast"
      title="Apparence"
      tone={4}
      lead="Le thème clair se lit mieux en plein soleil."
    >
      <div className="dsec-modes">
        {MODES.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => onMode(value)}>
            <span className="dsec-mode" data-swatch={value} aria-hidden="true"><i /><i /><i /></span>
            <span>{label}<FxIcon name="check" size={18} /></span>
          </button>
        ))}
      </div>

      <div className="dsec-sub">
        <h3 id="mouvement">Mouvement</h3>
        <div className="dsec-pick" role="group" aria-labelledby="mouvement">
          {LEVELS.map(([value, label, hint]) => (
            <button key={value} type="button" aria-pressed={motionLevel === value} onClick={() => onMotionLevel(value)}>
              <span><b>{label}</b><small>{hint}</small></span>
              <FxIcon name="check" size={18} />
            </button>
          ))}
        </div>
        {motionMessage || motionError ? (
          <p role={motionError ? "alert" : "status"} className={`mt-3 text-13 ${motionError ? "text-warn" : "text-ok"}`}>
            {motionError || motionMessage}
          </p>
        ) : null}
      </div>
    </Section>
  );
}
