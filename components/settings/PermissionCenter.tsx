"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";

type MediaState = "idle" | "asking" | "ok" | "error";

const MEDIA: ["micro" | "camera", string, string, string][] = [
  ["micro", "Autoriser le micro", "Micro autorisé", "Micro refusé"],
  ["camera", "Autoriser la caméra", "Caméra autorisée", "Caméra refusée"],
];

/**
 * Ce que l'application ne peut pas prendre toute seule : une permission
 * demandée au chargement est refusée par les navigateurs, elle doit partir
 * d'un geste. Chaque bouton déclenche la vraie demande du système.
 */
export function PermissionCenter() {
  const [media, setMedia] = useState<Record<"micro" | "camera", MediaState>>({ micro: "idle", camera: "idle" });
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null);

  useEffect(() => {
    if (!("caches" in window)) return;
    void caches
      .keys()
      .then((keys) => setOfflineReady(keys.some((key) => key.startsWith("devnet"))))
      .catch(() => setOfflineReady(false));
  }, []);

  async function askMedia(kind: "micro" | "camera") {
    setMedia((current) => ({ ...current, [kind]: "asking" }));
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === "micro" ? { audio: true } : { video: { facingMode: "user" } },
      );
      for (const track of stream.getTracks()) track.stop();
      setMedia((current) => ({ ...current, [kind]: "ok" }));
    } catch {
      setMedia((current) => ({ ...current, [kind]: "error" }));
    }
  }

  return (
    <div className="dsec-sub">
      <h3>Sur cet appareil</h3>
      <div className="dsec-row">
        <FxIcon name="mic" size={20} />
        <span>
          <b>Micro et caméra</b>
          <small>Pour les messages vocaux et les appels. Rien n’est enregistré avant que tu lances l’un des deux.</small>
          <span className="dsec-btns">
            {MEDIA.map(([kind, ask, ok, no]) => (
              <button key={kind} type="button" className="btn soft" onClick={() => void askMedia(kind)} disabled={media[kind] === "asking"}>
                {media[kind] === "ok" ? ok : media[kind] === "error" ? no : ask}
              </button>
            ))}
          </span>
        </span>
      </div>
      <div className="dsec-row" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <FxIcon name="offline" size={20} />
        <span>
          <b>Hors ligne</b>
          <small>
            {offlineReady === null
              ? "Vérification…"
              : offlineReady
                ? "Le fil, les messages et les pages déjà ouvertes restent accessibles sans réseau."
                : "Se prépare à la première visite complète."}
          </small>
        </span>
        {offlineReady ? <FxIcon name="check" size={20} className="text-ok" /> : null}
      </div>
    </div>
  );
}
