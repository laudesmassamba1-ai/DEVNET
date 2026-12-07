"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { fetchAccounts } from "@/lib/admin-accounts";
import { dateTime, getJson, type TeamMember, type TeamPayload } from "@/lib/connect";
import { Empty, LoadState, Panel, SectionHeader } from "./ui";

/**
 * Les administrateurs : qui les est, qui peut le devenir, qui peut le
 * rester.
 *
 * Le serveur refuse de retirer le dernier administrateur et de retirer son
 * propre rôle. L'écran ne peut donc pas vider l'administration par une série
 * de clics, même volontairement.
 */
export function ConnectTeam() {
  const [admins, setAdmins] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [candidates, setCandidates] = useState<{ id: string; prenom: string; pseudo: string; email: string }[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await getJson<TeamPayload>("/api/admin/team");
      setAdmins(payload.admins);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Équipe indisponible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Lecture hors du corps de l'effet : le lint React interdit un setState
    // synchrone déclenché par l'effet lui-même.
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchAccounts(search)
        .then((page) => {
          if (cancelled) return;
          setCandidates(
            page.accounts
              .filter((account) => !account.is_admin)
              .slice(0, 8)
              .map((account) => ({
                id: account.id,
                prenom: account.prenom,
                pseudo: account.pseudo,
                email: account.email,
              })),
          );
        })
        .catch(() => {
          if (!cancelled) setCandidates([]);
        });
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, admins.length]);

  async function change(userId: string, action: "grant" | "revoke", label: string) {
    if (busyId) return;
    setBusyId(userId);
    setNotice("");
    try {
      const payload = await getJson<TeamPayload>("/api/admin/team", {
        method: "POST",
        body: JSON.stringify({ action, userId }),
      });
      setAdmins(payload.admins);
      setNotice(
        action === "grant"
          ? `${label} est administrateur.`
          : `${label} n'est plus administrateur.`,
      );
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Changement refusé.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Gouvernance"
        title="Administrateurs"
        description="Les comptes qui portent is_admin, leur activité récente, et de quoi nommer ou retirer un rôle. Le retrait du dernier administrateur et l'auto-retrait sont refusés par le serveur."
      />

      {notice ? (
        <p role="status" className="rounded-(--radius-input) border border-line-2 bg-surface px-4 py-3 text-13 text-chalk-2">
          {notice}
        </p>
      ) : null}

      <LoadState loading={loading} error={error} onRetry={() => void load()} />

      {!loading && !error ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title="Équipe en fonction" hint={`${admins.length} administrateur(s).`}>
            {admins.length === 0 ? (
              <Empty>Aucun administrateur retourné.</Empty>
            ) : (
              <ul className="divide-y divide-line-1">
                {admins.map((admin) => (
                  <li key={admin.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-13 font-semibold text-chalk">
                        {admin.prenom}
                        <span className="ml-2 font-mono text-12 text-chalk-4">@{admin.pseudo}</span>
                      </p>
                      <p className="font-mono text-11 text-chalk-4">
                        depuis {dateTime(admin.created_at)} · {admin.active_sessions} session(s) active(s)
                        · {admin.posts} publication(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void change(admin.id, "revoke", `@${admin.pseudo}`)}
                      disabled={busyId === admin.id || admins.length <= 1}
                      title={
                        admins.length <= 1
                          ? "Impossible : il doit rester un administrateur"
                          : "Retirer le rôle"
                      }
                      className="min-h-(--h-tap) rounded-(--radius-input) border border-line-3 px-3
                        text-12 font-semibold text-chalk-2 hover:border-danger hover:text-danger disabled:opacity-40"
                    >
                      {busyId === admin.id ? "…" : "Retirer"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Nommer un administrateur" hint="Cherche un compte existant, puis confirme.">
            <label className="flex items-center gap-2 rounded-(--radius-input) border border-line-3 bg-surface-2 px-3">
              <Icon name="search" size={15} className="text-chalk-4" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pseudo, prénom ou email"
                aria-label="Chercher un compte à nommer"
                className="min-h-(--h-tap) w-full bg-transparent text-13 text-chalk outline-none placeholder:text-chalk-4"
              />
            </label>
            {candidates.length === 0 ? (
              <p className="mt-3 text-12 leading-relaxed text-chalk-4">
                Aucun candidat pour cette recherche. Les administrateurs déjà
                nommés ne sont pas listés ici.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line-1">
                {candidates.map((account) => (
                  <li key={account.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-13 text-chalk">{account.prenom}</p>
                      <p className="truncate font-mono text-11 text-chalk-4">@{account.pseudo}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void change(account.id, "grant", `@${account.pseudo}`)}
                      disabled={busyId === account.id}
                      className="min-h-(--h-tap) shrink-0 rounded-(--radius-input) border border-signal
                        px-3 text-12 font-semibold text-signal hover:bg-signal/10 disabled:opacity-40"
                    >
                      Nommer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      <p className="text-12 leading-relaxed text-chalk-4">
        Chaque changement de rôle est écrit par le déclencheur d&apos;audit de la
        base avec l&apos;identité réelle de l&apos;acteur, puis doublé d&apos;une
        entrée « connect.admin » lisible dans le journal.
      </p>
    </div>
  );
}
