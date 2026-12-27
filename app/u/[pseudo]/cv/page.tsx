"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { QrCode } from "@/components/QrCode";
import { api } from "@/lib/api/client";
import { fetchConnection } from "@/lib/github/connect";
import { openToPhrase } from "@/lib/profile-extras";
import { fetchProjectsByUser, type ProjectCard } from "@/lib/repo";
import { fetchProfileByPseudo } from "@/lib/social";
import type { PublicProfile } from "@/lib/types";

type Certificate = { code: string; name: string; score: number; issued_at: string };
type Sheet = { person: PublicProfile; projects: ProjectCard[]; certificates: Certificate[]; github: string | null };

/** Le profil en une page A4 : ce que DevNet sait vraiment, rien d'inventé. */
export default function CvPage({ params }: { params: Promise<{ pseudo: string }> }) {
  const { pseudo } = use(params);
  const [sheet, setSheet] = useState<Sheet | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { user } = await fetchProfileByPseudo(decodeURIComponent(pseudo));
      if (!user) return alive && setSheet(null);
      const [projects, certificates, github] = await Promise.all([
        fetchProjectsByUser(user.id).catch(() => []),
        api.from("shift180_certificates").select("code, name, score, issued_at").eq("user_id", user.id).order("exam", { ascending: true }),
        fetchConnection(user.id).catch(() => null),
      ]);
      if (!alive) return;
      document.title = `CV de ${user.prenom}`;
      setSheet({
        person: user,
        projects: projects.filter((one) => one.visibility === "public").sort((a, b) => b.commitCount - a.commitCount).slice(0, 6),
        certificates: (certificates.data as Certificate[] | null) ?? [],
        github: github?.login ?? null,
      });
    })();
    return () => {
      alive = false;
    };
  }, [pseudo]);

  if (sheet === undefined) return <Loading label="Préparation du CV" />;
  if (sheet === null) return <EmptyState title="Profil introuvable" art="loupe" surface="profil" action={<Link href="/feed" className="ev-b">Revenir au fil</Link>} />;
  const { person, projects, certificates, github } = sheet;
  const url = `${window.location.origin}/u/${person.pseudo}`;
  const looking = openToPhrase(person.open_to);
  const place = [person.ville, person.pays].filter(Boolean).join(", ");
  const study = [person.filiere, person.niveau].filter(Boolean).join(", ");

  return (
    <main className="cv">
      <div className="cv-bar">
        <Link href={`/u/${person.pseudo}`} className="ev-b"><FxIcon name="back" size={18} /> Profil</Link>
        <button type="button" className="ev-b" data-kind="or" onClick={() => window.print()}><FxIcon name="download" size={18} /> Enregistrer en PDF</button>
      </div>
      <article className="cv-page">
        <header>
          <div>
            <h1>{person.prenom}</h1>
            {study ? <p>{study}</p> : null}
            <ul>
              {place ? <li>{place}</li> : null}
              {github ? <li>github.com/{github}</li> : null}
              {(person.links ?? []).map((one) => <li key={one.url}>{one.url.replace(/^https?:\/\//, "")}</li>)}
            </ul>
          </div>
          <QrCode text={url} label={`Profil DevNet de ${person.prenom}`} />
        </header>
        {person.bio ? <p className="cv-bio">{person.bio}</p> : null}
        {looking ? <p className="cv-open">{looking}.</p> : null}
        {(person.langages ?? []).length > 0 ? <section><h2>Langages</h2><p>{person.langages.join(", ")}</p></section> : null}
        {projects.length > 0 ? (
          <section>
            <h2>Projets</h2>
            <ul className="cv-list">
              {projects.map((one) => (
                <li key={one.id}>
                  <b>{one.name}</b><span>{one.language}{one.commitCount ? `, ${one.commitCount} commit${one.commitCount > 1 ? "s" : ""}` : ""}</span>
                  {one.description ? <p>{one.description}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {certificates.length > 0 ? (
          <section>
            <h2>Certificats Shift180</h2>
            <ul className="cv-list">
              {certificates.map((one) => (
                <li key={one.code}><b>{one.name}</b><span>{one.score} %, {new Date(one.issued_at).toLocaleDateString("fr", { month: "long", year: "numeric" })}, code {one.code}</span></li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>
      <p className="cv-note">Il manque quelque chose ? <Link href="/profile?modifier">Complète ton profil</Link>, le CV suit. Dans la fenêtre d’impression, choisis « Enregistrer au format PDF ».</p>
    </main>
  );
}
