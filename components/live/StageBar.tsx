"use client";

import { useEffect, useRef } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { flipStage, leaveStage, toggleStageCamera, toggleStageMic, type OnStage } from "@/lib/live-listen";

/** Les commandes de l'invité, tant qu'il est à l'antenne. */
export function StageBar({ stage, hushed, onLeave }: { stage: OnStage; hushed: boolean; onLeave: () => void }) {
  const view = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!view.current) return;
    view.current.srcObject = stage.preview;
    if (stage.preview) void view.current.play().catch(() => undefined);
  }, [stage.preview]);
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const text = stage.problem || (hushed ? "L'hôte a coupé ton micro" : stage.live ? "Tu es à l'antenne" : "Tu montes sur scène…");

  return (
    <div className="lv-me" data-live={stage.live}>
      <p role="status">
        <video ref={view} playsInline muted hidden={!stage.preview} data-mirror={stage.facing === "user"} aria-hidden="true" />
        {text}
      </p>
      <div className="lv-desk" role="toolbar" aria-label="Ton passage à l'antenne">
        <button type="button" aria-pressed={stage.mic && !hushed} disabled={hushed} data-haptic="medium" onClick={toggleStageMic}>
          <FxIcon name={stage.mic && !hushed ? "mic" : "micoff"} size={21} />
          {stage.mic && !hushed ? "Micro" : "Coupé"}
        </button>
        <button type="button" aria-pressed={stage.camera} data-haptic="medium" onClick={() => void toggleStageCamera()}>
          <FxIcon name="video" size={21} />
          Caméra
        </button>
        {touch && stage.camera ? (
          <button type="button" data-haptic="medium" onClick={() => void flipStage()}>
            <FxIcon name="repost" size={21} />
            Retourner
          </button>
        ) : null}
        <button type="button" className="lv-stop" data-haptic="heavy" onClick={() => { leaveStage(); onLeave(); }}>
          <FxIcon name="down" size={21} />
          Descendre
        </button>
      </div>
    </div>
  );
}
