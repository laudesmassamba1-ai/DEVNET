"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { call } from "@/lib/api/call";
import { usingDemoData } from "@/lib/api/client";
import { fetchPrefs } from "@/lib/notification-prefs";

type Recap = { posts: number; likes: number; comments: number; followers: number; commits: number; best: { id: string; text: string; likes: number } | null };
const LINES: [keyof Omit<Recap, "best">, string, string][] = [
  ["posts", "publication", "publications"],
  ["likes", "like reçu", "likes reçus"],
  ["comments", "commentaire reçu", "commentaires reçus"],
  ["followers", "nouvel abonné", "nouveaux abonnés"],
  ["commits", "commit", "commits"],
];

/** Les sept derniers jours du membre. Rien s'il ne s'est rien passé. */
export function WeekRecap({ me }: { me: string }) {
  const [recap, setRecap] = useState<Recap | null>(null);
  useEffect(() => {
    let alive = true;
    if (usingDemoData()) return;
    void fetchPrefs(me).then(async ({ prefs }) => {
      if (!prefs.weekly_recap) return;
      const { data } = await call<Recap>("week_recap", {});
      if (alive && data) setRecap(data);
    });
    return () => {
      alive = false;
    };
  }, [me]);
  const lines = recap ? LINES.filter(([key]) => recap[key] > 0) : [];
  if (!recap || lines.length === 0) return null;
  return (
    <section className="wkr" aria-label="Ta semaine">
      <h2 className="disp">Ta semaine</h2>
      <ul>
        {lines.map(([key, one, many]) => (
          <li key={key}><b>{recap[key]}</b> {recap[key] > 1 ? many : one}</li>
        ))}
      </ul>
      {recap.best ? <Link href={`/post/${recap.best.id}`}>La plus aimée : « {recap.best.text} »</Link> : null}
    </section>
  );
}
