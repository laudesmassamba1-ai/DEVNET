"use client";

/** Un chapitre du cours facultatif : rien à débloquer, on le lit quand on veut. */
import Link from "next/link";
import { use } from "react";
import { AppShell } from "@/components/AppShell";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { useToast } from "@/components/Toast";
import { toneOf } from "@/components/shift180/CourseList";
import { LessonView } from "@/components/shift180/LessonView";
import { useShift180 } from "@/components/shift180/useShift180";
import { useSession } from "@/hooks/useSession";
import { haptic } from "@/lib/haptics";
import { fetchChapter } from "@/lib/shift180/lesson";

const TONE = 5;

export default function ChapterPage({ params }: { params: Promise<{ chapitre: string }> }) {
  const number = Number(use(params).chapitre);
  const { profile } = useSession();
  const toast = useToast();
  const { catalog, mine, load, read } = useShift180(profile?.id ?? null);
  const chapters = catalog?.kind === "ok" ? catalog.chapters : [];
  const chapter = chapters.find((one) => one.number === number);
  const next = chapters.find((one) => one.number === number + 1);
  const done = mine?.chapters.includes(number) ?? false;

  return (
    <AppShell title={chapter ? `Chapitre ${number}` : "Shift180"} path="~/shift180">
      <div className="s18 s18-page">
        {!catalog ? (
          <div className="s18-wait" role="status" aria-label="Chargement du chapitre"><span /><span /></div>
        ) : catalog.kind !== "ok" || !chapter ? (
          <section className="s18-step">
            <h2 className="disp">{catalog.kind === "ok" ? "Ce chapitre n’existe pas" : "Le chapitre ne s’ouvre pas"}</h2>
            <p>{catalog.kind === "ok" ? `Le cours a ${chapters.length} chapitres.` : "Vérifie ta connexion, puis réessaie."}</p>
            {catalog.kind === "ok" ? <Link href="/shift180" className="btn pri lg">Voir le programme</Link> : <button type="button" className="btn pri lg" onClick={() => void load()}>Réessayer</button>}
          </section>
        ) : (
          <>
            <header className="s18-top" style={toneOf(TONE)}>
              <p>Architecture des ordinateurs</p>
              <h2 className="disp">{chapter.title}</h2>
            </header>
            <LessonView key={number} load={() => fetchChapter(number)} day={number} month={TONE} />
            <section className="s18-day" style={toneOf(TONE)}>
              <h2 className="disp">À retenir</h2>
              <ul className="s18-keep">{chapter.keep.map((one) => <li key={one}>{one}</li>)}</ul>
              {mine ? (
                <div className="s18-day__go">
                  <button
                    type="button"
                    className="s18-go"
                    aria-pressed={done}
                    onClick={() => {
                      haptic("light");
                      void read(number, !done).then((ok) => {
                        if (!ok) toast("Pas enregistré, vérifie ta connexion", "err");
                      });
                    }}
                  >
                    <FxIcon name={done ? "check" : "plus"} size={20} />
                    <Swap>{done ? "Chapitre lu" : "Marquer comme lu"}</Swap>
                  </button>
                </div>
              ) : null}
            </section>
            {next ? (
              <nav className="s18-near" aria-label="Chapitre suivant">
                <span />
                <Link href={`/shift180/cours/${next.number}`}>
                  <small>Chapitre {next.number}</small>
                  {next.title}
                </Link>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
