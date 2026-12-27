"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { api } from "@/lib/api/client";
import { fetchObject, objectOf } from "@/lib/objects";
import { fetchProjects } from "@/lib/repo";
import { fetchMine } from "@/lib/shift180/client";

type Choice = { path: string; title: string; from: string };

/** Ce que l'hôte a sous la main : sa leçon en cours, ses projets, ses publications. */
async function atHand(me: string): Promise<Choice[]> {
  const [mine, projects, posts] = await Promise.all([
    fetchMine(me).catch(() => null),
    fetchProjects(me).catch(() => []),
    api.from("posts").select("id, text").eq("author_id", me).order("created_at", { ascending: false }).limit(4),
  ]);
  const done = Math.max(0, ...(mine?.progress ?? []).filter((day) => day.done_at).map((day) => day.day_number));
  const lesson = mine && mine.months.length > 0 ? await fetchObject(objectOf(`/shift180/jour/${Math.min(180, done + 1)}`)!) : null;
  const flat = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 90);
  return [
    ...(lesson ? [{ path: lesson.path, title: lesson.title, from: lesson.note }] : []),
    ...projects.slice(0, 5).map((project) => ({ path: `/projects/${project.id}`, title: project.name, from: "Ton projet" })),
    ...((posts.data as { id: string; text: string }[] | null) ?? []).filter((post) => post.text.trim()).map((post) => ({ path: `/post/${post.id}`, title: flat(post.text), from: "Ta publication" })),
  ];
}

/** Épingler ce dont on parle, ou poser une question à la salle. */
export function PinSheet({ me, prompt, href, onAsk, onPin, onClose }: {
  me: string;
  prompt: string;
  href: string;
  onAsk: (prompt: string) => void;
  onPin: (choice: { path: string; title: string } | null) => void;
  onClose: () => void;
}) {
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let alive = true;
    void atHand(me).then((rows) => alive && setChoices(rows));
    return () => {
      alive = false;
    };
  }, [me]);

  async function paste(raw: string) {
    const ref = objectOf(raw.trim());
    const found = ref && (await fetchObject(ref));
    if (!found) return setProblem("Colle l'adresse d'une leçon, d'un projet, d'une publication ou d'un profil de DevNet.");
    onPin(found);
  }

  return (
    <Sheet open onClose={onClose} title="Épingler dans le direct">
      <div className="lpn">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onAsk(String(new FormData(event.currentTarget).get("q") ?? "").trim().slice(0, 160));
          }}
        >
          <label htmlFor="lpn-q">Une question à la salle</label>
          <span className="lpn-row">
            <input id="lpn-q" name="q" className="skc-field" defaultValue={prompt} maxLength={160} placeholder="Vous utilisez quoi pour vos tests ?" />
            <button type="submit">{prompt ? "Changer" : "Poser"}</button>
          </span>
          {prompt ? <button type="button" className="lpn-off" onClick={() => onAsk("")}>Retirer la question</button> : null}
        </form>
        <div>
          <p className="lpn-t">Ce dont tu parles</p>
          <ul>
            {(choices ?? []).map((choice) => (
              <li key={choice.path}>
                <button type="button" aria-pressed={choice.path === href} onClick={() => onPin(choice.path === href ? null : choice)}>
                  <FxIcon name={choice.path === href ? "check" : "pin"} size={19} />
                  <span><b>{choice.title}</b><small>{choice.from}</small></span>
                </button>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void paste(String(new FormData(event.currentTarget).get("lien") ?? ""));
            }}
          >
            <span className="lpn-row">
              <input name="lien" className="skc-field" aria-label="Adresse à épingler" placeholder={choices?.length ? "Ou colle une adresse de DevNet" : "Colle une adresse de DevNet"} />
              <button type="submit">Épingler</button>
            </span>
          </form>
          {problem ? <p role="alert" className="ev-err">{problem}</p> : null}
          {href ? <button type="button" className="lpn-off" onClick={() => onPin(null)}>Retirer l&apos;épingle</button> : null}
        </div>
      </div>
    </Sheet>
  );
}
