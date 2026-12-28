import { askHub, hub } from "./kichub-hq";

/**
 * État des sauvegardes, demandé à KICHUB HQ qui les garde.
 *
 * Partagé par `/api/admin/data`, `/api/admin/platform` et les sentinelles : deux
 * écrans qui répondraient avec deux lectures différentes finiraient par
 * diverger, et feraient croire à une sauvegarde qui n'existe pas.
 *
 * Le hub ne rend que le nombre, la date et la taille : ni nom de fichier ni
 * adresse, et ce jeton ne permet pas de télécharger une archive.
 */

export type BackupVerdict = "ok" | "stale" | "missing" | "unconfigured" | "error";

export type BackupState = {
  configured: boolean;
  /** Nombre d'archives rangées dans le hub. */
  count: number | null;
  /** Date de la plus récente. */
  newestAt: string | null;
  /** Taille de la plus récente. */
  newestBytes: number | null;
  verdict: BackupVerdict;
  detail: string;
};

/** Au-delà, une sauvegarde n'est plus une sauvegarde : c'est un souvenir. */
export const BACKUP_STALE_HOURS = 36;

let backupCache: { at: number; value: BackupState } | null = null;
/** Trente secondes : un état de sauvegarde ne change pas plus vite. */
const BACKUP_TTL_MS = 30_000;

export async function readBackupState(): Promise<BackupState> {
  if (backupCache && Date.now() - backupCache.at < BACKUP_TTL_MS) {
    return backupCache.value;
  }
  const value = await readBackupStateUncached();
  backupCache = { at: Date.now(), value };
  return value;
}

async function readBackupStateUncached(): Promise<BackupState> {
  const nothing = { configured: true, count: null, newestAt: null, newestBytes: null };
  const to = hub();
  if (!to) {
    return { ...nothing, configured: false, verdict: "unconfigured", detail: "KICHUB HQ n'est pas relié : aucune copie hors site n'est vérifiable." };
  }
  try {
    const kept = await askHub<{ nombre: number; derniere: string | null; taille: number | null }>(to, "/etat", { timeoutMs: 8_000 });
    if (!kept.nombre || !kept.derniere) {
      return { ...nothing, count: 0, verdict: "missing", detail: "KICHUB HQ n'a reçu aucune sauvegarde." };
    }
    const ageHours = (Date.now() - Date.parse(kept.derniere)) / 3_600_000;
    const stale = !(ageHours <= BACKUP_STALE_HOURS);
    return {
      configured: true,
      count: kept.nombre,
      newestAt: kept.derniere,
      newestBytes: kept.taille,
      verdict: stale ? "stale" : "ok",
      detail: stale
        ? `La sauvegarde la plus récente a ${Math.round(ageHours)} h. Au-delà de ${BACKUP_STALE_HOURS} h, la reprise perdrait trop de données.`
        : `Sauvegarde de ${Math.round(ageHours)} h, vérifiée dans KICHUB HQ.`,
    };
  } catch (error) {
    return { ...nothing, verdict: "error", detail: `KICHUB HQ n'a pas répondu : ${error instanceof Error ? error.message.slice(0, 140) : "lecture impossible"}` };
  }
}
