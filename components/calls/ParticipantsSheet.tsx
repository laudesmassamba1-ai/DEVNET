"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import type { CallParticipant } from "@/lib/calls/types";
import type { AvatarColor } from "@/lib/types";
import { api } from "@/lib/api/client";
import { fetchPeople } from "@/lib/inbox";
import { fetchMembers, ROLE_LABEL } from "@/lib/groups/members";
import { useCall } from "./CallContext";

/** Quelqu'un qu'on peut faire entrer dans l'appel : un membre du salon, ou du groupe de messages. */
type Reachable = { user_id: string; user: { id: string; prenom: string; pseudo: string; avatar_color: AvatarColor; avatar_url?: string | null } | null; note?: string };

async function reachable(scope: "group" | "prive", id: string): Promise<Reachable[]> {
  if (scope === "group") return (await fetchMembers(id)).map((one) => ({ user_id: one.user_id, user: one.user, note: ROLE_LABEL[one.role] }));
  const { data } = await api.from("conversations").select("participants").eq("id", id).maybeSingle();
  const people = await fetchPeople((data as { participants: string[] } | null)?.participants ?? []);
  return [...people.values()].map((one) => ({ user_id: one.id, user: one }));
}

/** Libellé court d'un état de participant. */
export function stateLabel(state: CallParticipant["state"]): string {
  if (state === "joined") return "en ligne";
  if (state === "invited") return "sonne…";
  if (state === "declined") return "a refusé";
  return "parti";
}

/**
 * Échap ferme la feuille avant de quitter l'appel.
 *
 * L'écoute est posée en capture sur `document` : le raccourci global de
 * `CallStage` écoute sur `window`, donc il ne voit pas un Échap déjà
 * consommé par une feuille ouverte. Sans cela, fermer la liste des
 * participants raccrochait.
 */
export function useDialogEscape(onClose: () => void) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);
}

export function ParticipantsSheet({ onClose }: { onClose: () => void }) {
  const {
    call,
    me,
    canManageGuests,
    addingGuest,
    addParticipant,
    removeParticipant,
  } = useCall();
  const [members, setMembers] = useState<Reachable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogEscape(onClose);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  const scope = call?.scope === "group" || call?.scope === "prive" ? call.scope : null;
  const groupId = scope ? call!.contextId : null;
  useEffect(() => {
    if (!groupId || !scope) return;
    let alive = true;
    void reachable(scope, groupId)
      .then((rows) => {
        if (alive) setMembers(rows);
      })
      .catch(() => {
        if (alive) setError("La liste des membres n'a pas pu être chargée.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [groupId, scope]);

  const rows = call?.participants ?? [];
  const present = rows.filter(
    (participant) => participant.state === "joined" || participant.state === "invited",
  );
  const presentIds = new Set(present.map((participant) => participant.userId));
  const needle = query.trim().toLowerCase();
  const candidates = groupId
    ? members.filter((member) => {
        if (member.user_id === me?.userId || presentIds.has(member.user_id)) return false;
        if (!member.user) return false;
        if (!needle) return true;
        return `${member.user.prenom} ${member.user.pseudo}`.toLowerCase().includes(needle);
      })
    : [];

  async function invite(member: Reachable) {
    const user = member.user;
    if (!user || busy || addingGuest) return;
    setBusy(user.id);
    await addParticipant({
      userId: user.id,
      name: user.prenom || user.pseudo,
      pseudo: user.pseudo,
      avatarColor: user.avatar_color,
      avatarUrl: user.avatar_url ?? null,
    });
    setBusy(null);
  }

  async function remove(userId: string) {
    if (busy || addingGuest) return;
    setBusy(userId);
    await removeParticipant(userId);
    setBusy(null);
  }

  return (
    <div className="call-sheet" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className="call-sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-label="Participants de l’appel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Participants</h2>
            <p className="call-muted mt-0.5 text-11">
              {present.filter((participant) => participant.state === "joined").length} en ligne
              {present.some((participant) => participant.state === "invited")
                ? ` · ${present.filter((participant) => participant.state === "invited").length} invitée(s)`
                : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="call-iconbtn" aria-label="Fermer">
            <Icon name="close" size={15} />
          </button>
        </div>

        <div className="call-sheet__group">
          {present.map((participant) => (
            <div key={participant.userId} className="call-sheet__row">
              <Avatar
                name={participant.name} handle={participant.pseudo}
                color={participant.avatarColor}
                src={participant.avatarUrl}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-13 font-semibold">
                  {participant.name}
                  {participant.userId === me?.userId ? " (toi)" : ""}
                </p>
                <p className="call-muted truncate text-11">
                  {participant.pseudo ? `@${participant.pseudo}` : "invité"}
                </p>
              </div>
              <span className={`call-tile__status ${participant.state === "joined" ? "call-good" : ""}`}>
                {stateLabel(participant.state)}
              </span>
              {canManageGuests && participant.userId !== me?.userId ? (
                <button
                  type="button"
                  onClick={() => void remove(participant.userId)}
                  disabled={Boolean(busy) || addingGuest}
                  className="call-sheet__action call-sheet__action--remove"
                  aria-label={`Retirer ${participant.name} de l’appel`}
                  title="Retirer de l’appel"
                >
                  <Icon name="trash" size={14} />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        {groupId ? (
          <div className="call-sheet__group">
            <div className="call-sheet__heading">
              <p className="label-micro call-muted">Ajouter un membre</p>
              <span className="call-muted text-11">
                {candidates.length}
              </span>
            </div>
            <label className="call-sheet__search">
              <Icon name="search" size={14} />
              <span className="sr-only">Chercher un membre du groupe</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nom ou pseudo"
                className="call-sheet__input"
              />
            </label>

            {loading ? (
              <p className="call-muted py-3 text-12">Chargement des membres…</p>
            ) : error ? (
              <p className="call-warn py-3 text-12" role="alert">{error}</p>
            ) : candidates.length === 0 ? (
              <p className="call-muted py-3 text-12 leading-relaxed">
                {members.length === 0
                  ? "Aucun membre à inviter."
                  : needle
                    ? "Aucun membre ne correspond à cette recherche."
                    : "Tous les membres disponibles sont déjà dans l’appel."}
              </p>
            ) : (
              candidates.map((member) => {
                const user = member.user;
                if (!user) return null;
                return (
                  <div key={member.user_id} className="call-sheet__row">
                    <Avatar
                      name={user.prenom || user.pseudo} handle={user.pseudo}
                      color={user.avatar_color}
                      src={user.avatar_url}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-13 font-semibold">
                        {user.prenom || user.pseudo}
                      </p>
                      <p className="call-muted truncate text-11">
                        @{user.pseudo}{member.note ? ` · ${member.note}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void invite(member)}
                      disabled={Boolean(busy) || addingGuest}
                      className="call-sheet__action"
                      aria-label={`Inviter ${user.prenom || user.pseudo}`}
                      title="Inviter dans l’appel"
                    >
                      <Icon name={busy === user.id ? "refresh" : "plus"} size={15} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : null}

        {!groupId && canManageGuests ? (
          <p className="call-muted mt-3 text-12 leading-relaxed">
            Un appel privé réunit deux personnes. Pour inviter quelqu’un d’autre,
            lance un appel de groupe.
          </p>
        ) : null}
      </div>
    </div>
  );
}

