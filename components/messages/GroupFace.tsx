"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { useToast } from "@/components/Toast";
import { uploadMedia } from "@/lib/media";

/** Le côté le plus court, centré : une photo de groupe est carrée. */
async function squared(file: File): Promise<File> {
  try {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(640, side);
    canvas.getContext("2d")?.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.86));
    return blob ? new File([blob], "groupe.webp", { type: blob.type }) : file;
  } catch {
    return file;
  }
}

/** La photo d'un groupe, qu'on change en la touchant. */
export function GroupFace({ id, title, photo, px = 96, onPhoto }: { id: string; title: string; photo: string; px?: number; onPhoto?: (url: string) => void | Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!onPhoto) return <GroupPhoto id={id} title={title} photo={photo} px={px} />;
  async function pick(file: File) {
    setBusy(true);
    const sent = await uploadMedia(await squared(file));
    if (sent.ok) await onPhoto?.(sent.media.url);
    else toast(sent.error, "err");
    setBusy(false);
  }
  return (
    <label className="ms-gface" aria-busy={busy}>
      <GroupPhoto id={id} title={title} photo={photo} px={px} />
      <span><FxIcon name="camera" size={18} /></span>
      <input type="file" accept="image/*" className="sr-only" aria-label="Changer la photo du groupe" disabled={busy} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void pick(file);
      }} />
    </label>
  );
}
