"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, usingDemoData } from "@/lib/api/client";
import { AppShell } from "@/components/AppShell";
import { ApiTokens } from "@/components/settings/ApiTokens";
import { PwaInstallSection } from "@/components/settings/PwaInstallSection";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { useSession } from "@/hooks/useSession";
import { useTheme } from "@/hooks/useTheme";
import type { ThemeId } from "@/lib/themes";
import { Icon } from "@/components/Icon";
import { Loading } from "@/components/Avatar";
import {
  currentPushState,
  notificationState,
  requestNotifications,
  subscribeToPush,
  unlockAudio,
  unsubscribeFromPush,
  type PushState,
} from "@/lib/device-notify";
import { asVerificationStatus, VERIFY_STATUS_LABEL } from "@/lib/verification";
import { PasswordField } from "@/components/PasswordField";
import {
  applyMotionLevel,
  FEED_DENSITY_KEY,
  MOTION_LEVEL_KEY,
  normalizeMotionLevel,
  type FeedDensity,
  type MotionLevel,
} from "@/lib/ui-preferences";

export default function SettingsPage() {
  const router = useRouter();
  const { session, profile, loading } = useSession();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  /** Préférence de réception des médias en messages privés. */
  const [dmMediaOverride, setDmMediaOverride] = useState<boolean | null>(null);
  const [dmMediaBusy, setDmMediaBusy] = useState(false);
  const [dmMediaMessage, setDmMediaMessage] = useState("");
  const [dmMediaError, setDmMediaError] = useState("");
  /** Permission d'afficher des bannières sur cet appareil. */
  const [notifyState, setNotifyState] = useState<ReturnType<typeof notificationState>>("default");
  const [notifyBusy, setNotifyBusy] = useState(false);
  /** Abonnement push : la seule voie pour être prévenu écran verrouillé. */
  const [pushState, setPushState] = useState<PushState | "loading">("loading");
  const [pushBusy, setPushBusy] = useState(false);
  /** Retour du test d'envoi : ce qui a été remis, ce qui a manqué. */
  const [pushTest, setPushTest] = useState<{ busy: boolean; message: string; failed: boolean }>({
    busy: false,
    message: "",
    failed: false,
  });
  /** Demandes de conformité déjà déposées, pour ne pas en empiler deux. */
  const [compliance, setCompliance] = useState<
    { id: string; kind: "export" | "deletion"; status: "pending" | "in_progress" | "done" | "refused"; created_at: string }[] | null
  >(null);
  const [deletionAsk, setDeletionAsk] = useState(false);
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionNotice, setDeletionNotice] = useState("");
  const [deletionError, setDeletionError] = useState("");

  useEffect(() => {
    // Les deux lectures sont faites dans le callback asynchrone : la
    // permission et l'abonnement ne sont pas des états React à recalculer
    // pendant le rendu, et un `setState` synchrone dans un effet provoque
    // un second rendu inutile au montage.
    void currentPushState().then((push) => {
      setPushState(push);
      setNotifyState(notificationState());
    });
  }, []);

  useEffect(() => {
    // En démonstration il n’y a pas de session serveur : la route répondrait
    // 401 et l’écran afficherait une erreur qui n’existe pas pour l’utilisateur.
    if (!profile?.id || usingDemoData()) return;
    let alive = true;
    fetch("/api/compliance", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as {
          requests?: typeof compliance;
          error?: string;
        };
        if (!response.ok) throw new Error(payload.error ?? "Demandes indisponibles.");
        if (alive) setCompliance(payload.requests ?? []);
      })
      .catch((error: unknown) => {
        if (alive) {
          setDeletionError(
            error instanceof Error ? error.message : "Demandes indisponibles.",
          );
        }
      });
    return () => {
      alive = false;
    };
  }, [profile?.id]);

  const deletionRequest = (compliance ?? []).find(
    (request) =>
      request.kind === "deletion" &&
      (request.status === "pending" || request.status === "in_progress"),
  );

  async function requestDeletion() {
    setDeletionBusy(true);
    setDeletionError("");
    try {
      const response = await fetch("/api/compliance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "deletion",
          note: "Demande déposée depuis les paramètres.",
        }),
      });
      const payload = (await response.json()) as { id?: string; error?: string };
      if (response.status === 409) {
        setDeletionNotice(payload.error ?? "Une demande est déjà en cours.");
        setDeletionAsk(false);
        return;
      }
      if (!response.ok) {
        setDeletionError(payload.error ?? "Demande refusée.");
        return;
      }
      setDeletionNotice(
        "Demande enregistrée. L’équipe la vérifie puis supprime le compte ; tu peux encore demander son annulation depuis l’aide tant qu’elle est en attente.",
      );
      setDeletionAsk(false);
      setCompliance((current) => [
        ...(current ?? []),
        {
          id: payload.id ?? "nouvelle",
          kind: "deletion",
          status: "pending",
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {
      setDeletionError("Réseau indisponible : la demande n’est pas partie.");
    } finally {
      setDeletionBusy(false);
    }
  }

  async function enableNotifications() {
    setNotifyBusy(true);
    // Le geste qui suit la demande est aussi celui qui débloque le son.
    unlockAudio();
    const next = await requestNotifications();
    setNotifyState(next === "unsupported" ? "unsupported" : next);
    setNotifyBusy(false);
    if (next === "granted") {
      setPushBusy(true);
      setPushState(await subscribeToPush());
      setPushBusy(false);
    }
  }

  async function togglePush() {
    setPushBusy(true);
    setPushState(pushState === "on" ? await unsubscribeFromPush() : await subscribeToPush());
    setPushBusy(false);
  }

  /**
   * Test réel : le serveur pousse à cet appareil, comme pour un message.
   *
   * C'est le seul moyen de distinguer « abonnement enregistré » de
   * « bannière qui arrive vraiment ». Le message le dit sans promettre
   * plus que ce que la route confirme.
   */
  async function sendTestPush() {
    setPushTest({ busy: true, message: "", failed: false });
    try {
      const response = await fetch("/api/push/test", { method: "POST" });
      const data = (await response.json()) as {
        ok?: boolean;
        devices?: number;
        reason?: string;
        error?: string;
      };
      if (response.ok && data.ok) {
        setPushTest({
          busy: false,
          failed: false,
          message: `Notification envoyée à ${data.devices ?? 1} appareil${(data.devices ?? 1) > 1 ? "s" : ""}. Verrouille l'écran pour la voir arriver.`,
        });
      } else if (data.reason === "aucun_appareil") {
        setPushTest({
          busy: false,
          failed: true,
          message: "Aucun appareil abonné pour ce compte : active d'abord l'alerte écran verrouillé.",
        });
      } else {
        setPushTest({
          busy: false,
          failed: true,
          message: data.error === "session requise"
            ? "Session expirée : reconnecte-toi pour tester."
            : "Le serveur n'a pas pu envoyer le test.",
        });
      }
    } catch {
      setPushTest({ busy: false, failed: true, message: "Réseau indisponible : test non envoyé." });
    }
  }

  // `null` tant que rien n'a été touché : la valeur vient du profil, et
  // un état séparé éviterait deux sources de vérité qui divergent.
  const dmMedia = dmMediaOverride ?? profile?.dm_media ?? true;

  async function saveDmMedia(enabled: boolean) {
    const previous = dmMedia;
    // Le choix s'affiche tout de suite : attendre la réponse pour bouger la
    // case donne l'impression que le clic n'a pas été pris en compte.
    setDmMediaOverride(enabled);
    setDmMediaBusy(true);
    setDmMediaMessage("");
    setDmMediaError("");
    try {
      const { error } = await api
        .from("users")
        .update({ dm_media: enabled })
        .eq("id", profile?.id ?? "");
      if (error) {
        setDmMediaOverride(previous);
        setDmMediaError(error.message);
        return;
      }
      setDmMediaMessage(
        enabled
          ? "Les photos et vidéos sont acceptées dans vos messages."
          : "Les photos et vidéos ne seront plus acceptées dans vos messages.",
      );
    } catch (error) {
      setDmMediaOverride(previous);
      setDmMediaError(
        error instanceof Error
          ? `Enregistrement impossible : ${error.message}`
          : "Enregistrement impossible.",
      );
    } finally {
      setDmMediaBusy(false);
    }
  }
  const [feedDensity, setFeedDensity] = useState<FeedDensity>("comfortable");
  const [motionLevel, setMotionLevel] = useState<MotionLevel>("standard");
  /** Le thème d'apparence — appliqué et mémorisé par `useTheme`. */
  const [theme, setTheme] = useTheme();
  const [themeMessage, setThemeMessage] = useState("");
  const [appearanceMessage, setAppearanceMessage] = useState("");
  const [appearanceError, setAppearanceError] = useState("");
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    try {
      const savedDensity = localStorage.getItem(FEED_DENSITY_KEY);
      const savedLevel = normalizeMotionLevel(localStorage.getItem(MOTION_LEVEL_KEY));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferences are read after hydration
      setFeedDensity(savedDensity === "compact" ? "compact" : "comfortable");
      setMotionLevel(savedLevel);
      applyMotionLevel(savedLevel);
    } catch (error) {
      setAppearanceError(
        error instanceof Error ? `Préférences locales indisponibles : ${error.message}` : "Préférences locales indisponibles.",
      );
    }
  }, []);

  useEffect(() => {
    if (!loading && !session) {
      router.replace("/login");
    }
  }, [loading, session, router]);

  function saveTheme(id: ThemeId) {
    setTheme(id);
    setThemeMessage("Thème appliqué et enregistré sur cet appareil.");
  }

  function saveDensity(next: FeedDensity) {
    setFeedDensity(next);
    try {
      localStorage.setItem(FEED_DENSITY_KEY, next);
      setAppearanceMessage("Densité enregistrée sur cet appareil.");
      setAppearanceError("");
    } catch (error) {
      setAppearanceError(
        error instanceof Error ? `Densité non enregistrée : ${error.message}` : "Densité non enregistrée.",
      );
    }
  }

  function saveMotionLevel(level: MotionLevel) {
    setMotionLevel(level);
    const saved = applyMotionLevel(level);
    setAppearanceMessage(
      saved
        ? "Préférence de mouvement enregistrée sur cet appareil."
        : "Préférence active pour cette session ; le stockage local est bloqué.",
    );
    setAppearanceError("");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg("");
    setPwErr("");
    if (pw.length < 6) {
      setPwErr("Mot de passe trop court (6 caractères minimum).");
      return;
    }
    if (pw !== pw2) {
      setPwErr("Les mots de passe ne correspondent pas.");
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await api.auth.updateUser({ password: pw });
      if (error) {
        setPwErr(error.message);
        setPwBusy(false);
        return;
      }
      setPw("");
      setPw2("");
      setPwMsg("Mot de passe mis à jour avec succès.");
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : "Erreur inconnue");
    }
    setPwBusy(false);
  }

  async function signOut() {
    setSignOutError("");
    try {
      const { error } = await api.auth.signOut();
      if (error) {
        setSignOutError(`Déconnexion impossible : ${error.message}`);
        return;
      }
      router.replace("/login");
    } catch (error) {
      setSignOutError(
        error instanceof Error ? `Déconnexion impossible : ${error.message}` : "Déconnexion impossible.",
      );
    }
  }

  if (loading) {
    return (
      <main className="mo-rise flex min-h-dvh items-center justify-center px-5">
        {/* Le logo en boucle porte la scène : aucun « Chargement… »
            sous l'œil, l'information reste au lecteur d'écran. */}
        <Loading label="Chargement des réglages" />
      </main>
    );
  }

  if (!session) return null;

  return (
    <AppShell title="Paramètres" path="~/settings">
      <div className="mo-rise mx-auto w-full max-w-[760px] px-5 py-8 sm:py-10">
        <p className="label prompt-label text-signal">Compte</p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl">
          Paramètres
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-chalk-2">
          Gère ton compte, ta sécurité et tes préférences.
        </p>

        <div className="mt-8 space-y-6">
          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="profile" size={18} strokeWidth={2} />
              Informations du compte
            </h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-chalk-4">Email</dt>
                <dd className="mt-0.5 text-chalk">{session.user.email}</dd>
              </div>
              <div>
                <dt className="text-chalk-4">Pseudo</dt>
                <dd className="mt-0.5 text-chalk">{profile?.pseudo ?? "—"}</dd>
              </div>
              {/* La vérification n'est plus un simple Oui/Non : elle a un
                  état (demande en cours, refusée) et un endroit où on la
                  demande. La case affiche l'état et mène au flux. */}
              <div>
                <dt className="text-chalk-4">Vérification</dt>
                <dd className="mt-0.5 text-chalk">
                  {VERIFY_STATUS_LABEL[asVerificationStatus(profile?.verification_status)]}
                  {" · "}
                  <Link
                    href="/profile?tab=settings"
                    className="inline-flex min-h-(--h-tap) items-center font-bold text-signal hover:underline"
                  >
                    gérer →
                  </Link>
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="lock" size={18} strokeWidth={2} />
              Sécurité
            </h2>
            <p className="mt-2 text-13 text-chalk-3">
              Blocages, sourdines, mots masqués et sanctions se règlent dans{" "}
              <Link href="/settings/protection" className="font-bold text-signal hover:underline">
                Protection
              </Link>
              .
            </p>
            <form onSubmit={changePassword} className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-1">
                <PasswordField
                  label="Nouveau mot de passe"
                  value={pw}
                  onChange={setPw}
                />
              </div>
              <div className="sm:col-span-1">
                <PasswordField
                  label="Confirmer"
                  value={pw2}
                  onChange={setPw2}
                  error={pw2.length > 0 && pw2 !== pw ? "Les deux saisies diffèrent." : null}
                  showCriteria={false}
                  hint="Le même mot de passe, une seconde fois."
                />
              </div>
              <div className="sm:col-span-2">
                {pwErr && <p className="text-xs text-warn">{pwErr}</p>}
                {pwMsg && <p className="text-xs text-ok">{pwMsg}</p>}
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="lift-press mt-1 flex h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-signal bg-signal px-5 text-13 font-bold text-void shadow-sh-2 disabled:opacity-60"
                >
                  {pwBusy ? "Enregistrement…" : "Changer le mot de passe"}
                </button>
              </div>
            </form>
          </section>

          <AppearanceSettings
            theme={theme}
            onTheme={saveTheme}
            themeMessage={themeMessage}
            feedDensity={feedDensity}
            onDensity={saveDensity}
            motionLevel={motionLevel}
            onMotionLevel={saveMotionLevel}
            motionMessage={appearanceMessage}
            motionError={appearanceError}
          />

          <PwaInstallSection />

          <ApiTokens />

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="notifications" size={18} strokeWidth={2} />
              Notifications
            </h2>
            <p className="mt-2 text-13 leading-relaxed text-chalk-2">
              Les alertes disponibles apparaissent dans le centre intégré. La section ci-dessous
              gère les alertes écran verrouillé ; leur disponibilité dépend des clés VAPID du
              serveur.
            </p>
            <Link
              href="/notifications"
              className="mt-3 inline-flex min-h-(--h-tap) items-center gap-2
                font-semibold text-signal hover:underline"
            >
              Ouvrir le centre de notifications
              <Icon name="chevron-right" size={14} />
            </Link>
          </section>

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="messages" size={18} strokeWidth={2} />
              Messages
            </h2>
            <p className="mt-2 text-13 leading-relaxed text-chalk-2">
              Choisissez ce que vous acceptez de recevoir en conversation privée.
            </p>
            <label className="mt-4 flex min-h-(--h-tap) items-center justify-between gap-4 border-t border-line-2 pt-4">
              <span>
                <span className="block text-13 font-semibold text-chalk">
                  Accepter les photos et vidéos
                </span>
                <span className="mt-1 block text-12 text-chalk-4">
                  Quand c&apos;est désactivé, vos contacts ne peuvent plus vous en envoyer en privé.
                  Le texte reste possible.
                </span>
              </span>
              <input
                type="checkbox"
                checked={dmMedia}
                disabled={dmMediaBusy || !profile}
                onChange={(event) => void saveDmMedia(event.target.checked)}
                className="size-5 shrink-0 accent-(--color-signal) disabled:opacity-50"
              />
            </label>
            {(dmMediaMessage || dmMediaError) && (
              <p
                role={dmMediaError ? "alert" : "status"}
                className={`mt-3 text-12 ${dmMediaError ? "text-warn" : "text-ok"}`}
              >
                {dmMediaError || dmMediaMessage}
              </p>
            )}
          </section>

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="notifications" size={18} strokeWidth={2} />
              Alertes sur cet appareil
            </h2>
            <p className="mt-2 text-13 leading-relaxed text-chalk-2">
              Le son, la bannière et le chiffre sur l&apos;icône signalent un message reçu
              pendant que DevNet est ouvert. Sur iPhone, la bannière demande d&apos;abord
              l&apos;application ajoutée à l&apos;écran d&apos;accueil.
            </p>

            {notifyState === "granted" ? (
              <div className="mt-4 space-y-3">
                <p className="flex items-center gap-2 text-13 font-semibold text-ok">
                  <Icon name="check" size={14} strokeWidth={2.4} />
                  Bannières activées sur cet appareil
                </p>
                {pushState === "loading" ? (
                  <p className="text-13 text-chalk-4">Vérification des alertes à distance…</p>
                ) : pushState === "on" ? (
                  <>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-13 text-chalk-3">
                      Alertes écran verrouillé actives sur cet appareil.
                    </p>
                    <button
                      type="button"
                      onClick={() => void sendTestPush()}
                      disabled={pushTest.busy}
                      className="lift-press flex h-(--h-tap) items-center justify-center
                        rounded-(--radius-input) border border-line-3 bg-surface px-4
                        text-13 font-bold text-chalk hover:border-signal disabled:opacity-60"
                    >
                      {pushTest.busy ? "Envoi…" : "Envoyer un test"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePush()}
                      disabled={pushBusy}
                      className="lift-press flex h-(--h-tap) items-center justify-center
                        rounded-(--radius-input) border border-line-3 bg-surface px-4
                        text-13 font-bold text-chalk hover:border-signal disabled:opacity-60"
                    >
                      {pushBusy ? "Mise à jour…" : "Désactiver à distance"}
                    </button>
                  </div>
                  {pushTest.message && (
                    <p
                      role={pushTest.failed ? "alert" : "status"}
                      className={`text-12 ${pushTest.failed ? "text-warn" : "text-ok"}`}
                    >
                      {pushTest.message}
                    </p>
                  )}
                  </>
                ) : pushState === "off" ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-13 text-chalk-3">
                      Pour être prévenu écran verrouillé, active l&apos;alerte à distance.
                    </p>
                    <button
                      type="button"
                      onClick={() => void togglePush()}
                      disabled={pushBusy}
                      className="lift-press flex h-(--h-tap) items-center justify-center
                        rounded-(--radius-input) border border-signal bg-signal px-4
                        text-13 font-bold text-void shadow-sh-2 disabled:opacity-60"
                    >
                      {pushBusy ? "Activation…" : "Activer écran verrouillé"}
                    </button>
                  </div>
                ) : pushState === "unsupported" ? (
                  <p className="text-13 text-chalk-4">
                    Les alertes écran verrouillé ne sont pas disponibles (clés VAPID absentes ou appareil non compatible). Les bannières et le son fonctionnent tant que DevNet est ouvert.
                  </p>
                ) : pushState === "denied" ? (
                  <p className="text-13 text-warn">
                    Les bannières sont refusées : l&apos;alerte écran verrouillé ne peut pas s&apos;activer.
                  </p>
                ) : (
                  <p className="text-13 text-warn">
                    L&apos;activation à distance a échoué. Réessaie depuis l&apos;application installée.
                  </p>
                )}
              </div>
            ) : notifyState === "denied" ? (
              <p className="mt-4 text-13 text-warn">
                Refusées dans le navigateur. Il faut les réactiver dans ses réglages —
                l&apos;application ne peut pas redemander.
              </p>
            ) : notifyState === "unsupported" ? (
              <p className="mt-4 text-13 text-chalk-4">
                Cet appareil ne prend pas en charge les bannières.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void enableNotifications()}
                disabled={notifyBusy}
                className="lift-press mt-4 flex h-(--h-tap) items-center justify-center
                  rounded-(--radius-input) border border-signal bg-signal px-5
                  text-13 font-bold text-void shadow-sh-2 disabled:opacity-60"
              >
                {notifyBusy ? "Demande…" : "Activer les alertes"}
              </button>
            )}
          </section>

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="flag" size={18} strokeWidth={2} />
              Qualité et retours
            </h2>
            <p className="mt-2 text-13 leading-relaxed text-chalk-2">
              Un bug, une idée, une question : le retour est conservé sur cet
              appareil puis envoyé, même si le réseau tombe. La console
              développeur rassemble les gestes mesurés, les erreurs et les
              frictions pour décider quoi corriger.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/settings/retours"
                className="lift-press inline-flex h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-signal bg-signal px-4 text-13 font-bold text-void shadow-sh-2"
              >
                Signaler un bug ou une idée
              </Link>
              <Link
                href="/settings/developpeur"
                className="lift-press inline-flex h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-line-3 bg-surface px-4 text-13 font-bold text-chalk hover:border-signal"
              >
                Console développeur
              </Link>
            </div>
            <p className="mt-2 text-12 text-chalk-4">
              La mesure d&apos;audience se règle dans la bannière cookies ;
              sans elle, aucun geste n&apos;est conservé.
            </p>
          </section>

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="link" size={18} strokeWidth={2} />
              Liens utiles
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-13 font-bold text-chalk-3">
              <Link href="/aide" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk">Aide</Link>
              <Link href="/confidentialite" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk">Confidentialité</Link>
              <Link href="/cgu" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk">CGU</Link>
              <Link href="/a-propos" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk">À propos</Link>
              <Link href="/setup" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk">Diagnostic</Link>
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-warn/40 bg-surface p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="flag" size={18} strokeWidth={2} />
              Suppression du compte
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-chalk-2">
              La suppression n’est pas instantanée : dépose une demande, l’équipe la vérifie
              puis supprime le compte. Tant qu’elle est en attente, tu peux demander son
              annulation depuis l’aide.
            </p>
            {usingDemoData() ? (
              <p className="mt-3 rounded-(--radius-input) border border-line-2 bg-surface-2 px-3.5 py-2.5 text-13 text-chalk-3">
                Mode démonstration : aucune demande réelle ne peut être déposée.
              </p>
            ) : deletionRequest ? (
              <p className="mt-3 rounded-(--radius-input) border border-warn/40 bg-warn/8 px-3.5 py-2.5 text-13 text-chalk-2">
                Demande enregistrée le{" "}
                {new Date(deletionRequest.created_at).toLocaleDateString("fr-FR")} ·{" "}
                {deletionRequest.status === "in_progress" ? "en cours de traitement" : "en attente"}
              </p>
            ) : deletionAsk ? (
              <div className="mt-3 rounded-(--radius-input) border border-danger/50 bg-danger/8 p-3.5">
                <p className="text-13 font-bold text-danger">Confirmer la demande ?</p>
                <p className="mt-1 text-12 leading-relaxed text-chalk-2">
                  Elle ne supprime rien immédiatement. Elle ouvre un dossier que l’équipe
                  traitera après vérification.
                </p>
                {deletionError && <p role="alert" className="mt-2 text-12 text-danger">{deletionError}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void requestDeletion()}
                    disabled={deletionBusy}
                    className="lift-press flex h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-danger bg-danger px-4 text-13 font-bold text-void disabled:opacity-60"
                  >
                    {deletionBusy ? "Envoi…" : "Oui, déposer la demande"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDeletionAsk(false); setDeletionError(""); }}
                    disabled={deletionBusy}
                    className="flex h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-line-3 px-4 text-13 font-bold text-chalk-2"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setDeletionAsk(true); setDeletionNotice(""); setDeletionError(""); }}
                className="mt-3 inline-flex min-h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-warn/60 px-4 text-13 font-bold text-warn hover:border-warn"
              >
                Demander la suppression du compte
              </button>
            )}
            {deletionNotice && (
              <p role="status" className="mt-3 text-13 leading-relaxed text-chalk-2">{deletionNotice}</p>
            )}
            {deletionError && !deletionAsk && (
              <p role="alert" className="mt-3 text-12 text-danger">{deletionError}</p>
            )}
            <Link href="/aide" className="mt-3 inline-flex min-h-(--h-tap) items-center font-semibold text-signal hover:underline">
              Consulter l&apos;aide
            </Link>
          </section>

          <div className="flex justify-end">
            {signOutError && <p role="alert" className="mr-auto self-center text-12 text-warn">{signOutError}</p>}
            <button
              type="button"
              onClick={signOut}
              className="lift-press flex h-(--h-tap) items-center justify-center rounded-(--radius-input) border border-line-3 bg-surface px-5 text-13 font-bold text-chalk hover:border-signal"
            >
              Se déconnecter
            </button>
          </div>
        </div>
      </div>

    </AppShell>
  );
}
