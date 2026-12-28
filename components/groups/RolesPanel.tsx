"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Switch } from "@/components/messages/Rows";
import { useToast } from "@/components/Toast";
import { dropRole, RIGHTS, ROLES_MAX, saveRole, type CustomRole, type Right } from "@/lib/groups/roles";

const TONES = [
  { id: 0, name: "Sans couleur" }, { id: 1, name: "Vert" }, { id: 2, name: "Ciel" }, { id: 3, name: "Rose" }, { id: 4, name: "Ambre" }, { id: 5, name: "Dragée" }, { id: 6, name: "Brique" },
];

/** Les rôles que le créateur invente : un nom, une couleur, des droits. */
export function RolesPanel({ group, roles, onDone }: { group: string; roles: CustomRole[]; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState("");
  async function move(at: number, by: -1 | 1) {
    const next = [...roles];
    const [one] = next.splice(at, 1);
    next.splice(at + by, 0, one);
    const errors = await Promise.all(next.map((role, position) => (role.position === position ? null : saveRole(group, { ...role, position }))));
    const error = errors.find(Boolean);
    if (error) toast(error, "err");
    onDone();
  }
  return (
    <div className="gr">
      <p className="lvs-note">Un rôle donne une couleur et quelques droits, sans nommer un modérateur. Tu le donnes depuis la liste des membres.</p>
      {roles.map((one, at) => (
        <section key={one.id} className="gr-c">
          <div className="rl-h">
            <button type="button" className="gr-h" aria-expanded={open === one.id} onClick={() => setOpen(open === one.id ? "" : one.id)}>
              <i className="rl-dot" data-tone={one.color || undefined} aria-hidden="true" /><b>{one.name}</b><small>{one.rights.length === 0 ? "Aucun droit" : `${one.rights.length} droit${one.rights.length > 1 ? "s" : ""}`}</small>
            </button>
            <button type="button" className="ib" aria-label={`Monter ${one.name}`} disabled={at === 0} onClick={() => void move(at, -1)}><FxIcon name="up" size={18} /></button>
            <button type="button" className="ib" aria-label={`Descendre ${one.name}`} disabled={at === roles.length - 1} onClick={() => void move(at, 1)}><FxIcon name="down" size={18} /></button>
          </div>
          {open === one.id ? <RoleForm key={`${one.id}-${one.name}-${one.rights.join()}`} group={group} role={one} place={at} onDone={() => { setOpen(""); onDone(); }} /> : null}
        </section>
      ))}
      {open === "nouveau" ? <section className="gr-c"><RoleForm group={group} place={roles.length} onDone={() => { setOpen(""); onDone(); }} onCancel={() => setOpen("")} /></section> : null}
      {open !== "nouveau" && roles.length < ROLES_MAX ? <button type="button" className="ev-cta" onClick={() => setOpen("nouveau")}>Créer un rôle</button> : null}
    </div>
  );
}

function RoleForm({ group, role, place, onDone, onCancel }: { group: string; role?: CustomRole; place: number; onDone: () => void; onCancel?: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(role?.name ?? "");
  const [rights, setRights] = useState<Right[]>(role?.rights ?? []);
  const [color, setColor] = useState(role?.color ?? 0);
  const [shown, setShown] = useState(role?.shown ?? false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  async function run(work: Promise<string | null>, said: string) {
    setBusy(true);
    const error = await work;
    setBusy(false);
    if (error) return toast(error, "err");
    toast(said);
    onDone();
  }
  return (
    <div className="fm">
      <label>Nom<input className="cx-in" value={name} maxLength={24} placeholder="Relecteurs" onChange={(e) => setName(e.target.value)} /></label>
      <fieldset className="cx"><legend>Couleur du nom</legend>
        <div className="rl-t">{TONES.map((one) => <button key={one.id} type="button" aria-pressed={color === one.id} aria-label={one.name} title={one.name} onClick={() => setColor(one.id)}><i className="rl-dot" data-tone={one.id || undefined} /></button>)}</div>
      </fieldset>
      <fieldset className="cx"><legend>Ce que ce rôle permet</legend>
        {RIGHTS.map((one) => <Switch key={one.id} label={one.label} on={rights.includes(one.id)} onChange={(on) => setRights((prev) => (on ? [...prev, one.id] : prev.filter((two) => two !== one.id)))} />)}
      </fieldset>
      <Switch label="À part dans la liste des membres" say="Les personnes de ce rôle ont leur propre groupe." on={shown} onChange={setShown} />
      <div className="gr-a">
        <button type="button" className="ev-b" data-kind="or" disabled={busy || !name.trim()} onClick={() => void run(saveRole(group, { id: role?.id, name, rights, color, shown, position: role?.position ?? place }), "Rôle enregistré")}>Enregistrer</button>
        {onCancel ? <button type="button" className="ev-b" onClick={onCancel}>Annuler</button> : null}
        {role && !asking ? <button type="button" className="ev-b" data-kind="out" aria-label={`Supprimer le rôle ${role.name}`} onClick={() => setAsking(true)}><FxIcon name="trash" size={18} /></button> : null}
        {role && asking ? <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(dropRole(role.id), "Rôle supprimé")}>Supprimer pour tous</button> : null}
      </div>
    </div>
  );
}
