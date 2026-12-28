"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { useToast } from "@/components/Toast";
import { dropRole, RIGHTS, ROLES_MAX, saveRole, type CustomRole, type Right } from "@/lib/groups/roles";

/** Les rôles que le créateur invente, chacun avec ses droits. */
export function RolesPanel({ group, roles, onDone }: { group: string; roles: CustomRole[]; onDone: () => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="gr">
      <p className="lvs-note">Un rôle donne quelques droits sans nommer un modérateur. Tu le donnes ensuite depuis la liste des membres.</p>
      {roles.map((one) => <RoleCard key={`${one.id}-${one.name}-${one.rights.join()}`} group={group} role={one} onDone={onDone} />)}
      {adding ? <RoleCard group={group} onDone={() => { setAdding(false); onDone(); }} onCancel={() => setAdding(false)} /> : null}
      {!adding && roles.length < ROLES_MAX ? <button type="button" className="ev-cta" onClick={() => setAdding(true)}>Créer un rôle</button> : null}
    </div>
  );
}

function RoleCard({ group, role, onDone, onCancel }: { group: string; role?: CustomRole; onDone: () => void; onCancel?: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(role?.name ?? "");
  const [rights, setRights] = useState<Right[]>(role?.rights ?? []);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const changed = !role || name.trim() !== role.name || rights.length !== role.rights.length || rights.some((one) => !role.rights.includes(one));
  async function run(work: Promise<string | null>, said: string) {
    setBusy(true);
    const error = await work;
    setBusy(false);
    if (error) return toast(error, "err");
    toast(said);
    onDone();
  }
  return (
    <section className="gr-c">
      <label><span className="sr-only">Nom du rôle</span>
        <input className="cx-in" value={name} maxLength={24} placeholder="Nom du rôle" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="pck" role="group" aria-label="Droits de ce rôle">
        {RIGHTS.map((one) => (
          <button key={one.id} type="button" aria-pressed={rights.includes(one.id)}
            onClick={() => setRights((prev) => (prev.includes(one.id) ? prev.filter((x) => x !== one.id) : [...prev, one.id]))}>{one.label}</button>
        ))}
      </div>
      <div className="gr-a">
        {changed ? <button type="button" className="ev-b" data-kind="or" disabled={busy || !name.trim()} onClick={() => void run(saveRole(group, { id: role?.id, name, rights }), "Rôle gardé")}>Enregistrer</button> : null}
        {onCancel ? <button type="button" className="ev-b" onClick={onCancel}>Annuler</button> : null}
        {role && !asking ? <button type="button" className="ev-b" data-kind="out" aria-label={`Supprimer le rôle ${role.name}`} onClick={() => setAsking(true)}><FxIcon name="trash" size={18} /></button> : null}
        {role && asking ? <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(dropRole(role.id), "Rôle supprimé")}>Supprimer pour tous</button> : null}
      </div>
    </section>
  );
}
