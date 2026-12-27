"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { toneOf } from "@/components/shift180/CourseList";
import { useShift180 } from "@/components/shift180/useShift180";
import { coursesOf, dayState, doneDays, leadCourse, standing } from "@/lib/shift180/course";

/**
 * Le jour en cours, là où l'on passe déjà : panneau de droite et profil.
 * Rien tant que le catalogue n'est pas là : une carte vide n'apprend rien.
 */
export function Shift180Card({ me }: { me: string | null }) {
  const { catalog, mine } = useShift180(me);
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
  }, []);
  if (catalog?.kind !== "ok" || !mine || !now) return null;
  const courses = coursesOf(catalog.days);
  if (courses.length === 0) return null;
  const followed = courses.filter((course) => mine.months.includes(course.month));
  const lead = leadCourse(followed, mine.progress);

  if (!lead) {
    return (
      <Link href="/shift180" className="s18-card" style={toneOf(4)}>
        <b>Shift180</b>
        <span>180 jours pour apprendre à construire le web. Choisis un mois et commence.</span>
        <em>
          Voir les cours
          <FxIcon name="chev" size={16} />
        </em>
      </Link>
    );
  }
  const at = standing(lead, doneDays(mine.progress));
  const state = at.current ? dayState(lead, at.current, mine.progress, now) : null;
  return (
    <Link href="/shift180" className="s18-card" style={toneOf(lead.month)}>
      <b>{at.current ? `Jour ${at.current.dayNumber}` : `Mois ${lead.month} terminé`}</b>
      <span>{state === "demain" ? "Tu as fini pour aujourd’hui. Reviens demain." : (at.current?.title ?? "Choisis le mois suivant.")}</span>
      <i aria-hidden="true">
        <i style={{ transform: `scaleX(${at.total ? at.done / at.total : 0})` }} />
      </i>
      <em>
        {at.done} sur {at.total} jours
        <FxIcon name="chev" size={16} />
      </em>
    </Link>
  );
}
