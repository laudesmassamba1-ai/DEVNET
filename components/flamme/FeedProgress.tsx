"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { useChallengeAction } from "@/components/flamme/challenge-action";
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
  onAct,
}: {
  profile: User | null;
  progress: Progress | null;
  challenges: Challenge[];
  /** Appelé quand on part relever un défi (ferme la feuille). */
  onAct?: () => void;
}) {
  const act = useChallengeAction(onAct);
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
  const week = weekOf(progress.stats.activeDays);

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

      <ol className="dn-week" aria-label="Ta semaine">
        {week.map((d) => (
          <li
            key={d.key}
            className={`${d.active ? "on" : ""}${d.today ? " today" : ""}`}
            aria-label={`${d.full}${d.active ? ", actif" : d.today ? ", rien encore aujourd’hui" : ""}`}
          >
            <small>{d.short}</small>
            <b>{d.num}</b>
            <i aria-hidden="true">{d.active ? <Icon name="flame" size={14} /> : null}</i>
          </li>
        ))}
      </ol>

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
              <li key={c.id}>
                <button
                  type="button"
                  className={`fl-q${c.done ? " fl-q--done" : ""}`}
                  disabled={c.done}
                  onClick={() => act(c.kind)}
                >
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
                </button>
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

/** Les sept derniers jours, d'après les jours d'activité réels. */
function weekOf(activeDays: string[]) {
  const active = new Set(activeDays);
  const now = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6 + i));
    const key = date.toISOString().slice(0, 10);
    const label = (options: Intl.DateTimeFormatOptions) =>
      date.toLocaleDateString("fr-FR", { ...options, timeZone: "UTC" });
    return {
      key,
      num: date.getUTCDate(),
      short: label({ weekday: "short" }).replace(".", ""),
      full: label({ weekday: "long", day: "numeric", month: "long" }),
      active: active.has(key),
      today: i === 6,
    };
  });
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
