"use client";

import { useEffect, useState } from "react";
import { VideoEmbedCard } from "@/components/VideoEmbedCard";
import { LessonBody } from "@/components/shift180/LessonBody";
import { Atelier } from "@/components/shift180/Atelier";
import { parseVideoUrl } from "@/lib/video-embed";
import type { Lesson } from "@/lib/shift180/lesson";

/** Une leçon entière : le cours, ses vidéos, puis l'exercice corrigé. */
export function LessonView({
  load,
  day,
  month,
  me = null,
  passed = false,
  onPass,
}: {
  load: () => Promise<Lesson | null>;
  day: number;
  month: number;
  me?: string | null;
  /** L'exercice de ce jour est déjà réussi. */
  passed?: boolean;
  onPass?: (code: string) => Promise<boolean>;
}) {
  const [lesson, setLesson] = useState<Lesson | null | undefined>(undefined);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let alive = true;
    void load().then((value) => {
      if (alive) setLesson(value);
    });
    return () => {
      alive = false;
    };
    // `load` change à chaque rendu : la leçon ne dépend que de son numéro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, again]);

  if (lesson === undefined) {
    return (
      <div className="s18-wait" role="status" aria-label="Chargement de la leçon">
        <span />
        <span />
      </div>
    );
  }
  if (lesson === null) {
    return (
      <section className="s18-step">
        <h2 className="disp">La leçon ne s’ouvre pas</h2>
        <p>Vérifie ta connexion, puis réessaie.</p>
        <button
          type="button"
          className="btn pri lg"
          onClick={() => {
            setLesson(undefined);
            setAgain((n) => n + 1);
          }}
        >
          Réessayer
        </button>
      </section>
    );
  }
  return (
    <>
      <LessonBody body={lesson.body} words={lesson.words} month={month} />
      {lesson.videos.length ? (
        <section className="s18-videos">
          <h2>En vidéo</h2>
          {lesson.videos.map((video) => {
            const embed = parseVideoUrl(`https://www.youtube.com/watch?v=${video.id}`);
            return embed?.kind === "plateforme" ? (
              <div key={video.id}>
                <VideoEmbedCard embed={embed} title={video.title} />
                <small>{video.by}</small>
              </div>
            ) : null;
          })}
        </section>
      ) : null}
      {lesson.exercise || lesson.code ? <Atelier key={day} day={day} me={me} month={month} exercise={lesson.exercise ?? null} code={lesson.code} passed={passed} onPass={onPass} /> : null}
    </>
  );
}
