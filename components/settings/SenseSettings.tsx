"use client";

import { useState, useSyncExternalStore } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { haptic, hapticsOn, VIBRATION_KEY, type HapticKind } from "@/lib/haptics";
import { play, SOUND_KEY, soundsOn, unlockAudio } from "@/lib/sounds";

const FEELS: [HapticKind, string][] = [
  ["select", "Effleuré"],
  ["medium", "Net"],
  ["heavy", "Appuyé"],
  ["success", "Réussi"],
  ["error", "Refusé"],
];

const still = () => () => undefined;

function store(key: string, on: boolean) {
  try {
    if (on) localStorage.removeItem(key);
    else localStorage.setItem(key, "non");
  } catch {
    /* stockage fermé : le choix vaut pour cette visite */
  }
}

/** Les sons et les vibrations de cet appareil, à essayer sur place. */
export function SenseSettings() {
  const savedSound = useSyncExternalStore(still, soundsOn, () => true);
  const savedTouch = useSyncExternalStore(still, hapticsOn, () => true);
  const [sound, setSound] = useState<boolean | null>(null);
  const [touch, setTouch] = useState<boolean | null>(null);
  const sounds = sound ?? savedSound;
  const feels = touch ?? savedTouch;

  return (
    <div className="dsec-sub">
      <h3>Sons et vibrations</h3>
      <div className="dsec-row">
        <FxIcon name={sounds ? "vol" : "volx"} size={20} />
        <span>
          <b>Sons</b>
          <small>Messages, notifications et appels sortants. Un appel entrant sonne toujours.</small>
          <span className="dsec-btns">
            <button
              type="button"
              role="switch"
              aria-checked={sounds}
              className="btn soft"
              onClick={() => {
                store(SOUND_KEY, !sounds);
                setSound(!sounds);
              }}
            >
              {sounds ? "Couper les sons" : "Remettre les sons"}
            </button>
            {sounds ? (
              <button type="button" className="btn soft" onClick={() => { unlockAudio(); play("message"); }}>
                Écouter
              </button>
            ) : null}
          </span>
        </span>
      </div>
      <div className="dsec-row" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <FxIcon name="device" size={20} />
        <span>
          <b>Vibrations</b>
          <small>Chaque geste a la sienne. Touche-les pour les sentir.</small>
          <span className="dsec-btns">
            <button
              type="button"
              role="switch"
              aria-checked={feels}
              className="btn soft"
              onClick={() => {
                store(VIBRATION_KEY, !feels);
                setTouch(!feels);
                haptic("medium");
              }}
            >
              {feels ? "Couper les vibrations" : "Remettre les vibrations"}
            </button>
            {feels
              ? FEELS.map(([kind, label]) => (
                  <button key={kind} type="button" className="btn soft" onClick={() => haptic(kind)}>{label}</button>
                ))
              : null}
          </span>
        </span>
      </div>
    </div>
  );
}
