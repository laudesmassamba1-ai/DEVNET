"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { ProfilePosts } from "@/components/profile/ProfilePosts";
import { ProjectRows } from "@/components/search/MoreResults";
import { useSession } from "@/hooks/useSession";
import { fetchAround, type Around } from "@/lib/search-more";
import { toneFor } from "@/lib/ui/tone";

/** Une page par langage et par ville : qui, quels projets, quelles publications. */
function AroundScreen() {
  const params = useSearchParams();
  const lang = params.get("langage")?.trim() ?? "";
  const city = params.get("ville")?.trim() ?? "";
  const { profile } = useSession();
  const [data, setData] = useState<{ key: string; around: Around } | null>(null);
  const name = lang || city;
  const key = `${lang}|${city}`;

  const load = useCallback(async () => {
    if (!name) return;
    setData({ key, around: await fetchAround(lang ? { lang } : { city }) });
  }, [name, key, lang, city]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!name) return <AppShell title="Autour"><EmptyState title="Choisis un langage ou une ville" art="loupe" action={<Link href="/decouvrir" className="btn soft">Explorer</Link>} /></AppShell>;
  const around = data?.key === key ? data.around : null;
  const tone = toneFor(name);
  return (
    <AppShell title={name}>
      <header className="aro" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
        <FxIcon name={lang ? "code" : "pin"} size={30} />
        <h1 className="disp">{name}</h1>
        <p>{lang ? "Les membres, les projets et le code en " + name : "Les développeurs qui vivent à " + name}</p>
        <Link href={`/classement?${lang ? "langage" : "ville"}=${encodeURIComponent(name)}`}>Voir le classement</Link>
      </header>
      {!around ? <Loading label="Chargement" /> : around.error ? (
        <EmptyState title="Page indisponible" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => void load()}>Réessayer</button>} />
      ) : (
        <>
          <div className="sec-t"><h2 className="disp">Membres</h2></div>
          {around.people.length === 0 ? <p className="meta" style={{ padding: "0 16px 16px" }}>{lang ? `Personne n’a encore choisi ${lang}.` : "Personne n’a encore indiqué cette ville."}</p> : (
            <ul className="aro-p" data-overflow-ok>
              {around.people.map((one) => (
                <li key={one.id}><Link href={`/u/${one.pseudo}`}><Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={64} /><b>{one.prenom}</b><small>@{one.pseudo}</small></Link></li>
              ))}
            </ul>
          )}
          {around.projects.length > 0 ? <><div className="sec-t"><h2 className="disp">Projets</h2></div><ProjectRows projects={around.projects} /></> : null}
          <div className="sec-t"><h2 className="disp">Publications</h2></div>
          <ProfilePosts me={profile?.id ?? null} mine={false} posts={around.posts} onReload={load}
            onChange={(next) => setData((prev) => (prev ? { ...prev, around: { ...prev.around, posts: (typeof next === "function" ? next(prev.around.posts) : next) ?? [] } } : prev))}
            empty={<EmptyState title="Rien de publié pour l’instant" art="cafe" />} />
        </>
      )}
    </AppShell>
  );
}

export default function AroundPage() {
  return <Suspense fallback={<div className="min-h-dvh" />}><AroundScreen /></Suspense>;
}
