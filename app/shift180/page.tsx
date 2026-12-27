"use client";

/**
 * Shift180 : choisir ses cours, avancer jour après jour, partager.
 *
 * Le membre ne configure rien et ne quitte pas DevNet : les leçons sont ici
 * (`/shift180/jour/N`), ses étapes aussi (migrations 117 et 119), et elles
 * restent privées tant qu'il ne les publie pas.
 */

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PrimaryButton } from "@/components/Avatar";
import { useToast } from "@/components/Toast";
import { SlideMark } from "@/components/flamme/SlideMark";
import { HouseArt } from "@/components/flamme/HouseArt";
import { Swap } from "@/components/flamme/Swap";
import { Chemin } from "@/components/shift180/Chemin";
import { Bilan } from "@/components/shift180/Bilan";
import { Chapters, Credits } from "@/components/shift180/Chapters";
import { CourseList, toneOf } from "@/components/shift180/CourseList";
import { DayPanel } from "@/components/shift180/DayPanel";
import { DaySheet } from "@/components/shift180/DaySheet";
import { Lexique } from "@/components/shift180/Lexique";
import { Diplomes } from "@/components/shift180/Diplomes";
import { LinkAccount } from "@/components/shift180/LinkAccount";
import { Share } from "@/components/shift180/Share";
import { useDay } from "@/components/shift180/useDay";
import { useShift180 } from "@/components/shift180/useShift180";
import { useSession } from "@/hooks/useSession";
import { canUndo, coursesOf, dayState, doneDays, leadCourse, recapText, shareText, standing, streakOf, type Shift180Day } from "@/lib/shift180/course";

const VIEWS = [
  ["jour", "Aujourd’hui"],
  ["programme", "Programme"],
  ["bilan", "Progression"],
  ["diplomes", "Diplômes"],
  ["lexique", "Lexique"],
] as const;
type View = (typeof VIEWS)[number][0];

export default function Shift180Page() {
  const { profile } = useSession();
  const toast = useToast();
  const me = profile?.id ?? null;
  const { catalog, mine, failed, load, follow, leave, save } = useShift180(me);
  const [month, setMonth] = useState<number | null>(null);
  const [dayNumber, setDayNumber] = useState<number | null>(null);
  const [picked, setPicked] = useState<View | null>(null);
  const [reading, setReading] = useState<{ day: Shift180Day; open: boolean } | null>(null);
  const [sharing, setSharing] = useState<{ text: string; open: boolean } | null>(null);
  /* L'heure se lit après le montage, puis au retour sur l'écran : un jour
     fermé la veille s'ouvre sans recharger. */
  const [now, setNow] = useState(0);
  useEffect(() => {
    const read = () => setNow(Date.now());
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [mine]);

  const courses = useMemo(() => (catalog?.kind === "ok" ? coursesOf(catalog.days) : []), [catalog]);
  /* Un jour retiré du catalogue ne compte plus, nulle part à l'écran. */
  const known = new Set(courses.flatMap((one) => one.days.map((each) => each.dayNumber)));
  const progress = (mine?.progress ?? []).filter((one) => known.has(one.day_number));
  const months = mine?.months ?? [];
  const done = doneDays(progress);
  const followed = courses.filter((course) => months.includes(course.month));
  const course = followed.find((one) => one.month === month) ?? leadCourse(followed, progress);
  const at = course ? standing(course, done) : null;
  const day = course ? (course.days.find((one) => one.dayNumber === dayNumber) ?? at?.current ?? course.days.at(-1)!) : null;
  const row = progress.find((one) => one.day_number === day?.dayNumber);
  const act = useDay(day, row, save);
  const total = courses.reduce((sum, one) => sum + one.days.length, 0);
  const validated = courses.reduce((sum, one) => sum + standing(one, done).done, 0);
  /* Sans cours suivi, « Aujourd'hui » n'a rien à montrer : on ouvre le programme. */
  const view: View = picked ?? (course ? "jour" : "programme");
  const readCourse = reading ? courses.find((one) => one.month === reading.day.monthNumber) : undefined;
  const waiting = !me || !catalog || (!mine && !failed) || !now;

  async function tell(ok: Promise<boolean>) {
    if (!(await ok)) toast("Pas enregistré, vérifie ta connexion", "err");
  }

  async function finish(end: () => Promise<void>) {
    // Le panneau reste sur ce jour : on le voit se terminer, puis on partage.
    if (day) setDayNumber(day.dayNumber);
    await end();
  }

  function goTo(next: Shift180Day) {
    setMonth(next.monthNumber);
    setDayNumber(next.dayNumber);
    setPicked("jour");
    setReading((now) => (now ? { ...now, open: false } : now));
  }

  function openMonth(next: number) {
    setMonth(next);
    setDayNumber(null);
  }

  function start(next: number) {
    /* Le premier cours suivi ouvre sa première leçon ; ensuite on reste au
       programme, on est peut-être en train d'en choisir plusieurs. */
    if (followed.length === 0) setPicked("jour");
    openMonth(next);
    void tell(follow(next));
  }

  return (
    <AppShell title="Shift180" path="~/shift180">
      <div className="s18">
        {waiting ? (
          <div className="s18-wait" role="status" aria-label="Chargement des cours">
            <span />
            <span />
          </div>
        ) : catalog.kind !== "ok" || failed || courses.length === 0 ? (
          <Closed kind={failed ? "down" : "offline"} onRetry={() => void load()} />
        ) : (
          <>
            <div className="da-tabs s18-tabs">
              <div className="da-tabs__list" role="tablist" aria-label="Shift180">
                <SlideMark on={view} />
                {VIEWS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`s18-tab-${id}`}
                    aria-selected={view === id}
                    aria-controls="s18-view"
                    className={`da-tabs__item${view === id ? " da-tabs__item--on" : ""}`}
                    onClick={() => setPicked(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div id="s18-view" role="tabpanel" aria-labelledby={`s18-tab-${view}`} key={view} className="s18-view">
              {view === "lexique" ? (
                <Lexique />
              ) : view === "bilan" ? (
                <>
                <Bilan
                  courses={courses}
                  progress={progress}
                  now={now}
                  onRead={(one) => setReading({ day: one, open: true })}
                  onShare={() => setSharing({ text: recapText(validated, total, streakOf(progress, now)), open: true })}
                  onBrowse={() => setPicked("programme")}
                />
                {me && mine ? <LinkAccount me={me} mine={mine} onChange={() => void load()} /> : null}
                </>
              ) : view === "diplomes" ? (
                me ? <Diplomes me={me} passed={mine?.passed ?? []} /> : null
              ) : view === "programme" ? (
                <>
                  {course ? null : (
                    <header className="s18-intro">
                      <h2 className="disp">{total} jours pour apprendre à construire le web</h2>
                      <p>Chaque mois contient 30 leçons. Tu peux commencer par celui que tu veux.</p>
                    </header>
                  )}
                  <CourseList
                    courses={courses}
                    followed={months}
                    progress={progress}
                    now={now}
                    first={course?.month ?? null}
                    onRead={(one) => setReading({ day: one, open: true })}
                    onFollow={start}
                    onLeave={(next) => void tell(leave(next))}
                  />
                  <Chapters chapters={catalog.chapters} done={mine?.chapters ?? []} />
                  <Credits />
                </>
              ) : course && day && at ? (
                <div className="s18-now" style={toneOf(course.month)}>
                  {followed.length > 1 ? (
                    <div className="s18-mine" role="group" aria-label="Cours suivis">
                      {followed.map((one) => (
                        <button key={one.month} type="button" aria-pressed={one.month === course.month} style={toneOf(one.month)} onClick={() => openMonth(one.month)}>
                          Mois {one.month}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <DayPanel
                    day={day}
                    state={dayState(course, day, progress, now)}
                    checks={act.checks}
                    passed={mine?.passed.includes(day.dayNumber) ?? false}
                    busy={act.busy}
                    undo={canUndo(course, day, done) ? () => void finish(act.undo) : undefined}
                    lesson={`/shift180/jour/${day.dayNumber}`}
                    onCheck={act.check}
                    onFinish={() => void finish(act.finish)}
                    onShare={() => setSharing({ text: shareText(day, validated), open: true })}
                  />
                  <section className="s18-path" aria-label={`Mois ${course.month}, ${at.done} jours validés sur ${at.total}`}>
                    <header>
                      <h2 className="disp">Mois {course.month}</h2>
                      <p>
                        <b><Swap>{at.done}</Swap></b> sur {at.total}
                        <span>Série de <Swap>{streakOf(progress, now)}</Swap> j</span>
                      </p>
                    </header>
                    <Chemin
                      days={course.days}
                      states={course.days.map((one) => dayState(course, one, progress, now))}
                      open={day.dayNumber}
                      onOpen={(number) => {
                        const one = course.days.find((each) => each.dayNumber === number)!;
                        if (dayState(course, one, progress, now) === "ferme") setReading({ day: one, open: true });
                        else setDayNumber(number);
                      }}
                    />
                  </section>
                </div>
              ) : (
                <section className="s18-step">
                  <HouseArt file="livres" />
                  <h2 className="disp">Aucun cours suivi</h2>
                  <p>Choisis un mois dans le programme pour commencer.</p>
                  <PrimaryButton onClick={() => setPicked("programme")}>Voir le programme</PrimaryButton>
                </section>
              )}
            </div>

            {reading && readCourse ? (
              <DaySheet
                day={reading.day}
                state={dayState(readCourse, reading.day, progress, now)}
                followed={months.includes(reading.day.monthNumber)}
                open={reading.open}
                onClose={() => setReading({ ...reading, open: false })}
                onGo={() => goTo(reading.day)}
                onFollow={() => {
                  start(reading.day.monthNumber);
                  setPicked("jour");
                  setReading({ ...reading, open: false });
                }}
              />
            ) : null}
            {sharing && me ? <Share me={me} text={sharing.text} open={sharing.open} onClose={() => setSharing({ ...sharing, open: false })} /> : null}
          </>
        )}
      </div>
    </AppShell>
  );
}

const CLOSED = {
  down: ["prise", "Ton avancement ne se charge pas", "Il est bien enregistré. Réessaie dans un instant."],
  offline: ["prise", "Pas de réseau", "Ton avancement est enregistré. Reconnecte-toi à internet pour continuer."],
} as const;

function Closed({ kind, onRetry }: { kind: keyof typeof CLOSED; onRetry: () => void }) {
  const [art, title, text] = CLOSED[kind];
  return (
    <section className="s18-step">
      <HouseArt file={art} />
      <h2 className="disp">{title}</h2>
      <p>{text}</p>
      <PrimaryButton onClick={onRetry}>Réessayer</PrimaryButton>
    </section>
  );
}
