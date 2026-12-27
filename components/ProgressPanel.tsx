"use client";

import { useMemo, useState } from "react";
import { Icon, asIconName } from "./Icon";
import { Section } from "./Section";
import { Avatar, Loading } from "./Avatar";
import { LEVELS, type ProgressStats } from "@/lib/gamification";
import { REFUSED } from "@/lib/gamification-nudges";
import type { LeaderEntry } from "@/lib/progress";
import { perksForXp } from "@/lib/perks";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { badgeFor } from "@/lib/verification";
import { timeAgo } from "@/lib/utils";

/**
 * Panneau de progression — score, palier, série, quêtes, badges.
 *
 * Ordre de lecture choisi : ce qui est *acquis* d'abord (palier, score,
 * série), ce qui est *à faire* ensuite (quêtes), ce qui est *mémoire*
 * ensuite (carte d'activité, badges, journal). L'utilisateur descend la
 * page dans l'ordre où il se pose les questions.
 */

export function ProgressPanel({
  stats,
  loading,
  leaderboard,
}: {
  stats: ProgressStats | null;
  loading: boolean;
  leaderboard: LeaderEntry[];
}) {
  if (loading || !stats) return <Loading label="Calcul de la progression" />;

  return (
    <div className="grid gap-3">
      <LevelCard stats={stats} />
      <PerksCard stats={stats} />
      <StreakCard stats={stats} />
      <Levers />
      <BadgeCard stats={stats} />
      <LeaderboardCard rows={leaderboard} />
      <JournalCard stats={stats} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Les leviers — et ce qu'on refuse de tirer                           */
/* ------------------------------------------------------------------ */

/**
 * Ce qu'une app de progression peut dire, et ce qu'elle ne dira pas.
 *
 * La série et les défis sont déjà à l'écran ; cette carte n'en rajoute pas,
 * elle **répond à la question qui vient juste après** : « pourquoi ça
 * m'incite comme ça ? ». Le registre est public (`REFUSED`), il évolue avec
 * le code, et il donne le droit de nous prendre en défaut.
 *
 * Un produit qui cache ses propres règles attend qu'on ne les lise pas.
 */
function Levers() {
  const [open, setOpen] = useState(false);

  return (
    <Section
      icon="info"
      title="D'où viennent ces chiffres"
      tone={2}
      lead="Ils sont calculés à partir de ce que tu publies réellement. Aucun score stocké, aucune progression inventée."
    >
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn soft dsec-wide">
        {open ? "Masquer nos refus" : "Voir ce que nous refusons de faire"}
      </button>

      {open && (
        <ul className="mt-3 space-y-2 border-t border-line-2 pt-3">
          {Object.entries(REFUSED).map(([key, why]) => (
            <li key={key} className="text-14 leading-[1.5] text-chalk-2">
              {why.split(".")[0]}.
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Palier                                                              */
/* ------------------------------------------------------------------ */

function LevelCard({ stats }: { stats: ProgressStats }) {
  const { level } = stats;
  const pct = Math.round(level.progress * 100);

  return (
    <section className="dsec" aria-label="Palier">
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1.5 text-14 font-semibold text-chalk-3">
            Palier {level.level} sur {LEVELS.length}
          </div>
          <h2 className="font-display text-26 font-bold leading-none
            tracking-[-0.02em]">
            {level.title}
          </h2>
        </div>

        <div className="shrink-0 text-right">
          <div className="tnum font-display text-34 font-bold leading-none text-chalk"
          >
            {stats.xp}
          </div>
          <div className="mt-1 text-13 text-chalk-3">points</div>
        </div>
      </div>

      {/* Barre de progression vers le palier suivant.
          La clay est filled, le reste est une trame — l'inverse d'un
          badge, où c'est le fond qui porte la couleur. */}
      <div className="relative mt-4">
        <div className="mb-1.5 flex items-baseline justify-between">
          <span className="text-13 text-chalk-3">
            {level.next ? `Vers ${level.next.title}` : "Palier maximum"}
          </span>
          <span className="tnum text-13 text-chalk-3">
            {level.next ? `${level.toNext} points restants` : `${pct}%`}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-[var(--radius-pill)] bg-surface-2">
          <div
            className="h-full rounded-[var(--radius-pill)] bg-signal"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <dl className="relative mt-4 grid grid-cols-4 gap-2 border-t border-line-2 pt-4">
        {[
          ["Posts", stats.posts],
          ["Code", stats.codePosts],
          ["Groupes", stats.groupMessages],
          ["Votes", stats.likes],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dd className="tnum font-display text-17 font-bold leading-none">
              {value as number}
            </dd>
            <dt className="mt-1 truncate text-13 text-chalk-3">{label as string}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Série                                                               */
/* ------------------------------------------------------------------ */

function StreakCard({ stats }: { stats: ProgressStats }) {
  const { streak } = stats;
  const freezesLeft = streak.freezes - streak.freezesUsed;

  return (
    <Section
      icon="flame"
      title={streak.current > 0 ? `${streak.current} jour${streak.current > 1 ? "s" : ""} de suite` : "Ta série"}
      tone={6}
    >
      <p className="dsec-l">
        {streak.activeToday ? (
          <><strong className="text-chalk">Série sécurisée.</strong> Reviens demain
            pour la prolonger.</>
        ) : streak.atRisk ? (
          <><strong className="text-danger">Série en sursis.</strong> Une seule
            action aujourd&apos;hui la relance.</>
        ) : streak.freezes > 0 ? (
          <>Série rompue. {streak.freezes} gel{streak.freezes > 1 ? "s" : ""}
            en réserve.</>
        ) : (
          <>Série rompue.</>
        )}
      </p>

      <div className="mt-4 flex gap-1.5">
        {lastDays(stats.activeDays).map((d) => (
          <span
            key={d.day}
            title={d.label}
            className={`h-7 flex-1 rounded-[9px] ${
              d.active
                ? "bg-signal"
                : d.frozen
                  ? "bg-signal/25"
                  : "bg-surface-2"
            }`}
          />
        ))}
      </div>
      <dl className="dsec-kv">
        <div><dt>Ta plus longue série</dt><dd>{streak.best} jour{streak.best > 1 ? "s" : ""}</dd></div>
        <div><dt>Gels en réserve</dt><dd>{freezesLeft}</dd></div>
      </dl>
    </Section>
  );
}

/** Les sept derniers jours, du plus ancien au plus récent. */
function lastDays(activeDays: string[]): { day: string; active: boolean; frozen: boolean; label: string }[] {
  const set = new Set(activeDays);
  const today = new Date();
  const out: { day: string; active: boolean; frozen: boolean; label: string }[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
    const active = set.has(key);
    out.push({
      day: key,
      active,
      frozen: !active && i < 6 && set.has(keyOfOffset(d, -1)),
      label: d.toLocaleDateString("fr", { weekday: "short", day: "numeric" }),
    });
  }
  return out;
}

function keyOfOffset(d: Date, n: number): string {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return `${c.getFullYear()}-${`${c.getMonth() + 1}`.padStart(2, "0")}-${`${c.getDate()}`.padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */

function BadgeCard({ stats }: { stats: ProgressStats }) {
  const { badges } = stats;
  const earned = badges.filter((b) => b.earned);
  const [selectedId, setSelectedId] = useState<string | null>(badges[0]?.id ?? null);
  const selected = badges.find((b) => b.id === selectedId) ?? null;

  return (
    <Section icon="award" title="Collection" tone={4} aside={`${earned.length} sur ${badges.length}`} lead="Touche une pièce pour voir comment on l'obtient.">
      <div className="mt-4 grid grid-cols-3 gap-2">
        {badges.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={selectedId === b.id}
            onClick={() => setSelectedId((prev) => (prev === b.id ? null : b.id))}
            title={b.earned ? `${b.label} — ${b.hint}` : `${b.hint} (${b.progress}/${b.target})`}
            className={`flex flex-col items-center gap-2 rounded-[18px] px-1.5 py-3 text-center
              ${selectedId === b.id ? "bg-surface-2" : ""}`}
          >
            <span className={`grid size-12 place-items-center rounded-[16px]
              ${b.earned ? "bg-signal text-void" : "bg-surface-2 text-chalk-3"}`}>
              <Icon name={b.icon} size={22} />
            </span>
            <span className={`text-13 font-semibold leading-[1.25] ${b.earned ? "text-chalk" : "text-chalk-3"}`}>
              {b.label}
            </span>
            {!b.earned && b.progress > 0 && (
              <span className="h-[3px] w-full overflow-hidden rounded-[var(--radius-pill)] bg-line">
                <span
                  className="block h-full rounded-[var(--radius-pill)] bg-signal"
                  style={{ width: `${Math.round((b.progress / b.target) * 100)}%` }}
                />
              </span>
            )}
          </button>
        ))}
      </div>

      {selected && (
        <div
          aria-live="polite"
          className="dsec-note"
        >
          <div className="mb-1.5 flex items-center gap-1.5">
            <Icon name={selected.icon} size={18}
              className={selected.earned ? "text-signal" : "text-chalk-4"} />
            <span className="font-bold text-chalk">{selected.label}</span>
            <span className={`ml-auto text-13 font-semibold ${selected.earned ? "text-ok" : "text-chalk-4"}`}>
              {selected.earned ? "obtenu" : `${selected.progress}/${selected.target}`}
            </span>
          </div>

          <p>{badgeStory(selected)}</p>

          {/* La règle d'obtention, en clair : c'est la question qu'on se
              pose devant une pièce qu'on n'a pas encore. */}
          <p className="mt-1.5">
            <span className="font-semibold text-chalk-3">Objectif :</span>{" "}
            {selected.hint.toLowerCase()}.
          </p>
        </div>
      )}
    </Section>
  );
}

function badgeStory(b: { id: string; earned: boolean; hint: string; progress: number; target: number; label: string }) {
  const base = {
    "first-post": "Tu l'as obtenu en publiant ton premier post, ce qui marque le début de ton activité visible dans le fil.",
    "code-singer": "Tu l'as obtenu en publiant plusieurs posts avec du code, ce qui démontre que tu partages aussi ta pratique.",
    "streak-3": "Tu l'as obtenu en restant actif pendant trois jours d'affilée, sans perdre le rythme.",
    "streak-7": "Tu l'as obtenu en faisant preuve de régularité sur une semaine complète d'activité.",
    "streak-30": "Tu l'as obtenu avec une série longue, ce qui montre une présence soutenue dans la communauté.",
    "helper": "Tu l'as obtenu en répondant à des personnes dans les groupes et en aidant la discussion avancer.",
    "magnetic": "Tu l'as obtenu en recevant beaucoup de votes, c'est-à-dire en créant des contributions qui intéressent les autres.",
    "nocturnal": "Tu l'as obtenu en contribuant de nuit, quand la plupart des gens sont à l'arrêt.",
    "polyglot": "Tu l'as obtenu en déclarant plusieurs langages, ce qui montre une base technique plus large.",
    "identity": "Tu l'as obtenu en remplissant ta bio, ce qui rend ton profil plus lisible et plus crédible.",
    "architect": "Tu l'as obtenu en atteignant un palier élevé de progression, signe que ton niveau de contribution est solide.",
  } as const;

  const message = base[b.id as keyof typeof base] ?? `Tu peux l'obtenir en ${b.hint.toLowerCase()}.`;
  if (b.earned) return `${message} C'est la preuve que tu as bien franchi le seuil.`;
  return `${message} Tu en es à ${b.progress}/${b.target}, et le badge se débloque dès que tu franchis la cible.`;
}

/* ------------------------------------------------------------------ */
/* Classement                                                          */
/* ------------------------------------------------------------------ */

function LeaderboardCard({ rows }: { rows: LeaderEntry[] }) {
  return (
    <Section icon="trophy" title="Top de la semaine" tone={5} aside="7 jours">
      {rows.length === 0 ? (
        <p className="dsec-l">
          Personne n&apos;a publié cette semaine.
        </p>
      ) : (
        <ul className="mt-2">
          {rows.map((r) => (
            <li key={r.id}
              className={`flex items-center gap-3 border-b border-line py-2 last:border-0
                ${r.me ? "-mx-2 bg-signal/8 px-2" : ""}`}>
              <span className={`label-micro w-4 ${r.rank <= 3 ? "text-signal" : "text-chalk-4"}`}>
                {r.rank}
              </span>

              <Avatar
                name={r.prenom}
                color={r.avatarColor}
                className="size-6.5 border-(--bw-thin) text-12"
              />

              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate text-13 font-bold">
                  {r.me ? "Toi" : r.prenom}
                  {r.verified && (
                    <VerifiedBadge
                      tier={badgeFor({ verified: r.verified, is_admin: r.isAdmin }, r.totalXp)}
                      size="sm"
                    />
                  )}
                </span>
                <span className="block truncate text-13 text-chalk-3">@{r.pseudo}</span>
              </span>

              {r.rank === 1 && (
                <Icon name="trophy" size={12} strokeWidth={2} className="text-signal" />
              )}

              <span className="tnum shrink-0 text-14 text-chalk-3">{r.xp} pts</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Journal                                                             */
/* ------------------------------------------------------------------ */

function JournalCard({ stats }: { stats: ProgressStats }) {
  const recent = useMemo(() => [...stats.events].reverse().slice(0, 12), [stats.events]);

  if (recent.length === 0) {
    return (
      <Section icon="timer" title="Journal" tone={1} lead="Ton journal est vide." />
    );
  }

  return (
    <Section icon="timer" title="Journal" tone={1} aside={`${stats.events.length} action${stats.events.length > 1 ? "s" : ""}`}>
      <ul className="mt-2">
        {recent.map((e, i) => (
          <li key={`${e.at}-${i}`}
            className="flex items-center gap-2.5 border-b border-line py-2.5 last:border-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-15 font-semibold">{e.label}</span>
              <span className="text-13 text-chalk-3">{e.kind === "like" ? "Sur une publication, au total" : timeAgo(e.at)}</span>
            </span>
            <span className="tnum shrink-0 text-14 font-bold text-signal">+{e.points}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Privilèges                                                        */
/* ------------------------------------------------------------------ */

function PerksCard({ stats }: { stats: ProgressStats }) {
  const { level, unlocked, next } = perksForXp(stats.xp);
  return (
    <Section icon="star" title="Privilèges" tone={3} aside={`palier ${level}`}>
      <div className="mt-1">
        {unlocked.map((p) => (
          <div key={p.id} className="dsec-row">
            <Icon name={asIconName(p.icon, "package")} size={20} />
            <span><b>{p.title}</b><small>{p.description}</small></span>
            <Icon name="check" size={18} className="text-ok" />
          </div>
        ))}
        {next && (
          <div className="dsec-row" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <Icon name="lock" size={20} />
            <span><b>{next.title}</b><small>Au palier {next.level}. {next.description}</small></span>
          </div>
        )}
      </div>
    </Section>
  );
}
