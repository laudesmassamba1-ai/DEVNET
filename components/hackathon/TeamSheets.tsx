"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { plainError } from "@/lib/api/call";
import { createTeam, submitTeam, type Team } from "@/lib/hackathons";
import { fetchProjects } from "@/lib/repo";
import type { Project } from "@/lib/types";

/** Créer son équipe. */
export function TeamForm({ me, event, onClose, onDone }: { me: string; event: string; onClose: () => void; onDone: () => void }) {
  const [values, setValues] = useState({ name: "", pitch: "", seats: 4 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const failed = await createTeam(event, me, values);
    setBusy(false);
    if (failed) return setError(plainError(failed, "Équipe non créée, réessaie."));
    onDone();
  }
  return (
    <Sheet open onClose={onClose} title="Créer une équipe" footer={<>{error ? <p role="alert" className="ev-err">{error}</p> : null}<button type="button" className="ev-cta" disabled={busy || values.name.trim().length < 2} onClick={() => void save()}>Créer l’équipe</button></>}>
      <div className="fm">
        <label>Nom de l’équipe<input className="cx-in" value={values.name} maxLength={50} onChange={(e) => setValues({ ...values, name: e.target.value })} /></label>
        <label>Votre idée, et qui vous cherchez (facultatif)<textarea className="cx-in" rows={4} maxLength={400} value={values.pitch} onChange={(e) => setValues({ ...values, pitch: e.target.value })} /></label>
        <label>Places, toi compris<select className="cx-in" value={values.seats} onChange={(e) => setValues({ ...values, seats: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n}>{n}</option>)}</select></label>
      </div>
    </Sheet>
  );
}

/** Rendre son projet : un dépôt DevNet, une démo, ou les deux. */
export function SubmitForm({ me, team, onClose, onDone }: { me: string; team: Team; onClose: () => void; onDone: () => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState(team.project_id ?? "");
  const [demo, setDemo] = useState(team.demo_url ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetchProjects(me).then((rows) => {
      if (alive) setProjects(rows);
    });
    return () => {
      alive = false;
    };
  }, [me]);
  async function send() {
    if (demo && !/^https:\/\/\S+$/.test(demo)) return setError("Le lien doit commencer par https://");
    setBusy(true);
    const failed = await submitTeam(team.id, project || null, demo);
    setBusy(false);
    if (failed) return setError(plainError(failed, "Rendu non envoyé, réessaie."));
    onDone();
  }
  return (
    <Sheet open onClose={onClose} title="Rendre votre projet" footer={<>{error ? <p role="alert" className="ev-err">{error}</p> : null}<button type="button" className="ev-cta" disabled={busy || (!project && !demo)} onClick={() => void send()}>Rendre</button></>}>
      <div className="fm">
        <label>Projet DevNet<select className="cx-in" value={project} onChange={(e) => setProject(e.target.value)}><option value="">Aucun</option>{projects.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label>
        <label>Lien de la démo<input className="cx-in" type="url" value={demo} placeholder="https://" onChange={(e) => { setDemo(e.target.value.trim()); setError(""); }} /></label>
        <p className="lvs-note">Tu peux rendre à nouveau tant que le hackathon n’est pas fini : la dernière version compte.</p>
      </div>
    </Sheet>
  );
}
