"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  currentPushState,
  notificationState,
  notificationsSupported,
  requestNotifications,
  showNotification,
  subscribeToPush,
  type PushState,
} from "@/lib/device-notify";

type Permission = NotificationPermission | "unsupported";
type MediaState = "idle" | "asking" | "ok" | "error";

/**
 * Les autorisations que l'application ne peut pas prendre toute seule.
 *
 * Une permission demandée au chargement est refusée par les navigateurs ;
 * elle doit partir d'un geste. Ce panneau est ce geste : on y voit l'état
 * réel de chaque capacité, et chaque bouton déclenche la vraie demande
 * système — pas une promesse que l'on ne peut pas tenir.
 */
export function PermissionCenter() {
  const [permission, setPermission] = useState<Permission>("unsupported");
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState(false);
  const [media, setMedia] = useState<Record<"micro" | "camera", MediaState>>({
    micro: "idle",
    camera: "idle",
  });
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null);
  // Une permission peut être accordée hors de cette page (bannière, réglages
  // du navigateur) : on relit l'état réel à chaque fois qu'on y revient.
  const [probe, setProbe] = useState(0);

  useEffect(() => {
    const enter = () => setProbe((n) => n + 1);
    window.addEventListener("focus", enter);
    document.addEventListener("visibilitychange", enter);
    return () => {
      window.removeEventListener("focus", enter);
      document.removeEventListener("visibilitychange", enter);
    };
  }, []);

  useEffect(() => {
    setPermission(notificationState());
    void currentPushState().then(setPush).catch(() => setPush("error"));

    if ("caches" in window) {
      void caches
        .keys()
        .then((keys) => setOfflineReady(keys.some((key) => key.startsWith("devnet"))))
        .catch(() => setOfflineReady(false));
    }
  }, [probe]);

  async function enableNotifications() {
    setBusy(true);
    try {
      const next = await requestNotifications();
      setPermission(next);
      if (next === "granted") {
        setPush(await subscribeToPush());
        setTested(false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function testNotification() {
    setBusy(true);
    try {
      await showNotification({
        title: "DevNet",
        body: "Les alertes fonctionnent sur cet appareil.",
        tag: "devnet-test",
        url: "/settings",
      });
      setTested(true);
    } finally {
      setBusy(false);
    }
  }

  async function askMedia(kind: "micro" | "camera") {
    setMedia((current) => ({ ...current, [kind]: "asking" }));
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === "micro" ? { audio: true } : { video: { facingMode: "user" } },
      );
      for (const track of stream.getTracks()) track.stop();
      setMedia((current) => ({ ...current, [kind]: "ok" }));
    } catch {
      setMedia((current) => ({ ...current, [kind]: "error" }));
    }
  }

  const notifyLabel =
    permission === "granted"
      ? push === "on"
        ? "Accordées · abonnement actif"
        : "Accordées sur cet appareil"
      : permission === "denied"
        ? "Refusées dans le navigateur"
        : permission === "default"
          ? "Pas encore demandées"
          : "Non prises en charge";

  return (
    <div id="autorisations" className="mt-5 scroll-mt-24 border-t border-line-2 pt-5">
      <h3 className="flex items-center gap-2 font-display text-sm font-bold text-chalk">
        <Icon name="shield" size={16} strokeWidth={2} />
        Autorisations
      </h3>

      <div className="mt-3 divide-y divide-line-2">
        <div className="flex items-start gap-3 py-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-surface-2 text-chalk-2">
            <Icon name="notifications" size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-chalk">Notifications</p>
            <p className="mt-0.5 text-12 leading-relaxed text-chalk-3">{notifyLabel}</p>
            {permission === "denied" && (
              <p className="mt-1 text-12 leading-relaxed text-warn">
                Ouvre les réglages du navigateur ou du système, puis autorise DevNet.
              </p>
            )}
            {permission === "default" && (
              <p className="mt-1 text-12 leading-relaxed text-chalk-4">
                Sur iPhone, installe d&apos;abord DevNet sur l&apos;écran d&apos;accueil.
              </p>
            )}
          </div>
          {permission === "granted" ? (
            <button
              type="button"
              onClick={() => void testNotification()}
              disabled={busy}
              className="shrink-0 rounded-[var(--radius-chip)] border border-line-3 px-3 py-2 text-12 font-semibold text-chalk-2 disabled:opacity-50"
            >
              {tested ? "Envoyée" : "Tester"}
            </button>
          ) : permission === "default" ? (
            <button
              type="button"
              onClick={() => void enableNotifications()}
              disabled={busy}
              className="shrink-0 rounded-[var(--radius-chip)] bg-signal px-3 py-2 text-12 font-bold text-void disabled:opacity-50"
            >
              {busy ? "…" : "Autoriser"}
            </button>
          ) : permission === "unsupported" ? (
            <span className="shrink-0 text-12 text-chalk-4">Indisponible</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-start gap-3 py-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-surface-2 text-chalk-2">
            <Icon name="mic" size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-chalk">Micro et caméra</p>
            <p className="mt-0.5 text-12 leading-relaxed text-chalk-3">
              Pour les messages vocaux et les appels. Rien n&apos;est enregistré
              tant que tu n&apos;as pas lancé la fonction.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void askMedia("micro")}
                disabled={media.micro === "asking"}
                className="rounded-[var(--radius-chip)] border border-line-3 px-3 py-2 text-12 font-semibold text-chalk-2 disabled:opacity-50"
              >
                {media.micro === "ok" ? "Micro ✓" : media.micro === "error" ? "Micro refusé" : "Micro"}
              </button>
              <button
                type="button"
                onClick={() => void askMedia("camera")}
                disabled={media.camera === "asking"}
                className="rounded-[var(--radius-chip)] border border-line-3 px-3 py-2 text-12 font-semibold text-chalk-2 disabled:opacity-50"
              >
                {media.camera === "ok" ? "Caméra ✓" : media.camera === "error" ? "Caméra refusée" : "Caméra"}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-3 py-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-surface-2 text-chalk-2">
            <Icon name="download" size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-chalk">Hors ligne</p>
            <p className="mt-0.5 text-12 leading-relaxed text-chalk-3">
              {offlineReady === null
                ? "Vérification du cache…"
                : offlineReady
                  ? "Le fil, les messages et les pages déjà ouvertes restent accessibles sans réseau."
                  : "Le cache local s'installe à la première visite complète."}
            </p>
          </div>
          <span
            className={`mt-1 size-2 shrink-0 rounded-full ${offlineReady ? "bg-ok" : "bg-line-3"}`}
            aria-label={offlineReady ? "Disponible hors ligne" : "Cache en attente"}
          />
        </div>
      </div>

      {!notificationsSupported() && (
        <p className="mt-2 text-12 leading-relaxed text-chalk-4">
          Ce navigateur ne permet pas les alertes. DevNet reste utilisable sans elles.
        </p>
      )}
    </div>
  );
}
