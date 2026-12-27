"use client";

/** La leçon d'un jour : la lire, essayer, cocher, valider, sans quitter DevNet. */
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FxIcon } from "@/components/flamme/FxIcon";
import { toneOf } from "@/components/shift180/CourseList";
import { DayPanel } from "@/components/shift180/DayPanel";
import { LessonView } from "@/components/shift180/LessonView";
import { ShareSheet } from "@/components/ShareSheet";
import { Share } from "@/components/shift180/Share";
import { useDay } from "@/components/shift180/useDay";
import { useShift180 } from "@/components/shift180/useShift180";
import { useSession } from "@/hooks/useSession";
import { canUndo, coursesOf, dayState, doneDays, shareText } from "@/lib/shift180/course";
import { fetchLesson } from "@/lib/shift180/lesson";

export default function LessonPage({ params }: { params: Promise<{ jour: string }> }) {
  const number = Number(use(params).jour);
  const { profile } = useSession();
  const me = profile?.id ?? null;
  const { catalog, mine, failed, load, follow, save, pass } = useShift180(me);
  const [sharing, setSharing] = useState(false);
  const [giving, setGiving] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => {
    // L'heure se lit après le montage : elle décide si le jour est ouvert.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
  }, [mine]);

  const days = catalog?.kind === "ok" ? catalog.days : [];
  const day = days.find((one) => one.dayNumber === number) ?? null;
  const row = mine?.progress.find((one) => one.day_number === number);
  const act = useDay(day, row, save);
  const course = day ? coursesOf(days).find((one) => one.month === day.monthNumber) : undefined;
  const done = doneDays(mine?.progress ?? []);
  const state = course && day && mine && now ? dayState(course, day, mine.progress, now) : null;
  const followed = Boolean(day && mine?.months.includes(day.monthNumber));
  const passed = mine?.passed.includes(number) ?? false;
  const near = (step: number) => days.find((one) => one.dayNumber === number + step);

  return (
    <AppShell title={day ? `Jour ${number}` : "Shift180"} path="~/shift180">
      <div className="s18 s18-page">
        {catalog?.kind === "offline" ? (
          <section className="s18-step">
            <h2 className="disp">La leçon ne s’ouvre pas</h2>
            <p>Vérifie ta connexion, puis réessaie.</p>
            <button type="button" className="btn pri lg" onClick={() => void load()}>Réessayer</button>
          </section>
        ) : !catalog ? (
          <div className="s18-wait" role="status" aria-label="Chargement de la leçon"><span /><span /></div>
        ) : !day ? (
          <section className="s18-step">
            <h2 className="disp">Ce jour n’existe pas</h2>
            <p>Le parcours va du jour 1 au jour 180.</p>
            <Link href="/shift180" className="btn pri lg">Voir le programme</Link>
          </section>
        ) : (
          <>
            <header className="s18-top" style={toneOf(day.monthNumber)}>
              <p>Mois {day.monthNumber}</p>
              <h2 className="disp">{day.title}</h2>
              <button type="button" className="s18-send" onClick={() => setGiving(true)}>
                <FxIcon name="share" size={18} />
                Envoyer ou en parler en direct
              </button>
            </header>
            <ShareSheet open={giving} onClose={() => setGiving(false)} title={day.title} url={typeof window === "undefined" ? "" : `${window.location.origin}/shift180/jour/${number}`} />
            <LessonView key={number} load={() => fetchLesson(number)} day={number} month={day.monthNumber} me={me} passed={passed} onPass={(code) => pass(number, code)} />

            {failed ? <p className="s18-sample">Ton avancement ne se charge pas. Tu peux lire la leçon, mais pas encore la valider.</p> : null}
            {mine && state ? (
              <div className="s18-now" style={toneOf(day.monthNumber)}>
                {!followed ? (
                  <section className="s18-day">
                    <h2 className="disp">Suis le mois {day.monthNumber} pour valider ce jour</h2>
                    <div className="s18-day__go">
                      <button type="button" className="s18-go" onClick={() => void follow(day.monthNumber)}>
                        <FxIcon name="plus" size={20} />
                        Suivre le mois
                      </button>
                    </div>
                  </section>
                ) : state === "ferme" ? (
                  <p className="s18-sample">Tu peux lire cette leçon. Pour la valider, termine d’abord le jour précédent, puis reviens le lendemain.</p>
                ) : (
                  <DayPanel
                    day={day}
                    state={state}
                    checks={act.checks}
                    passed={passed}
                    busy={act.busy}
                    undo={course && canUndo(course, day, done) ? () => void act.undo() : undefined}
                    onCheck={act.check}
                    onFinish={() => void act.finish()}
                    onShare={() => setSharing(true)}
                  />
                )}
              </div>
            ) : null}

            <nav className="s18-near" aria-label="Autres leçons">
              {near(-1) ? (
                <Link href={`/shift180/jour/${number - 1}`}>
                  <small>Jour {number - 1}</small>
                  {near(-1)!.title}
                </Link>
              ) : <span />}
              {near(1) ? (
                <Link href={`/shift180/jour/${number + 1}`}>
                  <small>Jour {number + 1}</small>
                  {near(1)!.title}
                </Link>
              ) : null}
            </nav>
            {me ? <Share me={me} text={shareText(day, done.size)} open={sharing} onClose={() => setSharing(false)} /> : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
