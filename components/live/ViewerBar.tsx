"use client";

import { useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { mute, setQuality, setVolume, type Listening, type Quality } from "@/lib/live-listen";

const QUALITIES: { quality: Quality; label: string; note: string }[] = [
  { quality: "auto", label: "Automatique", note: "Suit la taille de ton écran" },
  { quality: "legere", label: "Image légère", note: "Moins de données" },
  { quality: "son", label: "Son seul", note: "L'image ne se télécharge pas" },
];

/** Le lecteur : le son, l'image, le chat, le plein écran. */
export function ViewerBar({ heard, host, picture, chat, unread, full, onChat, onFloat, onFull }: {
  heard: Listening | null;
  host: boolean;
  picture: boolean;
  chat: boolean;
  /** Les messages arrivés pendant que le chat est caché. */
  unread: number;
  full: boolean;
  onChat: () => void;
  onFloat: () => void;
  onFull: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const playing = heard?.state === "direct" ? heard : null;
  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  return (
    <>
      {playing ? (
        <>
          <button type="button" className="lv-ib" aria-label={playing.muted ? "Remettre le son" : "Couper le son"} aria-pressed={playing.muted} onClick={() => mute(!playing.muted)}>
            <FxIcon name={playing.muted ? "volx" : "vol"} size={22} />
          </button>
          <input className="lv-vol" type="range" min={0} max={1} step={0.05} defaultValue={1} aria-label="Volume" onChange={(event) => setVolume(Number(event.target.value))} />
        </>
      ) : null}
      <span className="lv-gap" />
      <button type="button" className="lv-ib lv-hide" aria-label={chat ? "Cacher les messages" : `Montrer les messages${unread ? `, ${unread} nouveaux` : ""}`} aria-pressed={!chat} onClick={onChat}>
        <FxIcon name={chat ? "msg" : "msgoff"} size={21} />
        {!chat && unread > 0 ? <i>{unread > 99 ? "99+" : unread}</i> : null}
      </button>
      {playing && !host && playing.live.stage !== "voix" ? (
        <div className="lv-image" ref={box}>
          <button type="button" className="lv-ib" aria-label="Qualité de l'image" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <FxIcon name="settings" size={21} />
          </button>
          {menu ? (
            <div role="radiogroup" aria-label="Qualité de l'image">
              {QUALITIES.map((one) => (
                <button key={one.quality} type="button" role="radio" aria-checked={playing.quality === one.quality} onClick={() => { setQuality(one.quality); setMenu(false); }}>
                  <span><b>{one.label}</b><small>{one.note}</small></span>
                  {playing.quality === one.quality ? <FxIcon name="check" size={18} /> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {picture ? (
        <button type="button" className="lv-ib lv-pip" aria-label="Garder la vidéo au premier plan" onClick={onFloat}><FxIcon name="layers" size={21} /></button>
      ) : null}
      <button type="button" className="lv-ib" aria-label={full ? "Quitter le plein écran" : "Plein écran"} aria-pressed={full} onClick={onFull}>
        <FxIcon name={full ? "shrink" : "expand"} size={21} />
      </button>
    </>
  );
}
