"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { captureProblem, openCamera } from "@/lib/media-kit/capture";
import type { UserLite } from "@/lib/types";

/** Se préparer à monter : on se voit d'abord, on choisit caméra ou voix seule. */
export function StageDoor({ host, me, invited, onGo, onRefuse, onClose }: {
  host: string;
  me: UserLite;
  /** L'hôte a proposé ; sinon c'est le spectateur qui demande. */
  invited: boolean;
  onGo: (camera: boolean) => Promise<string | null>;
  onRefuse?: () => void;
  onClose: () => void;
}) {
  const [camera, setCamera] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const mirror = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!camera) return;
    let alive = true;
    let track: MediaStreamTrack | null = null;
    openCamera()
      .then((opened) => {
        track = opened;
        if (!alive) return opened.stop();
        if (!mirror.current) return;
        mirror.current.srcObject = new MediaStream([opened]);
        void mirror.current.play().catch(() => undefined);
      })
      .catch((error) => {
        if (!alive) return;
        setCamera(false);
        setProblem(captureProblem(error, "camera"));
      });
    return () => {
      alive = false;
      track?.stop();
    };
  }, [camera]);

  async function go() {
    setBusy(true);
    setProblem("");
    const with_camera = camera;
    // La caméra de l'aperçu se libère avant que l'antenne ne l'ouvre.
    setCamera(false);
    const refused = await onGo(with_camera);
    if (refused) {
      setBusy(false);
      setCamera(with_camera);
      setProblem(refused);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={invited ? `${host} t'invite sur scène` : "Monter sur scène"}
      footer={
        <>
          {problem ? <p role="alert" className="ev-err">{problem}</p> : null}
          <button type="button" className="ev-cta" disabled={busy} onClick={() => void go()}>
            {invited ? (busy ? "Ouverture…" : "Rejoindre le direct") : busy ? "Envoi…" : `Demander à ${host}`}
          </button>
          {onRefuse ? <button type="button" className="ev-cta ev-cta--soft" onClick={onRefuse}>Non merci</button> : null}
        </>
      }
    >
      <div className="sd">
        <div className="sd-view" data-on={camera}>
          <video ref={mirror} playsInline muted aria-label="Aperçu de ta caméra" />
          {camera ? null : <Avatar name={me.prenom} handle={me.pseudo} color={me.avatar_color} src={me.avatar_url} px={96} />}
        </div>
        <div className="sd-pick" role="group" aria-label="Comment tu montes">
          <button type="button" aria-pressed={!camera} onClick={() => setCamera(false)}><FxIcon name="mic" size={20} /> Voix seule</button>
          <button type="button" aria-pressed={camera} onClick={() => { setProblem(""); setCamera(true); }}><FxIcon name="video" size={20} /> Caméra et voix</button>
        </div>
        <p className="sd-note">{camera ? "Toute la salle te verra et t'entendra." : "Toute la salle t'entendra, avec ta photo à l'image."} Tu coupes ton micro ou tu descends quand tu veux. Avec un casque, le son est plus net.</p>
      </div>
    </Sheet>
  );
}
