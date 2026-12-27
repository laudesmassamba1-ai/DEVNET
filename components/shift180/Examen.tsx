"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { LessonBody } from "@/components/shift180/LessonBody";
import { fetchPassed, handIn, issue, keepDemoExam, openExam, type Refusal } from "@/lib/cours/examens/client";
import { FINAL, MINUTES, PASS, sizeOf, SUBJECTS, TRIES_A_DAY, type Graded, type Opened } from "@/lib/cours/examens/regles";

const SAY: Record<Refusal, string> = {
  session: "Ta session a expiré. Reconnecte-toi pour passer l’examen.",
  early: "Cet examen n’est pas encore ouvert : il reste des exercices à réussir.",
  tired: `Tu as déjà fait ${TRIES_A_DAY} essais en 24 heures. Revois les leçons, puis reviens demain.`,
  slow: "Trop de demandes à la suite. Attends quelques minutes.",
  closed: "Cette copie est déjà rendue. Rouvre l’examen pour un nouvel essai.",
  name: "Écris ton nom complet, entre 2 et 80 caractères.",
  down: "DevNet ne répond pas. Vérifie ta connexion, puis réessaie.",
};

/** `code` entre accents graves, le reste tel quel. */
const rich = (text: string) => text.split("`").map((part, i) => (i % 2 ? <code key={i}>{part}</code> : <Fragment key={i}>{part}</Fragment>));

export function Examen({ me, exam, name }: { me: string; exam: number; name: string }) {
  const [paper, setPaper] = useState<Opened | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [at, setAt] = useState(0);
  const [left, setLeft] = useState(MINUTES);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<(Graded & { late?: boolean }) | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const send = useRef<() => void>(() => undefined);

  useEffect(() => {
    let alive = true;
    void fetchPassed(me, exam).then((best) => {
      if (alive) setPercent(best);
    });
    return () => {
      alive = false;
    };
  }, [me, exam]);

  async function start() {
    setBusy(true);
    setProblem(null);
    const opened = await openExam(exam);
    setBusy(false);
    if (!opened.ok) return setProblem(SAY[opened.why]);
    setAnswers({});
    setAt(0);
    setResult(null);
    setPaper(opened.value);
  }

  async function finish() {
    if (!paper || busy) return;
    setBusy(true);
    setProblem(null);
    const graded = await handIn(paper.attempt, answers);
    setBusy(false);
    if (!graded.ok) return setProblem(SAY[graded.why]);
    await keepDemoExam(me, exam, graded.value);
    setPaper(null);
    setResult(graded.value);
    if (graded.value.passed) setPercent(Math.round((100 * graded.value.score) / graded.value.total));
  }

  useEffect(() => {
    send.current = () => void finish();
  });
  useEffect(() => {
    if (!paper) return;
    const read = () => {
      const minutes = Math.ceil((Date.parse(paper.until) - Date.now()) / 60_000);
      setLeft(Math.max(0, minutes));
      if (minutes <= 0) send.current();
    };
    read();
    const timer = window.setInterval(read, 5_000);
    return () => window.clearInterval(timer);
  }, [paper]);
  /* La question suivante se lit depuis son début. */
  useEffect(() => {
    if (paper) title.current?.focus({ preventScroll: true });
  }, [paper, at]);

  if (paper) {
    const one = paper.questions[at];
    const total = paper.questions.length;
    const given = Object.keys(answers).length;
    return (
      <section className="s18-exam" aria-label={`Examen : ${SUBJECTS[exam]}`}>
        <div className="s18-exam__bar">
          <ol aria-label={`${given} réponses sur ${total}`}>
            {paper.questions.map((each, i) => (
              <li key={each.id}>
                <button type="button" aria-label={`Question ${i + 1}${answers[each.id] === undefined ? "" : ", répondue"}`} aria-current={i === at ? "step" : undefined} data-done={answers[each.id] !== undefined || undefined} onClick={() => setAt(i)} />
              </li>
            ))}
          </ol>
          <p>Question <Swap>{at + 1}</Swap> sur {total}<span>{left} min</span></p>
        </div>
        <fieldset key={one.id}>
          <legend><h2 ref={title} tabIndex={-1} className="disp">{rich(one.text)}</h2></legend>
          {one.code ? <LessonBody body={[["pre", [["code", [one.code]]]]]} words={[]} month={Math.min(exam, 6)} /> : null}
          {one.choices.map((choice, i) => (
            <label key={choice}>
              <input type="radio" name={one.id} checked={answers[one.id] === i} onChange={() => setAnswers((now) => ({ ...now, [one.id]: i }))} />
              <svg viewBox="0 0 26 26" width="26" height="26" fill="none" aria-hidden="true">
                <circle cx="13" cy="13" r="11.500" />
                <path d="m8 13.500 3.500 3.500 6.500-7.500" pathLength={1} />
              </svg>
              <span>{rich(choice)}</span>
            </label>
          ))}
        </fieldset>
        {problem ? <p className="s18-exam__say" role="alert">{problem}</p> : null}
        <div className="s18-exam__go">
          <button type="button" className="btn lg" disabled={at === 0} onClick={() => setAt(at - 1)}>Précédente</button>
          {at < total - 1 ? (
            <button type="button" className="btn pri lg" onClick={() => setAt(at + 1)}>Suivante</button>
          ) : (
            <button type="button" className="btn pri lg" disabled={busy || given < total} onClick={() => void finish()}>
              <Swap>{busy ? "Correction…" : "Rendre ma copie"}</Swap>
            </button>
          )}
        </div>
        {at === total - 1 && given < total ? <p className="s18-exam__say">Il reste {total - given} question{total - given > 1 ? "s" : ""} sans réponse. Les points vides, en haut, les montrent.</p> : null}
      </section>
    );
  }

  if (percent !== null && (!result || result.passed)) return <Claim me={me} exam={exam} name={name} percent={percent} />;

  if (result) {
    return (
      <section className="s18-exam">
        <p className="s18-exam__score disp">{result.score}<small> sur {result.total}</small></p>
        <h2 className="disp">{result.late ? "Le temps est écoulé" : "Pas encore"}</h2>
        <p>Il faut {Math.ceil(result.total * PASS)} bonnes réponses. Voici les leçons à revoir, puis tu repasses l’examen avec d’autres questions.</p>
        <ul className="s18-exam__review">
          {result.review.map((one) => (
            <li key={one.day}><Link href={`/shift180/jour/${one.day}`}><b>Jour {one.day}</b><span>{rich(one.text)}</span><FxIcon name="chev" size={18} /></Link></li>
          ))}
        </ul>
        {problem ? <p className="s18-exam__say" role="alert">{problem}</p> : null}
        <button type="button" className="btn pri lg" disabled={busy} onClick={() => void start()}>Repasser l’examen</button>
      </section>
    );
  }

  return (
    <section className="s18-exam">
      <h2 className="disp">{exam === FINAL ? "L’examen final" : `L’examen du mois ${exam}`}</h2>
      <ul className="s18-exam__rules">
        <li><b>{sizeOf(exam)}</b> questions tirées au sort, une seule bonne réponse à chacune</li>
        <li><b>{Math.ceil(sizeOf(exam) * PASS)}</b> bonnes réponses pour réussir</li>
        <li><b>{MINUTES}</b> minutes, et {TRIES_A_DAY} essais par jour</li>
      </ul>
      {problem ? <p className="s18-exam__say" role="alert">{problem}</p> : null}
      <button type="button" className="btn pri lg" disabled={busy} onClick={() => void start()}>
        <Swap>{busy ? "Ouverture…" : "Commencer"}</Swap>
      </button>
    </section>
  );
}

/** Réussi : le nom à écrire, puis le certificat. */
function Claim({ me, exam, name, percent }: { me: string; exam: number; name: string; percent: number }) {
  const router = useRouter();
  const [text, setText] = useState(name);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const what = exam === FINAL ? "mon diplôme" : "mon certificat";

  async function claim(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const made = await issue(me, exam, text, percent);
    if (made.ok) return router.push(`/diplome/${made.value.code}`);
    setBusy(false);
    setProblem(SAY[made.why]);
  }

  return (
    <section className="s18-exam">
      <p className="s18-exam__score disp"><Swap>{percent}</Swap><small> %</small></p>
      <h2 className="disp">Examen réussi</h2>
      <form onSubmit={(event) => void claim(event)}>
        <label htmlFor="diplome-nom">Le nom à écrire dessus</label>
        <input id="diplome-nom" value={text} onChange={(event) => setText(event.target.value)} autoComplete="name" maxLength={80} aria-describedby="diplome-aide" required />
        <p id="diplome-aide">Il sera écrit sur ton certificat et tu ne pourras plus le changer.</p>
        {problem ? <p className="s18-exam__say" role="alert">{problem}</p> : null}
        <button type="submit" className="btn pri lg" disabled={busy || text.trim().length < 2}>
          <FxIcon name="award" size={18} />
          <Swap>{busy ? "Un instant…" : `Recevoir ${what}`}</Swap>
        </button>
      </form>
    </section>
  );
}
