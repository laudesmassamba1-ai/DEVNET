"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const STORAGE_KEY = "devnet.cookie-consent.v1";
const VERSION = 1;

type Consent = {
  version: number;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  decidedAt: string;
};

function readConsent(): Consent | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Consent>;
    if (parsed.version !== VERSION || parsed.necessary !== true) return null;
    return {
      version: VERSION,
      necessary: true,
      preferences: Boolean(parsed.preferences),
      analytics: Boolean(parsed.analytics),
      decidedAt: typeof parsed.decidedAt === "string" ? parsed.decidedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeConsent(preferences: boolean, analytics: boolean): void {
  const consent: Consent = {
    version: VERSION,
    necessary: true,
    preferences,
    analytics,
    decidedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
  } catch {
    return;
  }
  window.dispatchEvent(new CustomEvent("devnet:cookie-consent", { detail: consent }));
}

export function CookieConsent() {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [preferences, setPreferences] = useState(true);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    const existing = readConsent();
    if (!existing) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- le stockage n'existe qu'après l'hydratation
      setOpen(true);
      return;
    }
    setPreferences(existing.preferences);
    setAnalytics(existing.analytics);
  }, []);

  useEffect(() => {
    function reopen() {
      const existing = readConsent();
      setPreferences(existing?.preferences ?? true);
      setAnalytics(existing?.analytics ?? false);
      setCustom(true);
      setOpen(true);
    }
    window.addEventListener("devnet:cookie-settings", reopen);
    return () => window.removeEventListener("devnet:cookie-settings", reopen);
  }, []);

  function decide(nextPreferences: boolean, nextAnalytics: boolean) {
    writeConsent(nextPreferences, nextAnalytics);
    setPreferences(nextPreferences);
    setAnalytics(nextAnalytics);
    setOpen(false);
    setCustom(false);
  }

  if (!open) return null;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-title"
      aria-describedby="cookie-description"
      className="fixed inset-x-0 bottom-0 z-(--z-toast) max-h-[calc(100dvh-1rem)] overflow-y-auto border-t border-line-2 bg-surface p-3.5 shadow-sh-2 sm:p-5"
    >
      <div className="mx-auto max-w-[980px]">
        <div className="max-w-[68ch]">
          <h2 id="cookie-title" className="font-display text-base font-bold text-chalk sm:text-lg">
            Cookies et stockage local
          </h2>
          <p id="cookie-description" className="mt-1 text-12 leading-snug text-chalk-2 sm:mt-1.5 sm:text-13 sm:leading-relaxed">
            <span className="hidden sm:inline">DevNet utilise le stockage nécessaire à la session, à la densité d’affichage et au mode hors ligne. Tu peux aussi autoriser des préférences durables et une mesure d&apos;audience anonyme. Aucun cookie publicitaire n&apos;est posé.</span>
            <span className="sm:hidden">DevNet garde ta session et tes préférences sur cet appareil. Aucune publicité, aucun pisteur tiers.</span>{" "}
            <Link href="/confidentialite#cookies" className="text-signal underline underline-offset-2">
              En savoir plus
            </Link>
          </p>
        </div>

        {custom && (
          <div className="mt-3 grid gap-2 border-y sm:mt-4 border-line-2 py-3 sm:grid-cols-3">
            <label className="flex items-start gap-2.5 rounded-(--radius-input) border border-line-2 p-2.5 sm:p-3">
              <input type="checkbox" checked disabled className="mt-0.5 size-4 accent-signal" />
              <span>
                <span className="block text-13 font-semibold text-chalk">Nécessaire</span>
                <span className="mt-0.5 block text-12 leading-relaxed text-chalk-4">
                  Session, sécurité, thème. Toujours actif.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 rounded-(--radius-input) border border-line-2 p-2.5 sm:p-3">
              <input
                type="checkbox"
                checked={preferences}
                onChange={(event) => setPreferences(event.target.checked)}
                className="mt-0.5 size-4 accent-signal"
              />
              <span>
                <span className="block text-13 font-semibold text-chalk">Préférences</span>
                <span className="mt-0.5 block text-12 leading-relaxed text-chalk-4">
                  Densité, mouvement et choix d&apos;interface.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 rounded-(--radius-input) border border-line-2 p-2.5 sm:p-3">
              <input
                type="checkbox"
                checked={analytics}
                onChange={(event) => setAnalytics(event.target.checked)}
                className="mt-0.5 size-4 accent-signal"
              />
              <span>
                <span className="block text-13 font-semibold text-chalk">Mesure d&apos;audience</span>
                <span className="mt-0.5 block text-12 leading-relaxed text-chalk-4">
                  Statistiques agrégées, sans profilage publicitaire.
                </span>
              </span>
            </label>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4">
          <button
            type="button"
            onClick={() => decide(true, true)}
            className="inline-flex h-10 sm:h-(--h-tap) items-center justify-center rounded-(--radius-input)
              bg-signal px-3.5 text-12 sm:px-4 sm:text-13 font-bold text-void shadow-sh-2 transition-transform
              duration-(--d-fast) active:scale-[0.97]"
          >
            Tout accepter
          </button>
          <button
            type="button"
            onClick={() => decide(false, false)}
            className="inline-flex h-10 sm:h-(--h-tap) items-center justify-center rounded-(--radius-input)
              border border-line-3 bg-surface px-3.5 text-12 sm:px-4 sm:text-13 font-semibold text-chalk
              transition-colors hover:border-signal"
          >
            Tout refuser
          </button>
          {custom ? (
            <button
              type="button"
              onClick={() => decide(preferences, analytics)}
              className="inline-flex h-10 sm:h-(--h-tap) items-center justify-center rounded-(--radius-input)
                border border-signal px-3.5 text-12 sm:px-4 sm:text-13 font-semibold text-signal
                transition-colors hover:bg-signal/10"
            >
              Enregistrer mes choix
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCustom(true)}
              className="inline-flex min-h-10 items-center px-1.5 font-mono text-11 sm:min-h-11 sm:px-2 sm:text-12 text-chalk-3 underline-sweep hover:text-chalk"
            >
              Personnaliser
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function CookieSettingsButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("devnet:cookie-settings"))}
      className={`inline-flex min-h-6 items-center hover:text-chalk-2 underline-sweep ${className}`}
    >
      Cookies
    </button>
  );
}
