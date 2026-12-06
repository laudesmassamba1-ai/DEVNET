"use client";

/**
 * Le type d'une note vocale prête à partir.
 *
 * La forme d'onde et la durée voyagent avec le fichier : elles décrivent
 * la note, et c'est le message qui les range. Les calculer à nouveau à la
 * lecture serait impossible — une forme ne se retrouve pas dans un Opus
 * sans le décoder.
 */
export type RecordedNote = {
  file: File;
  /** 48 colonnes hexadécimales (`lib/voice/waveform.ts`). */
  waveform: string;
  /** Durée réelle mesurée par l'enregistreur, en millisecondes. */
  durationMs: number;
};

/** Convertit une note en champs de message (média + mesures). */
export function noteFields(note: RecordedNote | null | undefined): {
  waveform: string;
  durationMs: number;
} {
  if (!note) return { waveform: "", durationMs: 0 };
  return {
    waveform: note.waveform,
    durationMs: Math.max(0, Math.round(note.durationMs)),
  };
}
