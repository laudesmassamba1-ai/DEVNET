"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SpaceCard } from "@/components/flamme/SpaceCard";
import { findMore, NOTHING, type CodeHit, type Found, type FoundKind } from "@/lib/search-more";
import type { Project } from "@/lib/types";

const EMPTY: Record<FoundKind, [string, string]> = {
  projects: ["Aucun projet", "Aucun projet ne correspond à"],
  places: ["Aucun lieu", "Aucun salon ni communauté ne correspond à"],
  code: ["Aucune ligne", "Aucun projet public ne contient"],
};

/** Projets, lieux ou lignes de code, selon l'onglet. */
export function MoreResults({ kind, term }: { kind: FoundKind; term: string }) {
  const [state, setState] = useState<{ key: string; found: Found; error: string | null }>({ key: "", found: NOTHING, error: null });
  const [again, setAgain] = useState(0);
  const key = `${kind}:${term}:${again}`;

  useEffect(() => {
    if (term.length < 2) return;
    let alive = true;
    void findMore(kind, term).then((res) => {
      if (alive) setState({ key, ...res });
    });
    return () => {
      alive = false;
    };
  }, [kind, term, key]);

  if (term.length < 2) {
    return <EmptyState title={kind === "code" ? "Cherche dans le code" : "Que cherches-tu ?"} art="loupe" hint={kind === "code" ? "Tape au moins deux caractères, par exemple un nom de fonction." : "Tape au moins deux lettres du nom."} />;
  }
  if (state.key !== key) return <p role="status" className="meta" style={{ padding: "24px 16px" }}>Recherche…</p>;
  if (state.error) {
    return (
      <EmptyState title="Recherche impossible" art="coucou" hint="Vérifie ta connexion."
        action={<button type="button" className="btn soft" onClick={() => setAgain((n) => n + 1)}>Réessayer</button>} />
    );
  }
  const { projects, groups, communities, code } = state.found;
  if (projects.length + groups.length + communities.length + code.length === 0) {
    return <EmptyState title={EMPTY[kind][0]} art="loupe" hint={`${EMPTY[kind][1]} « ${term} ».`} />;
  }
  if (kind === "code") return <CodeHits hits={code} needle={term} />;
  if (kind === "projects") return <ProjectRows projects={projects} />;
  return (
    <div className="sp-grid casc">
      {groups.map((one) => <SpaceCard key={one.id} seed={one.id} icon={one.emoji} name={one.name} description={one.description} members={Math.max(1, one.member_count || 1)} label="Salon" href={`/groups/${one.id}`} />)}
      {communities.map((one) => <SpaceCard key={one.id} seed={one.slug} icon={one.icon} name={one.name} description={one.description} members={one.member_count} label="Communauté" href={`/communities/${one.slug}`} />)}
    </div>
  );
}

export function ProjectRows({ projects }: { projects: Project[] }) {
  return (
    <ul className="srp">
      {projects.map((one) => (
        <li key={one.id}>
          <Link href={`/projects/${one.id}`}>
            <FxIcon name="fork" size={20} />
            <span><b>{one.name}</b><small>{[one.language, one.description].filter(Boolean).join(", ")}</small></span>
            <FxIcon name="chev" size={18} className="srp-go" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Les lignes trouvées, rangées par fichier, le mot cherché marqué. */
export function CodeHits({ hits, needle }: { hits: CodeHit[]; needle: string }) {
  const files = new Map<string, CodeHit[]>();
  for (const hit of hits) {
    const key = `${hit.project_id}:${hit.path}`;
    files.set(key, [...(files.get(key) ?? []), hit]);
  }
  return (
    <div className="cdh">
      {[...files.entries()].map(([key, lines]) => (
        <Link key={key} href={`/ide/${lines[0].project_id}?file=${encodeURIComponent(lines[0].path)}`}>
          <span className="cdh-f"><FxIcon name="code" size={17} /><b>{lines[0].path}</b><small>{lines[0].project}</small></span>
          <pre>{lines.map((one) => <code key={one.line}><i>{one.line}</i>{marked(one.text, needle)}{"\n"}</code>)}</pre>
        </Link>
      ))}
    </div>
  );
}
function marked(text: string, needle: string) {
  const at = text.toLowerCase().indexOf(needle.toLowerCase());
  if (at < 0) return text;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + needle.length)}</mark>{text.slice(at + needle.length)}</>;
}
