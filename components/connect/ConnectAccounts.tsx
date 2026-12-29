"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import {
  createAccount,
  fetchAccounts,
  validateNewAccount,
  type AccountPage,
  type AdminAccount,
  type NewAccount,
} from "@/lib/admin-accounts";
import { getJson } from "@/lib/connect";
import type { AccountType } from "@/lib/types";
import { Empty, LoadState, Panel, SectionHeader } from "./ui";

/**
 * L'annuaire complet, avec les trois gestes qui engagent : nommer, retirer,
 * supprimer.
 *
 * Le retrait du rôle passe par `/api/admin/team`, qui refuse de retirer le
 * dernier administrateur et de se retirer soi-même. La suppression exige le
 * pseudo exact et passe par une route serveur qui efface l'identité
 * d'authentification (cascade), journalise et émet un événement de sécurité.
 * Aucune de ces écritures n'est faite depuis la liste elle-même.
 */
export function ConnectAccounts() {
  const [page, setPage] = useState<AccountPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [confirmPseudo, setConfirmPseudo] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [email, setEmail] = useState("");
  const [prenom, setPrenom] = useState("");
  const [pseudo, setPseudo] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("student");
  const [giveRole, setGiveRole] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPage(await fetchAccounts(search));
      setError("");
    } catch (reason) {
      setPage(null);
      setError(reason instanceof Error ? reason.message : "Lecture de l'annuaire impossible.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function toggleRole(account: AdminAccount) {
    if (busyId) return;
    setBusyId(account.id);
    setNotice("");
    try {
      await getJson("/api/admin/team", {
        method: "POST",
        body: JSON.stringify({
          action: account.is_admin ? "revoke" : "grant",
          userId: account.id,
        }),
      });
      setNotice(
        account.is_admin
          ? `@${account.pseudo} n'est plus administrateur.`
          : `@${account.pseudo} est administrateur.`,
      );
      await load();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Changement de rôle refusé.");
    } finally {
      setBusyId("");
    }
  }

  async function remove() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setNotice("");
    try {
      const result = await getJson<{ deleted: string; audit: string }>(
        `/api/admin/accounts/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE", body: JSON.stringify({ confirmPseudo }) },
      );
      setNotice(
        `@${result.deleted} supprimé définitivement. Journal : ${
          result.audit === "written" ? "écrit" : "échec d'écriture"
        }.`,
      );
      setDeleteTarget(null);
      setConfirmPseudo("");
      await load();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Suppression impossible.");
    } finally {
      setDeleting(false);
    }
  }

  async function submitNew() {
    if (creating) return;
    setFormError("");
    const input: NewAccount = {
      email,
      prenom,
      pseudo,
      password,
      account_type: accountType,
      is_admin: giveRole,
    };
    const invalid = validateNewAccount(input);
    if (invalid) {
      setFormError(invalid);
      return;
    }
    setCreating(true);
    try {
      const result = await createAccount(input);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      setNotice(`Compte @${input.pseudo || input.prenom} créé.`);
      setCreateOpen(false);
      setEmail("");
      setPrenom("");
      setPseudo("");
      setPassword("");
      setGiveRole(false);
      await load();
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Création impossible.");
    } finally {
      setCreating(false);
    }
  }

  const accounts = page?.accounts ?? [];
  const admins = accounts.filter((account) => account.is_admin).length;

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Identités"
        title="Comptes"
        description="Annuaire réel : recherche par pseudo, prénom ou adresse, promotion et retrait du rôle, ouverture d'un compte, suppression définitive avec cascade."
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen((value) => !value)}
            className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-signal bg-signal px-4 text-13 font-bold text-void"
          >
            <Icon name={createOpen ? "close" : "plus"} size={15} />
            {createOpen ? "Fermer" : "Ouvrir un compte"}
          </button>
        }
      />

      {createOpen ? (
        <Panel title="Nouveau compte" hint="Créé par le service d'authentification, puis promu si demandé. Le jeton de la session créée est révoqué.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Adresse email">
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
                className={inputClass}
              />
            </Field>
            <Field label="Prénom">
              <input
                value={prenom}
                onChange={(event) => setPrenom(event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Pseudo (facultatif)">
              <input
                value={pseudo}
                onChange={(event) => setPseudo(event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Mot de passe initial">
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                className={inputClass}
              />
            </Field>
            <Field label="Type de compte">
              <select
                value={accountType}
                onChange={(event) => setAccountType(event.target.value as AccountType)}
                className={inputClass}
              >
                <option value="student">Étudiant</option>
                <option value="professional">Professionnel</option>
              </select>
            </Field>
            <label className="flex items-end gap-2 pb-2 text-13 text-chalk-2">
              <input
                type="checkbox"
                checked={giveRole}
                onChange={(event) => setGiveRole(event.target.checked)}
                className="size-4 accent-signal"
              />
              Administrateur dès la création
            </label>
          </div>
          {formError ? (
            <p role="alert" className="mt-3 text-13 text-danger">{formError}</p>
          ) : null}
          <button
            type="button"
            onClick={() => void submitNew()}
            disabled={creating}
            className="mt-4 inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-signal bg-signal px-4 text-13 font-bold text-void disabled:opacity-60"
          >
            <Icon name="check" size={15} />
            {creating ? "Création…" : "Créer le compte"}
          </button>
        </Panel>
      ) : null}

      {notice ? (
        <p role="status" className="rounded-(--radius-input) border border-line-2 bg-surface px-4 py-3 text-13 text-chalk-2">
          {notice}
        </p>
      ) : null}

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-(--radius-input) border border-line-3 bg-surface-2 px-3">
            <Icon name="search" size={15} className="text-chalk-4" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Pseudo, prénom ou email"
              aria-label="Rechercher un compte"
              className="min-h-(--h-tap) w-full min-w-0 bg-transparent text-13 text-chalk placeholder:text-chalk-4"
            />
          </label>
          <p className="text-12 text-chalk-4">
            {accounts.length} affiché(s) · {admins} admin(s)
            {page?.capped ? " · liste plafonnée" : ""}
          </p>
        </div>

        <LoadState loading={loading} error={error} onRetry={() => void load()} />

        {!loading && !error ? (
          accounts.length === 0 ? (
            <div className="mt-3">
              <Empty>Aucun compte ne correspond à cette recherche.</Empty>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-3xl border-collapse text-left text-13">
                <thead>
                  <tr className="border-b border-line-2 font-mono text-11r text-chalk-4">
                    <th scope="col" className="py-2 pr-3 font-normal">compte</th>
                    <th scope="col" className="px-3 py-2 font-normal">type</th>
                    <th scope="col" className="px-3 py-2 font-normal">rôle</th>
                    <th scope="col" className="px-3 py-2 font-normal">créé</th>
                    <th scope="col" className="py-2 pl-3 text-right font-normal">actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id} className="border-b border-line-1 align-middle">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-chalk">{account.prenom}</p>
                        <p className="text-12 text-chalk-4">@{account.pseudo}</p>
                        <p className="truncate text-11 text-chalk-4">{account.email}</p>
                      </td>
                      <td className="px-3 py-2.5 text-12 text-chalk-3">
                        {account.account_type === "professional" ? "Pro" : "Étudiant"}
                        {account.verified ? (
                          <span className="ml-1 text-signal">✓</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-11 ${
                            account.is_admin
                              ? "border-signal/50 bg-signal/10 text-signal"
                              : "border-line-3 text-chalk-3"
                          }`}
                        >
                          {account.is_admin ? "admin" : "membre"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-12 text-chalk-4">
                        {account.created_at.slice(0, 10)}
                      </td>
                      <td className="py-2.5 pl-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleRole(account)}
                            disabled={busyId === account.id}
                            className="min-h-(--h-tap) rounded-(--radius-input) border border-line-3 px-2.5
                              text-12 font-semibold text-chalk-2 hover:border-signal disabled:opacity-50"
                          >
                            {busyId === account.id
                              ? "…"
                              : account.is_admin
                                ? "Retirer le rôle"
                                : "Nommer admin"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(account);
                              setConfirmPseudo("");
                            }}
                            aria-label={`Supprimer le compte de ${account.prenom}`}
                            className="min-h-(--h-tap) rounded-(--radius-input) border border-danger px-2.5
                              text-danger hover:bg-danger/10"
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </Panel>

      {deleteTarget
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="connect-delete-title"
              className="fixed inset-0 z-(--z-modal) flex items-end justify-center bg-void/70 p-3 sm:items-center"
            >
              <div className="w-full max-w-lg rounded-(--radius-card) border border-danger/40 bg-surface p-5">
                <h2 id="connect-delete-title" className="font-display text-lg font-bold text-danger">
                  Supprimer @{deleteTarget.pseudo} ?
                </h2>
                <p className="mt-2 text-13 leading-relaxed text-chalk-2">
                  Cette action supprime l&apos;identité d&apos;authentification et,
                  par cascade, le profil, les sessions, les publications, les
                  messages et les fichiers de ce compte. Elle est{" "}
                  <strong>irréversible</strong>, journalisée et notifiée comme
                  événement de sécurité.
                </p>
                <label className="mt-4 block text-12 text-chalk-3">
                  Saisis <code className="font-mono text-chalk">{deleteTarget.pseudo}</code> pour confirmer
                  <input
                    value={confirmPseudo}
                    onChange={(event) => setConfirmPseudo(event.target.value)}
                    autoComplete="off"
                    className={`${inputClass} mt-1`}
                  />
                </label>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(null);
                      setConfirmPseudo("");
                    }}
                    className="min-h-(--h-tap) rounded-(--radius-input) border border-line-3 px-4 text-13 font-semibold text-chalk-2"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove()}
                    disabled={deleting || confirmPseudo.trim() !== deleteTarget.pseudo}
                    className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
                      border border-danger bg-danger px-4 text-13 font-bold text-void disabled:opacity-40"
                  >
                    <Icon name="trash" size={14} />
                    {deleting ? "Suppression…" : "Supprimer définitivement"}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

const inputClass =
  "w-full rounded-(--radius-input) border border-line-3 bg-surface-2 px-3 py-2 text-13 " +
  "text-chalk placeholder:text-chalk-4 focus:border-signal";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-12 text-chalk-3">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}
