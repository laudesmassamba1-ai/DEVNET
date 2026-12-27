"use client";

import { useEffect, useRef, useState } from "react";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { useToast } from "@/components/Toast";
import { deliveryOf, fetchPrefs, savePrefs, withDelivery, type Delivery, type NotificationPrefs as Prefs } from "@/lib/notification-prefs";

const KINDS: { id: string; label: string; icon: FxIconName; levels?: Delivery[] }[] = [
  { id: "message", label: "Messages", icon: "msg" },
  { id: "groupe", label: "Groupes", icon: "users", levels: ["tout", "app"] },
  { id: "mention", label: "Mentions", icon: "user" },
  { id: "comment", label: "Commentaires", icon: "msg" },
  { id: "like", label: "Likes", icon: "heart" },
  { id: "follow", label: "Nouveaux abonnés", icon: "user" },
  { id: "demande", label: "Demandes reçues", icon: "inbox" },
  { id: "reponse", label: "Réponses à tes demandes", icon: "check" },
  { id: "live", label: "Directs", icon: "live" },
];
const LEVELS: { id: Delivery; label: string }[] = [
  { id: "tout", label: "Alerte" },
  { id: "app", label: "Sans alerte" },
  { id: "rien", label: "Rien" },
];
const hours = Array.from({ length: 24 }, (_, i) => i);

/** Trois niveaux par genre, les heures calmes, et le point de la semaine. */
export function NotificationPrefs({ me }: { me: string }) {
  const toast = useToast();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [failed, setFailed] = useState(false);
  const last = useRef(Promise.resolve());

  useEffect(() => {
    let alive = true;
    void fetchPrefs(me).then((res) => {
      if (!alive) return;
      setFailed(res.error);
      if (!res.error) setPrefs(res.prefs);
    });
    return () => {
      alive = false;
    };
  }, [me]);

  // Chaque geste s'enregistre seul, dans l'ordre où il est fait.
  function change(next: Prefs) {
    const before = prefs;
    setPrefs(next);
    last.current = last.current.then(async () => {
      if (await savePrefs(me, next)) return;
      setPrefs(before);
      toast("Ce réglage n'a pas été gardé, réessaie", "err");
    });
  }

  if (failed) return <p className="dsec-note" role="alert">Tes préférences ne se sont pas chargées. Recharge la page.</p>;
  if (!prefs) return null;
  const quiet = prefs.quiet_from !== null && prefs.quiet_to !== null;

  return (
    <div className="dsec-sub npf">
      <h3>Ce que tu reçois</h3>
      <ul>
        {KINDS.map((one) => {
          const now = deliveryOf(prefs, one.id);
          return (
            <li key={one.id}>
              <span><FxIcon name={one.icon} size={18} /> {one.label}</span>
              <div className="cx-seg" role="group" aria-label={one.label}>
                <SlideMark on={now} />
                {LEVELS.filter((level) => !one.levels || one.levels.includes(level.id)).map((level) => (
                  <button key={level.id} type="button" aria-pressed={now === level.id} onClick={() => change(withDelivery(prefs, one.id, level.id))}>{level.label}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="lvs-note mb-6">« Sans alerte » range la notification dans l’application, sans bannière. Un appel sonne toujours.</p>

      <h3>Heures calmes</h3>
      <label className="skc-check">
        <input type="checkbox" checked={quiet} onChange={(e) => change({ ...prefs, quiet_from: e.target.checked ? 22 : null, quiet_to: e.target.checked ? 7 : null })} />
        Aucune bannière pendant ces heures
      </label>
      {quiet ? (
        <div className="npf-h">
          {([["De", "quiet_from"], ["À", "quiet_to"]] as const).map(([label, key]) => (
            <label key={key}>{label}
              <select className="cx-in" value={prefs[key] ?? 0} onChange={(e) => change({ ...prefs, [key]: Number(e.target.value) })}>
                {hours.map((h) => <option key={h} value={h}>{h} h</option>)}
              </select>
            </label>
          ))}
        </div>
      ) : null}
      <label className="skc-check">
        <input type="checkbox" checked={prefs.weekly_recap} onChange={(e) => change({ ...prefs, weekly_recap: e.target.checked })} />
        Afficher ma semaine en haut des notifications
      </label>
    </div>
  );
}
