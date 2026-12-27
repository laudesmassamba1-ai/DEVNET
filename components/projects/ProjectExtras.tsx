"use client";

import { useEffect, useState } from "react";
import { focusIn } from "@/lib/ui/focus";
import { FxIcon } from "@/components/flamme/FxIcon";
import { CodeHits } from "@/components/search/MoreResults";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { call } from "@/lib/api/call";
import { updateProject } from "@/lib/repo";
import type { CodeHit } from "@/lib/search-more";
import type { Project } from "@/lib/types";

const LICENSES: { id: string; label: string; hint: string }[] = [
  { id: "", label: "Aucune licence", hint: "Sans licence, personne n’a le droit de réutiliser ton code." },
  { id: "MIT", label: "MIT", hint: "Tout le monde peut réutiliser le code, en gardant ton nom." },
  { id: "Apache-2.0", label: "Apache 2.0", hint: "Comme MIT, avec une protection sur les brevets." },
  { id: "BSD-3-Clause", label: "BSD 3 clauses", hint: "Réutilisation libre, sans utiliser ton nom pour la promotion." },
  { id: "GPL-3.0", label: "GPL 3.0", hint: "Un programme qui reprend ton code doit rester ouvert." },
  { id: "AGPL-3.0", label: "AGPL 3.0", hint: "Comme GPL, y compris pour un service en ligne." },
  { id: "LGPL-3.0", label: "LGPL 3.0", hint: "Ton code reste ouvert, le programme qui l’utilise peut ne pas l’être." },
  { id: "MPL-2.0", label: "MPL 2.0", hint: "Seuls les fichiers modifiés doivent rester ouverts." },
  { id: "Unlicense", label: "Domaine public", hint: "Tu renonces à tes droits, chacun fait ce qu’il veut." },
  { id: "CC-BY-4.0", label: "CC BY 4.0", hint: "Pour des textes et des images : réutilisation libre en te citant." },
  { id: "proprietaire", label: "Tous droits réservés", hint: "On peut lire le code, pas le réutiliser." },
];
export const licenseLabel = (id: string | undefined) => (id ? LICENSES.find((one) => one.id === id)?.label ?? id : "");

/** Licence et archivage, dans les réglages du projet. */
export function ProjectRights({ project, creator, onChanged }: { project: Project; creator: boolean; onChanged: (next: Project) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const archived = Boolean(project.archived_at);
  async function save(patch: Parameters<typeof updateProject>[1], said: string) {
    setBusy(true);
    const { project: next, error } = await updateProject(project.id, patch);
    setBusy(false);
    if (error || !next) return toast("Ça n'a pas été gardé, réessaie", "err");
    toast(said);
    onChanged(next);
  }
  return (
    <section className="card-flat mb-5 p-3">
      <div className="fm">
        <label>Licence
          <select className="cx-in" value={project.license ?? ""} disabled={busy || archived} onChange={(e) => void save({ license: e.target.value }, "Licence gardée")}>
            {LICENSES.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
          </select>
        </label>
        <p className="lvs-note">{LICENSES.find((one) => one.id === (project.license ?? ""))?.hint}</p>
        {creator ? (
          <>
            <button type="button" className="ev-b" disabled={busy} onClick={() => void save({ archived_at: archived ? null : new Date().toISOString() }, archived ? "Projet rouvert" : "Projet archivé")}>
              <FxIcon name="inbox" size={18} /> {archived ? "Rouvrir le projet" : "Archiver le projet"}
            </button>
            <p className="lvs-note">{archived ? "Le code se lit, personne ne peut le modifier." : "Un projet archivé reste lisible, mais plus personne ne peut le modifier. Tu peux le rouvrir."}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}

/** En tête du projet : archivé, sa licence, et chercher dans son code. */
export function ProjectFacts({ project }: { project: Project }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; hits: CodeHit[]; error: string | null }>({ query: "", hits: [], error: null });
  const wanted = query.trim();
  useEffect(() => {
    if (wanted.length < 2) return;
    let alive = true;
    const timer = window.setTimeout(() => void call<CodeHit[]>("search_code", { p_query: wanted, p_project: project.id, p_limit: 80 }).then(({ data, error }) => {
      if (alive) setFound({ query: wanted, hits: data ?? [], error });
    }), 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [wanted, project.id]);
  return (
    <div className="pxf">
      {project.archived_at ? <span data-tone="4"><FxIcon name="inbox" size={16} /> Archivé, lecture seule</span> : null}
      {project.license ? <span><FxIcon name="book" size={16} /> {licenseLabel(project.license)}</span> : null}
      <button type="button" onClick={() => setOpen(true)}><FxIcon name="search" size={16} /> Chercher dans le code</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chercher dans le code" size="wide">
        <input className="cx-in" ref={focusIn} aria-label="Texte à chercher" placeholder="Nom de fonction, mot, message d’erreur" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="pxf-r" aria-live="polite">
          {wanted.length < 2 ? <p className="lvs-note">Tape au moins deux caractères.</p> : found.query !== wanted ? <p className="lvs-note">Recherche…</p>
            : found.error ? <p className="lvs-note">Recherche impossible, réessaie.</p>
            : found.hits.length === 0 ? <p className="lvs-note">Rien ne contient « {wanted} » sur la branche principale.</p> : <CodeHits hits={found.hits} needle={wanted} />}
        </div>
      </Sheet>
    </div>
  );
}
