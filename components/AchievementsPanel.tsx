"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { Section } from "@/components/Section";
import {
  achievementScore, achievementsFor, nextAchievement, tierLabel,
  type AchievementCounters,
} from "@/lib/achievements";

/**
 * Les succès d'un profil.
 *
 * L'écran suit une règle de lisibilité : les succès **or** d'abord — la
 * maîtrise —, puis les autres, ordonnés par avancement. Un seul « à
 * venir » est mis en avant : dix barres de progression concurrentes ne
 * motivent plus rien, un seul prochain palier si.
 *
 * Le moteur fait le calcul ; ce composant reçoit juste des compteurs
 * agrégés (commits, forks, reviews, ratings…), identiques à ceux que
 * `showOf` de l'historique produit ailleurs.
 */
export function AchievementsPanel({ counters }: { counters: AchievementCounters }) {
  const list = useMemo(() => achievementsFor(counters), [counters]);
  const score = useMemo(() => achievementScore(list), [list]);
  const gold = list.filter((a) => a.tier === "or");
  const rest = [...list.filter((a) => a.tier !== "or")].sort((a, b) => b.progress - a.progress);
  const next = nextAchievement(list);
  const earnedCount = list.filter((a) => a.tierLevel > 0).length;
  const [selectedId, setSelectedId] = useState<string | null>(gold[0]?.id ?? rest[0]?.id ?? null);
  const selected = list.find((a) => a.id === selectedId) ?? null;

  return (
    <Section icon="trophy" title="Succès" tone={2} aside={`${earnedCount} sur ${list.length} · ${score} points`} lead="Touche un succès pour voir comment on l'obtient.">
      {gold.length > 0 && (
        <ul className="mt-4 space-y-2">
          {gold.map((a) => (
            <AchievementRow key={a.id} a={a} selected={selectedId === a.id} onSelect={() => setSelectedId((prev) => prev === a.id ? null : a.id)} />
          ))}
        </ul>
      )}

      <ul className="mt-4 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {rest.map((a) => (
          <AchievementRow key={a.id} a={a} selected={selectedId === a.id} onSelect={() => setSelectedId((prev) => prev === a.id ? null : a.id)} />
        ))}
      </ul>

      {selected && (
        <div
          aria-live="polite"
          className="dsec-note"
        >
          <div className="mb-1.5 flex items-center gap-1.5">
            <Icon name={selected.icon} size={18} className="text-signal" />
            <span className="font-bold text-chalk">{selected.label}</span>
            {selected.tier && (
              <span className="label-micro ml-auto text-signal">
                {tierLabel(selected.tier)}
              </span>
            )}
          </div>

          <p>{achievementStory(selected)}</p>

          {/* La règle, écrite noir sur blanc : ce qu'il faut faire, et où
              l'on en est. C'est ce qu'on vient chercher en cliquant. */}
          <p className="mt-1.5">
            <span className="font-semibold text-chalk-3">Objectif :</span>{" "}
            {selected.hint.toLowerCase()} —{" "}
            <span className="tnum">
              {selected.tier === "or"
                ? "palier maximum atteint"
                : `prochain palier à ${selected.nextTarget}`}
            </span>
            .
          </p>

          <ul className="mt-2 flex flex-wrap gap-1.5">
            {(["bronze", "argent", "or"] as const).map((tier, i) => {
              const reached = selected.tiersEarned.includes(tier);
              return (
                <li
                  key={tier}
                  className={`rounded-[10px] px-2.5 py-1
                    text-13 font-semibold
                    ${reached
                      ? "bg-signal text-void"
                      : "bg-surface text-chalk-3"}`}
                >
                  {tierLabel(tier)} · {selected.tiers[i]}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {next && (
        <p className="mt-3 text-14 leading-snug text-chalk-2">
          <span className="font-bold text-signal">Prochain :</span>{" "}
          {next.label} — {Math.round(next.progress * 100)} % vers le palier suivant.
        </p>
      )}
    </Section>
  );
}

function achievementStory(a: ReturnType<typeof achievementsFor>[number]) {
  const base = {
    "a-artisan": "Tu l'as obtenu en envoyant des commits sur tes projets.",
    "a-efficiency": "Tu l'as obtenu en forkant des projets d'autres membres.",
    "a-heritage": "Tu l'as obtenu parce que d'autres membres ont forké tes projets.",
    "a-review": "Tu l'as obtenu en relisant le code des autres.",
    "a-jury": "Tu l'as obtenu en notant des projets d'autres membres.",
    "a-outils": "Tu l'as obtenu en publiant des extraits de code.",
    "a-construction": "Tu l'as obtenu en créant des projets.",
    "a-magnet": "Tu l'as obtenu grâce aux votes sur tes publications.",
    "a-endurance": "Tu l'as obtenu en étant actif plusieurs jours de suite.",
    "a-polyglotte": "Tu l'as obtenu en codant dans plusieurs langages.",
    "a-regulier": "Tu l'as obtenu en terminant des défis quotidiens.",
  } as const;

  const message = base[a.id as keyof typeof base] ?? `Tu peux l'obtenir en ${a.hint.toLowerCase()}.`;
  if (a.tier) return `${message}`;
  return `Tu peux le débloquer en ${a.hint.toLowerCase()} — le score augmente au fur et à mesure de ta progression.`;
}

function AchievementRow({
  a,
  selected,
  onSelect,
}: {
  a: ReturnType<typeof achievementsFor>[number];
  selected: boolean;
  onSelect: () => void;
}) {
  const tone =
    a.tier === "or" ? "text-signal" : a.tier === "argent" ? "text-chalk" : "text-chalk-2";
  const pct = Math.round(a.progress * 100);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-[18px] px-3 py-3 text-left ${selected ? "bg-surface-2" : ""}`}
    >
      <div className="flex items-center gap-3">
        <Icon
          name={a.icon}
          size={20}
          className={a.tier === "or" ? "text-signal" : "text-chalk-3"}
        />
        <span className={`text-15 font-semibold ${tone}`}>{a.label}</span>
        {a.tier && (
          <span className="text-13 font-semibold text-signal">
            {a.tier}
          </span>
        )}
        <span className="tnum ml-auto text-13 text-chalk-3">
          {pct}%
        </span>
      </div>
      {pct > 0 && pct < 100 && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-[var(--radius-pill)] bg-line">
          <div className="h-full rounded-[var(--radius-pill)] bg-signal" style={{ width: `${pct}%` }} />
        </div>
      )}
    </button>
  );
}
