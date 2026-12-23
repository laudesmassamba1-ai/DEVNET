"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { challengeDeadline, type Challenge } from "@/lib/challenges";
import { formatRemaining, peerRank } from "@/lib/gamification-nudges";
import { loadLeaderboard, type LeaderEntry } from "@/lib/progress";
import type { Progress } from "@/lib/progress";
import type { User } from "@/lib/types";

/**
 * La carte de progression du fil — thème « flamme ».
 *
 * Reprend le bloc validé sur le prototype : l'anneau de niveau, la série,
 * la barre d'XP, les trois défis du jour et le repère de la semaine.
 * Tout vient des calculs existants (`lib/gamification`, `lib/challenges`,
 * `lib/gamification-nudges`) : rien n'est inventé ici.
 *
 * Règles tenues (`REFUSED` dans `lib/gamification-nudges.ts`) :
 * - le compte à rebours est l'heure réelle de fin des défis (minuit) ;
 * - le repère de la semaine compare à un groupe (≥ 5 personnes), jamais
 *   à une personne nommée, sur une fenêtre glissante de 7 jours.
 */
export function FeedProgress({
  profile,
  progress,
  challenges,
}: {
  profile: User | null;
  progress: Progress | null;
  challenges: Challenge[];
}) {
  const remaining = useRemainingToMidnight();
  const board = useWeeklyBoard(profile);

  const peer = useMemo(() => {
    if (!board) return null;
    const mine = board.find((row) => row.me);
    if (!mine) return null;
    const others = board.filter((row) => !row.me).map((row) => row.xp);
    const rank = peerRank(mine.xp, others);
    if (!rank || mine.xp <= 0) return null;
    const top = Math.max(1, Math.round((rank.rank / rank.total) * 100));
    return { top, total: rank.total };
  }, [board]);

  if (!profile || !progress) {
    return <div className="fl-prog fl-prog--wait" aria-hidden="true" />;
  }

  const { level, streak, xp } = progress.stats;
  const pct = Math.round(level.progress * 100);
  const days = streak.current;

  return (
    <section className="fl-prog" aria-label="Ta progression">
      <div className="fl-prog__top">
        <span
          className="fl-prog__ring"
          style={{ "--pc": pct } as React.CSSProperties}
          role="img"
          aria-label={`Niveau ${level.level}, ${pct} % du palier`}
        >
          <b>{level.level}</b>
        </span>
        <div className="fl-prog__lv">
          <b>
            Niveau {level.level} · {level.title}
          </b>
          <span>
            {level.next
              ? `${level.toNext.toLocaleString("fr-FR")} XP avant ${level.next.title}`
              : `${xp.toLocaleString("fr-FR")} XP · palier le plus haut`}
          </span>
        </div>
        <span
          className={`fl-prog__streak${days > 0 ? "" : " fl-prog__streak--off"}`}
          title="Jours d'activité d'affilée"
        >
          <Icon name="flame" size={22} />
          <b>{days}</b>
          <small>{days > 1 ? "jours" : "jour"}</small>
        </span>
      </div>

      <div
        className="fl-prog__bar"
        role="progressbar"
        aria-label="XP dans le palier"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <i style={{ "--w": level.progress } as React.CSSProperties} />
      </div>

      {challenges.length > 0 && (
        <>
          <div className="fl-prog__qhead">
            <span>Défis du jour</span>
            <span className="fl-prog__left">
              <Icon name="activity" size={14} />
              encore {remaining}
            </span>
          </div>
          <ul className="fl-prog__quests">
            {challenges.map((c) => (
              <li key={c.id} className={`fl-q${c.done ? " fl-q--done" : ""}`}>
                <span className="fl-q__ic" aria-hidden="true">
                  <Icon name={c.done ? "check" : (c.icon as IconName)} size={18} />
                </span>
                <span className="fl-q__mid">
                  <b>{c.label}</b>
                  <span>
                    {c.target > 1 ? `${c.progress}/${c.target} · ` : ""}
                    {c.hint}
                  </span>
                </span>
                <span className="fl-q__xp">
                  {c.done ? "Gagné" : `+${Math.round(c.xp * c.difficulty)} XP`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {peer && (
        <p className="fl-prog__peer">
          <Icon name="chart" size={16} />
          <span>
            Cette semaine, tu fais partie des <b>{peer.top} %</b> les plus actifs
            du réseau.
          </span>
        </p>
      )}
    </section>
  );
}

/** Le temps réel qui reste avant minuit, relu chaque minute. */
function useRemainingToMidnight(): string {
  const [label, setLabel] = useState(() => formatRemaining(challengeDeadline().remainingMs));
  useEffect(() => {
    const id = window.setInterval(
      () => setLabel(formatRemaining(challengeDeadline().remainingMs)),
      60_000,
    );
    return () => window.clearInterval(id);
  }, []);
  return label;
}

/** Le classement de la semaine (fenêtre glissante de 7 jours). */
function useWeeklyBoard(profile: User | null): LeaderEntry[] | null {
  const [state, setState] = useState<{ id: string; rows: LeaderEntry[] } | null>(null);
  useEffect(() => {
    if (!profile) return;
    let alive = true;
    loadLeaderboard(profile)
      .then((rows) => {
        if (alive) setState({ id: profile.id, rows });
      })
      .catch(() => {
        // Pas de classement : la ligne ne s'affiche pas, rien de plus.
      });
    return () => {
      alive = false;
    };
  }, [profile]);
  return state && state.id === profile?.id ? state.rows : null;
}
