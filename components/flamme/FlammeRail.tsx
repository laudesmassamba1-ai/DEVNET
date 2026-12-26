"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon } from "@/components/flamme/FxIcon";
import { fetchLives } from "@/lib/lives";
import { fetchFollowSuggestions } from "@/lib/social";
import { cachedQuery } from "@/lib/queryCache";
import { searchTags } from "@/lib/search";
import { useChallengeAction } from "@/components/flamme/challenge-action";
import type { Challenge } from "@/lib/challenges";
import type { Progress } from "@/lib/progress";
import type { LiveWithHost, UserLite } from "@/lib/types";

/**
 * Le panneau droit de la maquette : recherche, salon en direct,
 * progression, défi du jour, tendances, personnes à suivre. Chaque carte
 * n'apparaît que si ses données existent — aucune ligne inventée, aucun
 * compteur vide.
 *
 * Un prop non fourni est un prop que le panneau va chercher lui-même :
 * le rail doit être le même d'un écran à l'autre, comme dans la
 * maquette, sans que chaque page refasse les mêmes requêtes. Une page
 * qui possède déjà ses données (le fil, Explorer) les passe et n'a
 * aucun aller-retour de plus.
 */
export function FlammeRail({
  tags: tagsProp,
  suggestions: suggestionsProp,
  me = null,
  progress = null,
  challenge = null,
  lives: livesProp,
}: {
  tags?: { tag: string; count: number }[];
  suggestions?: UserLite[];
  me?: string | null;
  progress?: Progress | null;
  challenge?: Pick<Challenge, "kind" | "label" | "hint" | "done"> | null;
  lives?: LiveWithHost[];
}) {
  const router = useRouter();
  const act = useChallengeAction();
  const [ownLives, setOwnLives] = useState<LiveWithHost[] | null>(null);
  const [ownTags, setOwnTags] = useState<{ tag: string; count: number }[] | null>(null);
  const [ownSuggestions, setOwnSuggestions] = useState<UserLite[] | null>(null);

  useEffect(() => {
    if (livesProp !== undefined) return;
    let alive = true;
    fetchLives().then((rows) => {
      if (alive && rows) setOwnLives(rows);
    });
    return () => {
      alive = false;
    };
  }, [livesProp]);

  useEffect(() => {
    if (tagsProp !== undefined) return;
    let alive = true;
    cachedQuery("searchTags", [], () => searchTags(6), 60_000).then((result) => {
      if (alive) setOwnTags(result.data ?? []);
    });
    return () => {
      alive = false;
    };
  }, [tagsProp]);

  useEffect(() => {
    if (suggestionsProp !== undefined || !me) return;
    let alive = true;
    fetchFollowSuggestions(me, 4).then((rows) => {
      if (alive) setOwnSuggestions(rows);
    });
    return () => {
      alive = false;
    };
  }, [suggestionsProp, me]);

  const lives = livesProp ?? ownLives ?? [];
  const tags = tagsProp ?? ownTags ?? [];
  const suggestions = suggestionsProp ?? ownSuggestions ?? [];

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const q = String(data.get("q") ?? "").trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  const level = progress?.stats.level;
  const pct = level ? Math.round(level.progress * 100) : 0;

  return (
    <>
      <form className="search" role="search" style={{ margin: 0 }} onSubmit={onSearch}>
        <FxIcon name="search" size={20} />
        <input name="q" type="search" placeholder="Rechercher sur DevNet" aria-label="Rechercher sur DevNet" />
      </form>

      {lives.length > 0 ? (
        <div className="live" style={{ width: "auto" }}>
          <span className="lt">
            <i aria-hidden="true" />
            En direct
          </span>
          <h4>{lives[0].title}</h4>
          {lives[0].community?.name ? (
            <span className="where">
              <i aria-hidden="true" style={{ "--bgc": "var(--p)" } as React.CSSProperties} />
              {lives[0].community.name}
            </span>
          ) : null}
          <div className="lf">
            <span className="stack">
              {lives[0].host ? (
                <Avatar
                  handle={lives[0].host.pseudo}
                  name={lives[0].host.prenom}
                  src={lives[0].host.avatar_url}
                  color={lives[0].host.avatar_color}
                  px={28}
                />
              ) : null}
            </span>
            <button type="button" className="btn pri" onClick={() => router.push(`/live/${lives[0].id}`)}>
              <FxIcon name="head" size={16} />
              Rejoindre
            </button>
          </div>
        </div>
      ) : null}

      {level && (
        <div className="rcard">
          <h3 className="disp">Ta semaine</h3>
          <p style={{ fontSize: 15 }}>
            Niveau {level.level} · <b>{level.title}</b>
            {level.next ? ` — ${level.toNext.toLocaleString("fr-FR")} XP avant ${level.next.title}.` : " — palier le plus haut."}
          </p>
          <div className="xpbar" style={{ marginTop: 12 }}>
            <i style={{ "--w": pct / 100 } as React.CSSProperties} />
          </div>
          <span className="meta">
            {pct} % du palier · série de {progress?.stats.streak.current ?? 0} jour
            {(progress?.stats.streak.current ?? 0) > 1 ? "s" : ""}.
          </span>
        </div>
      )}

      {challenge && (
        <div className="rcard">
          <h3 className="disp">Défi du jour</h3>
          <p style={{ fontSize: 15 }}>{challenge.label}</p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10, gap: 10 }}>
            <span className="meta">{challenge.done ? "Gagné aujourd’hui" : challenge.hint}</span>
            {challenge.done ? null : (
              <button type="button" className="btn sec" style={{ height: 36 }} onClick={() => act(challenge.kind)}>
                Relever
              </button>
            )}
          </div>
        </div>
      )}

      {tags.length > 0 && (
        <div className="rcard">
          <h3 className="disp">Tendances</h3>
          {tags.map((item) => (
            <Link
              key={item.tag}
              href={`/search?tag=${encodeURIComponent(item.tag)}`}
              className="trend"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <span className="meta">#{item.tag}</span>
              <b>{item.count} publication{item.count > 1 ? "s" : ""}</b>
            </Link>
          ))}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="rcard">
          <h3 className="disp">À suivre</h3>
          {suggestions.slice(0, 4).map((p) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }}>
              <Link href={`/u/${p.pseudo}`} style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                <Avatar handle={p.pseudo} name={p.prenom} src={p.avatar_url} color={p.avatar_color} px={40} />
                <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                  <b style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.prenom}
                  </b>
                  <div className="meta">@{p.pseudo}</div>
                </div>
              </Link>
              <FxFollow me={me} targetId={p.id} pseudo={p.pseudo} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
