"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { SlideMark } from "@/components/flamme/SlideMark";
import { useSession } from "@/hooks/useSession";
import { STREAK_BONUS_CAP, STREAK_BONUS_PER_DAY, XP } from "@/lib/gamification";
import { fetchRanking, PERIODS, type Ranking } from "@/lib/leaderboard";
import { LANGAGES } from "@/lib/types";

const RULES: [string, string][] = [
  ["Une publication avec du code", `${XP.postCode} points`],
  ["Une publication", `${XP.post} points`],
  ["Un message avec du code dans un salon", `${XP.groupMessageCode} points`],
  ["Un message dans un salon", `${XP.groupMessage} points`],
  ["Un j’aime reçu", `${XP.likeReceived} points`],
];

function RankingScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const { profile } = useSession();
  const lang = params.get("langage") ?? "";
  const city = params.get("ville") ?? "";
  const [days, setDays] = useState<number>(7);
  const [circle, setCircle] = useState(false);
  const [state, setState] = useState<{ key: string; ranking: Ranking | null } | null>(null);
  const [again, setAgain] = useState(0);
  const key = `${days}|${circle}|${lang}|${city}|${again}`;

  useEffect(() => {
    let alive = true;
    void fetchRanking({ days, circle, lang, city }).then(({ data }) => {
      if (alive) setState({ key, ranking: data });
    });
    return () => {
      alive = false;
    };
  }, [key, days, circle, lang, city]);

  const go = (next: { langage?: string; ville?: string }) => {
    const query = new URLSearchParams(Object.entries({ langage: lang, ville: city, ...next }).filter(([, value]) => value) as [string, string][]).toString();
    router.replace(`/classement${query ? `?${query}` : ""}`, { scroll: false });
  };
  const ranking = state?.key === key ? state.ranking : undefined;
  return (
    <AppShell title="Classement">
      <div className="rk-f">
        <div className="cx-seg" role="group" aria-label="Période">
          <SlideMark on={days} />
          {PERIODS.map((one) => <button key={one.days} type="button" aria-pressed={days === one.days} onClick={() => setDays(one.days)}>{one.label}</button>)}
        </div>
        <div className="cx-seg" role="group" aria-label="Avec qui">
          <SlideMark on={circle} />
          <button type="button" aria-pressed={!circle} onClick={() => setCircle(false)}>Tout DevNet</button>
          <button type="button" aria-pressed={circle} onClick={() => setCircle(true)}>Mes abonnements</button>
        </div>
        <div className="rk-s">
          <select className="cx-in" aria-label="Langage" value={lang} onChange={(e) => go({ langage: e.target.value })}>
            <option value="">Tous les langages</option>
            {[...new Set([...LANGAGES, ...(lang ? [lang] : [])])].map((one) => <option key={one}>{one}</option>)}
          </select>
          <select className="cx-in" aria-label="Ville" value={city} onChange={(e) => go({ ville: e.target.value })}>
            <option value="">Toutes les villes</option>
            {[...new Set([profile?.ville, city].filter((one): one is string => Boolean(one)))].map((one) => <option key={one}>{one}</option>)}
          </select>
        </div>
      </div>
      {ranking === undefined ? <Loading label="Calcul du classement" /> : ranking === null ? (
        <EmptyState title="Classement indisponible" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => setAgain((n) => n + 1)}>Réessayer</button>} />
      ) : ranking.rows.length === 0 ? <EmptyState title="Personne n’a encore de points ici" art="dort" hint="Élargis la période ou les filtres." /> : (
        <ol className="rk casc">
          {ranking.rows.map((row) => (
            <li key={row.user.id} data-me={row.me || undefined} data-top={row.rank <= 3 ? row.rank : undefined}>
              <Link href={`/u/${row.user.pseudo}`}>
                <b className="rk-n">{row.rank}</b>
                <Avatar name={row.user.prenom} handle={row.user.pseudo} src={row.user.avatar_url} color={row.user.avatar_color} px={row.rank <= 3 ? 52 : 42} />
                <span><b>{row.me ? "Toi" : row.user.prenom}</b><small>@{row.user.pseudo}{row.user.ville ? `, ${row.user.ville}` : ""}</small></span>
                <b className="rk-p">{row.points.toLocaleString("fr-FR")}</b>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <section className="rk-r" aria-label="Comment les points se gagnent">
        <h2 className="disp">Comment les points se gagnent</h2>
        <dl>{RULES.map(([label, points]) => <div key={label}><dt>{label}</dt><dd>{points}</dd></div>)}</dl>
        <p>Ton niveau compte en plus {XP.presence} points pour ta première action de la journée, et jusqu’à {STREAK_BONUS_CAP * STREAK_BONUS_PER_DAY} points quand tu viens plusieurs jours de suite. Ces deux-là n’entrent pas dans le classement.</p>
        <p>Un compte privé n’apparaît que pour lui-même.</p>
      </section>
    </AppShell>
  );
}

export default function RankingPage() {
  return <Suspense fallback={<div className="min-h-dvh" />}><RankingScreen /></Suspense>;
}
