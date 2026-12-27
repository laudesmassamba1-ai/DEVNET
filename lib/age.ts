/** L'âge minimum d'un compte. En France, la loi le fixe à quinze ans sans accord parental. */
export const MIN_AGE = 15;

/** Ce qui empêche d'accepter cette date de naissance (`AAAA-MM-JJ`), ou `null`. */
export function ageProblem(value: string, now = new Date()): string | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const at = parts ? new Date(`${value}T00:00:00Z`) : null;
  if (!parts || !at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value || Number(parts[1]) < 1900) {
    return "Indique ta date de naissance";
  }
  const limit = new Date(Date.UTC(now.getUTCFullYear() - MIN_AGE, now.getUTCMonth(), now.getUTCDate()));
  return at > limit ? `Il faut avoir ${MIN_AGE} ans pour utiliser DevNet` : null;
}
