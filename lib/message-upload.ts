/** Un fichier choisi devient une pièce jointe, prête à partir. */
import { fileMime } from "@/lib/files";
import { mediaKindOf, uploadFile, uploadMedia, type UploadProgress } from "@/lib/media";
import type { MessageAttachment } from "@/lib/message-media";
import { noteFields, type RecordedNote } from "@/lib/voice/note";

export const MAX_AT_ONCE = 10;
export type Prepared = { attachment?: MessageAttachment; error?: string; note?: string };

/** Ce qu'on pourra envoyer de cette sélection, et ce qui a été écarté. */
export function sortFiles(files: File[]): { kept: File[]; refused: string | null } {
  const good = files.filter((file) => mediaKindOf(file) !== null || fileMime(file.name) !== null);
  const kept = good.slice(0, MAX_AT_ONCE);
  const bad = files.find((file) => !good.includes(file));
  return {
    kept,
    refused: bad ? `« ${bad.name} » n'est pas un genre de fichier accepté` : good.length > MAX_AT_ONCE ? `${MAX_AT_ONCE} fichiers à la fois, pas plus` : null,
  };
}

export async function prepareFile(file: File, onProgress?: (progress: UploadProgress) => void, voice?: RecordedNote): Promise<Prepared> {
  const kind = mediaKindOf(file);
  if (!kind || kind === "file") {
    const sent = await uploadFile(file, onProgress);
    return sent.ok
      ? { attachment: { kind: "media", url: sent.media.url, mediaType: "file", name: sent.media.name ?? file.name, size: sent.media.size ?? file.size } }
      : { error: sent.error };
  }
  let ready = file;
  let note: string | undefined;
  if (kind === "video") {
    // Une vidéo que les autres appareils ne savent pas lire est convertie avant de partir.
    const { prepareVideoForUpload } = await import("@/lib/video-compat");
    const result = await prepareVideoForUpload(file);
    ready = result.file;
    note = result.note ?? undefined;
  }
  const sent = await uploadMedia(ready, onProgress);
  if (!sent.ok) return { error: sent.error, note };
  const fields = noteFields(voice);
  return { note, attachment: { kind: "media", url: sent.media.url, mediaType: sent.media.kind, waveform: fields.waveform, durationMs: fields.durationMs } };
}
