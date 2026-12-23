"use client";

import Link from "next/link";
import { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon } from "@/components/flamme/FxIcon";
import type { Progress } from "@/lib/progress";
import type { UserLite } from "@/lib/types";

/**
 * Le panneau droit de la maquette : recherche, progression, défi du jour,
 * tendances, personnes à suivre. Chaque carte n'apparaît que si ses
 * données existent — aucune ligne inventée, aucun compteur vide.
 */
export function FlammeRail({
  tags = [],
  suggestions = [],
  me = null,
  progress = null,
  challenge = null,
}: {
  tags?: { tag: string; count: number }[];
  suggestions?: UserLite[];
  me?: string | null;
  progress?: Progress | null;
  challenge?: { label: string; hint: string; done?: boolean } | null;
}) {
  const router = useRouter();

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

      {level && (
        <div className="rcard">
          <h3 className="disp">Ta semaine</h3>
          <p style={{ fontSize: 15 }}>
            Niveau {level.level} · <b>{level.title}</b>
            {level.next ? ` — ${level.toNext.toLocaleString("fr-FR")} XP avant ${level.next.title}.` : " — palier le plus haut."}
          </p>
          <div className="xpbar" style={{ marginTop: 12 }}>
            <i style={{ width: `${pct}%` }} />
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
            <Link href="/profile" className="btn sec" style={{ height: 36 }}>
              {challenge.done ? "Voir" : "Relever"}
            </Link>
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
