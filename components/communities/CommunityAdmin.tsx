"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Field } from "@/components/Field";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import {
  ROLE_LABEL,
  VISIBILITY_HELP,
  VISIBILITY_LABEL,
  deleteCommunity,
  isCommunityStaff,
  updateCommunity,
  type CommunityMemberRow,
} from "@/lib/communities";
import type { Community, CommunityRole, CommunityVisibility } from "@/lib/types";

const ICONS = ["globe", "code", "terminal", "bolt", "grid",
  "layers", "lock", "package", "star", "server"] as const;
const VISIBILITIES: CommunityVisibility[] = ["public", "restricted", "private"];

export function MemberRow({ m, staff, meId, onChangeRole, onRemove }: {
  m: CommunityMemberRow;
  staff: boolean;
  meId: string | null;
  onChangeRole: (role: CommunityRole) => void;
  onRemove: () => void;
}) {
  const isMe = m.user_id === meId;
  return (
    <div className="mb-2 flex items-center gap-2.5 rounded-(--radius-input) card-flat-2
      px-2.5 py-2">
      <Avatar name={m.user?.prenom ?? "?"} color={m.user?.avatar_color} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-13 font-bold text-chalk">
          {m.user?.prenom ?? "Compte supprimé"}
        </p>
        <p className="truncate font-mono text-12 text-chalk-4">@{m.user?.pseudo ?? "—"}</p>
      </div>

      {staff && !isMe ? (
        <select value={m.role} aria-label="Rôle du membre" onChange={(e) => onChangeRole(e.target.value as CommunityRole)}
          className="h-8 cursor-pointer rounded-(--radius-chip) border border-line-3 bg-surface px-2
            text-12 font-bold outline">
          <option value="member">membre</option>
          <option value="moderator">modérateur</option>
          <option value="owner">créateur</option>
        </select>
      ) : (
        <span className={`shrink-0 font-mono text-12 font-bold uppercase tracking-[0.12em]
          ${m.role === "owner" ? "text-warn" : isCommunityStaff(m.role) ? "text-signal" : "text-chalk-4"}`}>
          {ROLE_LABEL[m.role]}
        </span>
      )}

      {staff && !isMe && m.role !== "owner" && (
        <button type="button" onClick={onRemove}
          className="shrink-0 text-12 font-bold text-danger hover:underline">
          Retirer
        </button>
      )}
    </div>
  );
}

export function SettingsSheet({ community, open, onClose, onSaved, onDeleted }: {
  community: Community;
  open: boolean;
  onClose: () => void;
  onSaved: (next: Community) => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(community.name);
  const [desc, setDesc] = useState(community.description);
  const [rules, setRules] = useState(community.rules);
  const [icon, setIcon] = useState(community.icon);
  const [visibility, setVisibility] = useState<CommunityVisibility>(community.visibility);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Re-synchronise à l'ouverture : la feuille réutilisée doit refléter
  // l'état courant, pas le premier rendu.
  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(community.name);
    setDesc(community.description);
    setRules(community.rules);
    setIcon(community.icon);
    setVisibility(community.visibility);
    setConfirmDelete(false);
  }, [open, community]);

  async function save() {
    if (!name.trim()) return toast("Le nom est requis", "err");
    setBusy(true);
    const { error } = await updateCommunity(community.id, {
      name: name.trim(),
      description: desc.trim(),
      rules: rules.trim(),
      icon,
      visibility,
    });
    setBusy(false);
    if (error) return toast(`Erreur : ${error}`, "err");
    toast("Réglages enregistrés");
    onSaved({
      ...community,
      name: name.trim(),
      description: desc.trim(),
      rules: rules.trim(),
      icon,
      visibility,
    });
  }

  async function destroy() {
    setBusy(true);
    const { error } = await deleteCommunity(community.id);
    setBusy(false);
    if (error) return toast(`Erreur : ${error}`, "err");
    toast("Communauté supprimée");
    onDeleted();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Réglages">
      <Field label="Nom">
        <input value={name} onChange={(e) => setName(e.target.value)}
          className="h-(--h-input) w-full rounded-(--radius-input) border border-line-3 bg-surface
            px-3.5 text-15 shadow-sh-1" />
      </Field>

      <Field label="Description">
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2}
          className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
            text-15 shadow-sh-1 " />
      </Field>

      <Field label="Règlement intérieur">
        <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={4}
          className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
            text-15 shadow-sh-1 " />
      </Field>

      <Field label="Visibilité">
        <div className="grid grid-cols-3 gap-2">
          {VISIBILITIES.map((v) => (
            <button key={v} type="button" onClick={() => setVisibility(v)}
              className={`mo-press rounded-(--radius-input) border px-2 py-2.5 text-12 font-bold
                ${visibility === v
                  ? "border-line-3 bg-signal text-void"
                  : "border-line-3 bg-surface text-chalk-2"}`}>
              {VISIBILITY_LABEL[v]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-12 text-chalk-4">{VISIBILITY_HELP[visibility]}</p>
      </Field>

      <Field label="Icône">
        <div className="grid grid-cols-5 gap-2">
          {ICONS.map((k) => (
            <button key={k} type="button" onClick={() => setIcon(k)}
              aria-label={`Icône ${k}`} aria-pressed={icon === k}
              className={`flex aspect-square items-center justify-center rounded-(--radius-input)
                border border-line-3 ${icon === k ? "bg-signal text-void" : "bg-surface text-signal-d"}`}>
              <Icon name={k} size={18} strokeWidth={1.6} />
            </button>
          ))}
        </div>
      </Field>

      <button type="button" onClick={save} disabled={busy}
        className="mo-press mb-5 flex h-(--h-tap) w-full items-center justify-center
          rounded-(--radius-input) border border-line-3 bg-signal text-13 font-bold text-void
          shadow-sh-2 disabled:opacity-40">
        Enregistrer
      </button>

      <div className="rounded-(--radius-input) border border-danger/40 p-3.5">
        <p className="text-12 font-bold uppercase tracking-[0.12em] text-danger">Zone sensible</p>
        <p className="mt-1 text-12 text-chalk-3">
          Supprimer la communauté ferme le fil. Les publications survivent,
          détachées de tout rayon.
        </p>
        {confirmDelete ? (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)}
              className="flex-1 rounded-(--radius-input) border border-line-3 py-2 text-12
                font-bold text-chalk-2">
              Annuler
            </button>
            <button type="button" onClick={destroy} disabled={busy}
              className="flex-1 rounded-(--radius-input) border border-danger bg-danger py-2
                text-12 font-bold text-void disabled:opacity-40">
              Supprimer
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)}
            className="mt-3 rounded-(--radius-input) border border-danger px-3.5 py-2 text-12
              font-bold text-danger hover:bg-danger/10">
            Supprimer la communauté
          </button>
        )}
      </div>
    </Sheet>
  );
}
