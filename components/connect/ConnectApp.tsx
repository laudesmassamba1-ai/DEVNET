"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { getJson, type ConnectSection, type SystemPayload } from "@/lib/connect";
import { ConnectAccounts } from "./ConnectAccounts";
import { ConnectBots } from "./ConnectBots";
import { ConnectBridge } from "./ConnectBridge";
import { ConnectMascot } from "./ConnectMascot";
import { ConnectOps } from "./ConnectOps";
import { ConnectOverview } from "./ConnectOverview";
import { ConnectTeam } from "./ConnectTeam";
import { ConnectTelemetry } from "./ConnectTelemetry";

/**
 * La tour de contrôle, en un seul écran.
 *
 * La garde est **serveur** : la coque interroge `/api/admin/system`, qui
 * vérifie `is_admin` sous l'identité de la session. Le menu ne cache donc
 * rien de plus que l'écran ; toutes les routes appelées ensuite refont la
 * même vérification. Une page d'administration qui se contenterait de
 * masquer des boutons serait une décoration, pas un contrôle d'accès.
 */

const NAV: { id: ConnectSection; label: string; icon: IconName; hint: string }[] = [
  { id: "overview", label: "Vue d'ensemble", icon: "activity", hint: "croissance, activité, fiabilité" },
  { id: "accounts", label: "Comptes", icon: "users", hint: "annuaire, rôles, suppression" },
  { id: "team", label: "Administrateurs", icon: "shield", hint: "nommer, retirer" },
  { id: "telemetry", label: "Télémétrie", icon: "target", hint: "sessions, erreurs, gestes" },
  { id: "moderation", label: "Modération", icon: "flag", hint: "signalements" },
  { id: "system", label: "Système", icon: "server", hint: "base, sessions, services" },
  { id: "audit", label: "Audit", icon: "file-text", hint: "journal chaîné" },
  { id: "bridge", label: "API & MCP", icon: "command", hint: "jetons, endpoints, agents" },
  { id: "bots", label: "Bots", icon: "star", hint: "surveillance, constats, escalade" },
];

export function ConnectApp() {
  const [section, setSection] = useState<ConnectSection>("overview");
  const [status, setStatus] = useState<"loading" | "ok" | "denied" | "error">("loading");
  const [system, setSystem] = useState<SystemPayload | null>(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getJson<SystemPayload>("/api/admin/system")
      .then((payload) => {
        if (cancelled) return;
        setSystem(payload);
        setStatus("ok");
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        const message = reason instanceof Error ? reason.message : "accès refusé";
        setError(message);
        setStatus(/session|réserv|refus/i.test(message) ? "denied" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const current = NAV.find((item) => item.id === section) ?? NAV[0];

  function reload() {
    setStatus("loading");
    setRefreshKey((value) => value + 1);
  }

  return (
    <div className="min-h-dvh bg-page text-chalk lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="border-b border-line-2 bg-surface lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 p-4 lg:block">
          <Link href="/connect" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-(--radius-input) border border-signal/50 bg-signal/10 text-signal">
              <Icon name="target" size={18} />
            </span>
            <span className="leading-tight">
              <span className="block font-display text-base font-bold tracking-[-0.02em]">
                DEVNET
              </span>
              <span className="block font-mono text-12 uppercase tracking-widest text-signal">
                Connect
              </span>
            </span>
          </Link>
          <p className="font-mono text-12 text-chalk-4 lg:mt-4">
            <span
              className={`mr-1.5 inline-block size-1.5 rounded-full ${
                status === "ok" ? "bg-signal" : status === "loading" ? "bg-warn" : "bg-danger"
              }`}
            />
            {status === "ok"
              ? "tour en ligne"
              : status === "loading"
                ? "connexion…"
                : status === "denied"
                  ? "accès refusé"
                  : "serveur injoignable"}
          </p>
        </div>

        <nav aria-label="Sections de la tour" className="flex gap-1 overflow-x-auto px-2 pb-2 lg:mt-2 lg:block lg:space-y-1 lg:overflow-visible">
          {NAV.map((item) => {
            const active = item.id === section;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-(--radius-input) px-3 py-2 text-left text-13 font-semibold transition-colors lg:w-full ${
                  active
                    ? "bg-signal text-void"
                    : "text-chalk-2 hover:bg-surface-2 hover:text-chalk"
                }`}
              >
                <Icon name={item.icon} size={15} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden space-y-2 border-t border-line-2 p-3 lg:block">
          <Link
            href="/admin"
            className="flex items-center gap-2 rounded-(--radius-input) px-3 py-2 text-12 text-chalk-3 hover:bg-surface-2 hover:text-chalk"
          >
            <Icon name="wrench" size={14} />
            Console historique
          </Link>
          <Link
            href="/feed"
            className="flex items-center gap-2 rounded-(--radius-input) px-3 py-2 text-12 text-chalk-3 hover:bg-surface-2 hover:text-chalk"
          >
            <Icon name="arrow-left" size={14} />
            Retour à DevNet
          </Link>
          <p className="px-3 pt-1 font-mono text-11 text-chalk-4">
            journal d&apos;audit actif
          </p>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-(--z-sticky) flex h-14 items-center justify-between gap-3 border-b border-line-2 bg-page/90 px-4 backdrop-blur">
          <div className="min-w-0">
            <p className="truncate font-mono text-12 text-chalk-4">
              devnet-connect / {current.id}
            </p>
            <p className="truncate text-13 font-semibold text-chalk">{current.hint}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LiveClock />
            <button
              type="button"
              onClick={reload}
              className="inline-flex min-h-(--h-tap) items-center gap-1.5 rounded-(--radius-input)
                border border-line-3 px-3 text-12 font-semibold text-chalk-2 hover:border-signal"
            >
              <Icon name="refresh" size={14} />
              Actualiser
            </button>
          </div>
        </div>

        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">
          {status === "loading" ? (
            <div className="rounded-(--radius-card) border border-line-2 bg-surface p-8">
              <div className="h-2 w-48 mo-pulse rounded-full bg-surface-2" />
              <div className="mt-3 h-2 w-72 mo-pulse rounded-full bg-surface-2" />
              <p className="mt-4 text-13 text-chalk-3">Vérification de la session…</p>
            </div>
          ) : status === "denied" ? (
            <AccessGate message={error} />
          ) : status === "error" ? (
            <div role="alert" className="rounded-(--radius-card) border border-danger/40 bg-surface p-6">
              <h1 className="font-display text-xl font-bold text-danger">
                La tour ne peut pas joindre le serveur
              </h1>
              <p className="mt-2 max-w-prose text-13 leading-relaxed text-chalk-2">{error}</p>
              <button
                type="button"
                onClick={reload}
                className="mt-4 inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
                  border border-line-3 px-4 text-13 font-semibold hover:border-signal"
              >
                <Icon name="refresh" size={14} /> Réessayer
              </button>
            </div>
          ) : (
            <div key={`${section}-${refreshKey}`}>
              {section === "overview" ? <ConnectOverview system={system} /> : null}
              {section === "accounts" ? <ConnectAccounts /> : null}
              {section === "team" ? <ConnectTeam /> : null}
              {section === "telemetry" ? <ConnectTelemetry /> : null}
              {section === "moderation" ? <ConnectOps section="moderation" /> : null}
              {section === "system" ? <ConnectOps section="system" /> : null}
              {section === "audit" ? <ConnectOps section="audit" /> : null}
              {section === "bridge" ? <ConnectBridge /> : null}
              {section === "bots" ? <ConnectBots /> : null}
            </div>
          )}
        </main>
      </div>
      {status === "ok" ? (
        <ConnectMascot section={section} alert={system?.database?.ok === false} />
      ) : null}
    </div>
  );
}

/**
 * L'horloge de la tour, isolée dans son propre composant.
 *
 * Le `setInterval` d'une seconde vivait dans `ConnectApp` : chaque tick
 * re-rendait tout le tableau de bord (navigation, section active, mascotte)
 * pour rafraîchir deux chiffres. Isolée ici, seule cette ligne se re-rend.
 */
function LiveClock() {
  const [clock, setClock] = useState("—");

  useEffect(() => {
    const formatter = new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const tick = () => setClock(formatter.format(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return <span className="hidden font-mono text-12 text-chalk-3 sm:inline">{clock}</span>;
}

function AccessGate({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-2xl py-8">
      <div className="rounded-(--radius-card) border border-line-2 bg-surface p-6 sm:p-8">
        <span className="inline-flex size-12 items-center justify-center rounded-(--radius-input) border border-warn/40 bg-warn/10 text-warn">
          <Icon name="lock" size={22} />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-[-0.03em] text-chalk">
          Tour de contrôle réservée
        </h1>
        <p className="mt-2 text-13 leading-relaxed text-chalk-2">
          Cette console lit la base réelle, les comptes, les sessions et la
          télémétrie. Elle exige une session dont le compte porte le rôle{" "}
          <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-12">is_admin</code>.{" "}
          Le refus vient du serveur : {message || "session administrateur absente"}.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/login?next=/connect"
            className="lift-press inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-signal bg-signal px-4 text-13 font-bold text-void"
          >
            <Icon name="lock" size={15} />
            Se connecter
          </Link>
          <Link
            href="/feed"
            className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
              border border-line-3 px-4 text-13 font-semibold text-chalk-2 hover:border-signal"
          >
            <Icon name="arrow-left" size={15} />
            Retour au fil
          </Link>
        </div>
        <dl className="mt-6 grid gap-3 border-t border-line-2 pt-5 sm:grid-cols-3">
          {[
            ["Lecture", "analytique, télémétrie, sessions, audit"],
            ["Écriture", "rôles, comptes, modération"],
            ["Trace", "journal chaîné, aucune action anonyme"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="font-mono text-11 uppercase tracking-wider text-chalk-4">
                {label}
              </dt>
              <dd className="mt-1 text-12 leading-relaxed text-chalk-2">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
