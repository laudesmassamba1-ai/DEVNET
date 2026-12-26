/**
 * Un score lu avant ton vote ne doit pas écraser ton vote.
 *
 * Le fil se relit souvent : après un geste, par le temps réel, au retour sur
 * l'onglet. Une lecture partie avant l'enregistrement d'un vote rapporte
 * l'ancien score ; posée telle quelle, elle faisait dériver le compteur sous
 * le doigt. On retient donc, par publication, quand son vote a été écrit pour
 * la dernière fois, et on garde le score affiché face à une lecture plus
 * ancienne.
 */
const writtenAt = new Map<string, number>();

/** Un vote part : aucune lecture n'est fiable jusqu'à son écriture. */
export function holdScore(postId: string): void {
  writtenAt.set(postId, Number.POSITIVE_INFINITY);
}

/** Le vote est écrit (ou refusé) : les lectures lancées après ont raison. */
export function releaseScore(postId: string, now = Date.now()): void {
  writtenAt.set(postId, now);
}

/** Le score rapporté par une lecture lancée à `since` est-il périmé ? */
export function isScoreStale(postId: string, since: number): boolean {
  // Égalité : la relecture part juste après l'écriture, elle est à jour.
  return (writtenAt.get(postId) ?? 0) > since;
}

/** Les lignes lues, avec le score affiché là où la lecture est périmée. */
export function keepScores<T extends { id: string; likes?: number }>(
  rows: T[],
  shown: T[] | null,
  since: number,
): T[] {
  if (!shown) return rows;
  const current = new Map(shown.map((row) => [row.id, row.likes]));
  return rows.map((row) =>
    current.has(row.id) && isScoreStale(row.id, since) ? { ...row, likes: current.get(row.id) } : row,
  );
}

/**
 * Mes votes relus, sans effacer ceux que je viens de poser : le chargement
 * d'un écran finit parfois après le premier appui.
 */
export function keepVotes<V>(
  read: Record<string, V>,
  shown: Record<string, V>,
  since: number,
): Record<string, V> {
  const next = { ...read };
  for (const [id, at] of writtenAt) {
    if (at <= since) continue;
    if (id in shown) next[id] = shown[id];
    else delete next[id];
  }
  return next;
}
