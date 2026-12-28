/**
 * Le résumé d'Enflesh, traduit en jours.
 *
 * Il donne un nombre de jours, pas leur liste ni leurs dates. Shift180 oblige à
 * valider dans l'ordre : quand le dernier jour validé est aussi le nombre de
 * jours, ce sont les premiers. Sinon on garde les chiffres sans deviner lesquels.
 * Faute de date par jour, tous portent celle de la dernière mise à jour.
 */
import type { EnfleshShift180Summary } from "@/lib/enflesh/client";
import type { Remote } from "@/lib/shift180/account";

export function fromSummary(body: EnfleshShift180Summary, now = Date.now()): Remote {
  const { completedCount: count, currentDay, calendarStreak, lastCompletedDay, updatedAt } = body.summary;
  const at = updatedAt && Number.isFinite(Date.parse(updatedAt)) ? new Date(Math.min(Date.parse(updatedAt), now)).toISOString() : new Date(now).toISOString();
  const sure = Number.isInteger(count) && count > 0 && count <= 180 && lastCompletedDay === count;
  return {
    done: sure ? Object.fromEntries(Array.from({ length: count }, (_, i) => [i + 1, at])) : {},
    checks: {},
    count: Number.isInteger(count) ? Math.max(0, Math.min(180, count)) : 0,
    current: Number.isInteger(currentDay) && currentDay >= 1 && currentDay <= 181 ? currentDay : null,
    streak: Number.isInteger(calendarStreak) && calendarStreak >= 0 ? calendarStreak : null,
    updatedAt: updatedAt ? at : null,
  };
}
