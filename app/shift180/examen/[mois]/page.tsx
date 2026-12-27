"use client";

/** Un examen : `/shift180/examen/3` pour un mois, `/shift180/examen/final` pour le diplôme. */
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { toneOf } from "@/components/shift180/CourseList";
import { Examen } from "@/components/shift180/Examen";
import { useShift180 } from "@/components/shift180/useShift180";
import { useSession } from "@/hooks/useSession";
import { fetchCertificates } from "@/lib/cours/examens/client";
import { FINAL, isExam, labelOf, missingFor, SUBJECTS, type Certificate } from "@/lib/cours/examens/regles";

export default function ExamPage({ params }: { params: Promise<{ mois: string }> }) {
  const { mois } = use(params);
  const exam = mois === "final" ? FINAL : Number(mois);
  const known = isExam(exam) && (mois === "final" || exam < FINAL);
  const { profile } = useSession();
  const me = profile?.id ?? null;
  const { mine, failed, load } = useShift180(me);
  const [list, setList] = useState<Certificate[] | null>(null);
  useEffect(() => {
    if (!me) return;
    let alive = true;
    void fetchCertificates(me).then((next) => {
      if (alive) setList(next);
    });
    return () => {
      alive = false;
    };
  }, [me]);
  const got = list?.find((one) => one.exam === exam);
  const missing = known && mine && list ? missingFor(exam, mine.passed, list.map((one) => one.exam)) : null;

  return (
    <AppShell title="Examen" path="~/shift180">
      <div className="s18 s18-page">
        {!known ? (
          <Note title="Cet examen n’existe pas" text="Il y en a un par mois, puis l’examen final." />
        ) : failed ? (
          <section className="s18-step">
            <h2 className="disp">Ton avancement ne se charge pas</h2>
            <p>Vérifie ta connexion, puis réessaie.</p>
            <button type="button" className="btn pri lg" onClick={() => void load()}>Réessayer</button>
          </section>
        ) : missing === null || !me ? (
          <div className="s18-wait" role="status" aria-label="Chargement de l’examen"><span /></div>
        ) : (
          <>
            <header className="s18-top" style={toneOf(exam === FINAL ? 4 : exam)}>
              <p>{labelOf(exam)}</p>
              <h2 className="disp">{SUBJECTS[exam]}</h2>
            </header>
            {got ? (
              <Note title="Déjà obtenu" text={`Tu as réussi cet examen avec ${got.score} %.`} href={`/diplome/${got.code}`} action={exam === FINAL ? "Voir mon diplôme" : "Voir mon certificat"} />
            ) : missing > 0 ? (
              <Note
                title="Pas encore ouvert"
                text={exam === FINAL ? `Il te manque ${missing} certificat${missing > 1 ? "s" : ""} de mois.` : `Il te reste ${missing} exercice${missing > 1 ? "s" : ""} à réussir dans le mois ${exam}.`}
              />
            ) : (
              <Examen me={me} exam={exam} name={profile?.prenom ?? ""} />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function Note({ title, text, href = "/shift180", action = "Revenir aux cours" }: { title: string; text: string; href?: string; action?: string }) {
  return (
    <section className="s18-step">
      <h2 className="disp">{title}</h2>
      <p>{text}</p>
      <Link href={href} className="btn pri lg">{action}</Link>
    </section>
  );
}
