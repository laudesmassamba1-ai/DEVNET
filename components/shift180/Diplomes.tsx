"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { toneOf } from "@/components/shift180/CourseList";
import { fetchCertificates } from "@/lib/cours/examens/client";
import { FINAL, missingFor, PASS, sizeOf, SUBJECTS, TRIES_A_DAY, type Certificate } from "@/lib/cours/examens/regles";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Les six certificats et le diplôme : ce qui est obtenu, ce qui manque, ce qui s'ouvre. */
export function Diplomes({ me, passed }: { me: string; passed: number[] }) {
  const [list, setList] = useState<Certificate[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchCertificates(me).then((next) => {
      if (alive) setList(next);
    });
    return () => {
      alive = false;
    };
  }, [me]);
  const have = list.map((one) => one.exam);

  return (
    <div className="s18-certs">
      <header className="s18-intro">
        <h2 className="disp">Tes certificats</h2>
        <p>Réussis les 30 exercices d’un mois, puis son examen : {sizeOf(1)} questions, {PASS * 100} % de bonnes réponses. Les six certificats ouvrent l’examen final.</p>
      </header>
      <ol>
        {[1, 2, 3, 4, 5, 6, FINAL].map((exam) => {
          const got = list.find((one) => one.exam === exam);
          const missing = missingFor(exam, passed, have);
          const need = exam === FINAL ? 6 : 30;
          const done = need - missing;
          return (
            <li key={exam} data-final={exam === FINAL || undefined} data-got={got ? true : undefined} style={exam === FINAL ? undefined : toneOf(exam)}>
              <svg viewBox="0 0 60 60" width="60" height="60" fill="none" aria-hidden="true">
                <circle cx="30" cy="30" r="26" />
                <circle cx="30" cy="30" r="26" pathLength={1} strokeDasharray={`${done / need} 1`} transform="rotate(-90 30 30)" data-on={done > 0 || undefined} />
                <text x="30" y="37" textAnchor="middle" fontSize="20" fontWeight="800">{exam === FINAL ? "180" : exam}</text>
              </svg>
              <div>
                <h3>{SUBJECTS[exam]}</h3>
                <p>
                  {got ? `Obtenu avec ${got.score} %` : missing === 0 ? "L’examen est ouvert" : exam === FINAL ? `${plural(done, "certificat", "certificats")} sur 6` : `${plural(done, "exercice réussi", "exercices réussis")} sur 30`}
                </p>
              </div>
              {got ? (
                <Link className="btn" href={`/diplome/${got.code}`}>
                  <FxIcon name="award" size={18} />
                  {exam === FINAL ? "Mon diplôme" : "Mon certificat"}
                </Link>
              ) : missing === 0 ? (
                <Link className="btn pri" href={`/shift180/examen/${exam === FINAL ? "final" : exam}`}>Passer l’examen</Link>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="s18-credits">
        {TRIES_A_DAY} essais par jour et par examen. DevNet délivre ces certificats et chacun peut les vérifier avec leur code. Ce ne sont pas des diplômes d’État, et Enflesh ne les délivre pas.
      </p>
    </div>
  );
}
