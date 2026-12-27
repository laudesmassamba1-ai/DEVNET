"use client";

import { useRef } from "react";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { screenSupport } from "@/lib/media-kit/capture";

function Row({ icon, title, note, onClick, href }: { icon: FxIconName; title: string; note: string; onClick?: () => void; href?: string }) {
  const inside = (
    <>
      <FxIcon name={icon} size={24} />
      <span><b>{title}</b><small>{note}</small></span>
    </>
  );
  return href ? <a className="prs" href={href}>{inside}</a> : <button type="button" className="prs" onClick={onClick}>{inside}</button>;
}

/**
 * Ce qu'on peut montrer quand le téléphone refuse de filmer son écran.
 *
 * La feuille ne promet que ce qui marche ici : aucun site ne peut capturer
 * l'écran d'un iPhone, et sur Android seule l'application le peut.
 */
export function PresentSheet({ open, onClose, onFile, onRearCamera }: {
  open: boolean;
  onClose: () => void;
  onFile: (file: File) => void;
  /** Absent quand la caméra arrière filme déjà. */
  onRearCamera?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  if (!open) return null;
  const app = screenSupport() === "app";
  return (
    <Sheet open onClose={onClose} title="Que veux-tu montrer ?" stacked>
      <div className="prs-list">
        {app ? (
          <Row icon="screen" title="Tout ton écran" note="Avec l'application Android de DevNet. Installe-la, puis relance ton partage." href="/downloads/devnet.apk" />
        ) : null}
        <Row icon="image" title="Une photo ou une vidéo" note="Elle s'affiche en grand, le son compris. Ta caméra reste dans un coin." onClick={() => input.current?.click()} />
        {onRearCamera ? (
          <Row icon="camera" title="Ce que tu as devant toi" note="Avec la caméra arrière, pour filmer un autre écran ou une feuille." onClick={() => { onClose(); onRearCamera(); }} />
        ) : null}
      </div>
      {app ? null : (
        <p className="prs-note">
          L&apos;iPhone ne laisse aucun site filmer son écran. Tu peux l&apos;enregistrer depuis le centre de contrôle, puis choisir la vidéo ici.
        </p>
      )}
      <input
        ref={input}
        type="file"
        aria-label="Fichier à présenter"
        accept="image/*,video/*"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </Sheet>
  );
}
