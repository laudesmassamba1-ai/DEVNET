"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, usingDemoData } from "@/lib/api/client";
import { AppShell } from "@/components/AppShell";
import { AccountSecurity } from "@/components/settings/AccountSecurity";
import { ApiTokens } from "@/components/settings/ApiTokens";
import { NotificationPrefs } from "@/components/settings/NotificationPrefs";
import { PwaInstallSection } from "@/components/settings/PwaInstallSection";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { SenseSettings } from "@/components/settings/SenseSettings";
import { useSession } from "@/hooks/useSession";
import { useMode } from "@/hooks/useMode";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Section, SectionLink } from "@/components/Section";
import { Loading } from "@/components/Avatar";
import {
  currentPushState,
  notificationState,
  requestNotifications,
  subscribeToPush,
  unsubscribeFromPush,
  type PushState,
} from "@/lib/device-notify";
import { unlockAudio } from "@/lib/sounds";
import { asVerificationStatus, VERIFY_STATUS_LABEL } from "@/lib/verification";
import { PasswordField } from "@/components/PasswordField";
import {
  applyMotionLevel,
  MOTION_LEVEL_KEY,
  normalizeMotionLevel,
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
          ? "Les photos et vidéos sont acceptées dans tes messages."
          : "Les photos et vidéos ne seront plus acceptées dans tes messages.",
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
  const [motionLevel, setMotionLevel] = useState<MotionLevel>("standard");
  /** Le thème d'apparence — appliquée et mémorisée par `useMode`. */
  const [mode, setMode] = useMode();
  const [appearanceMessage, setAppearanceMessage] = useState("");
  const [appearanceError, setAppearanceError] = useState("");
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    try {
      const savedLevel = normalizeMotionLevel(localStorage.getItem(MOTION_LEVEL_KEY));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferences are read after hydration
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
      <main className=" flex min-h-dvh items-center justify-center px-5">
        {/* Le logo en boucle porte la scène : aucun « Chargement… »
            sous l'œil, l'information reste au lecteur d'écran. */}
        <Loading label="Chargement des réglages" />
      </main>
    );
  }

  if (!session) return null;

  return (
    <AppShell title="Paramètres" path="~/settings">
      <div style={{ padding: "0 16px 32px" }}>
        <p className="meta" style={{ paddingBottom: 14 }}>
          Tout ce que tu peux régler sur ton compte.
        </p>

        <div style={{ display: "grid", gap: 14 }}>
          <Section icon="user" title="Compte" tone={2}>
            <dl className="dsec-kv">
              <div>
                <dt>E-mail</dt>
                <dd>{session.user.email}</dd>
              </div>
              <div>
                <dt>Pseudo</dt>
                <dd>{profile ? `@${profile.pseudo}` : "—"}</dd>
              </div>
              <div>
                <dt>Vérification</dt>
                <dd>{VERIFY_STATUS_LABEL[asVerificationStatus(profile?.verification_status)]}</dd>
              </div>
            </dl>
            <div className="dsec-rows">
              <SectionLink href="/profile?tab=settings" icon="verified" label="Gérer mon compte" hint="Vérification, type de compte, export des données" />
            </div>
          </Section>

          <Section icon="lock" title="Sécurité" tone={1}>
            <div className="dsec-rows">
              <SectionLink href="/settings/protection" icon="shield" label="Protection" hint="Qui peut t’écrire, mots refusés, comptes bloqués" />
            </div>
            <form onSubmit={changePassword} className="dsec-sub grid gap-3 sm:grid-cols-2">
              <h3 className="sm:col-span-2">Mot de passe</h3>
              <PasswordField label="Nouveau mot de passe" value={pw} onChange={setPw} />
              <PasswordField
                label="Confirmer"
                value={pw2}
                onChange={setPw2}
                error={pw2.length > 0 && pw2 !== pw ? "Les deux saisies diffèrent." : null}
                showCriteria={false}
                hint="Écris-le une deuxième fois."
              />
              <div className="sm:col-span-2">
                {pwErr && <p role="alert" className="text-13 text-warn">{pwErr}</p>}
                {pwMsg && <p role="status" className="text-13 text-ok">{pwMsg}</p>}
                <button type="submit" disabled={pwBusy} className="btn soft dsec-wide">
                  {pwBusy ? "Enregistrement…" : "Changer le mot de passe"}
                </button>
              </div>
            </form>
            {usingDemoData() ? null : <AccountSecurity />}
          </Section>

          <AppearanceSettings
            mode={mode}
            onMode={setMode}
            motionLevel={motionLevel}
            onMotionLevel={saveMotionLevel}
            motionMessage={appearanceMessage}
            motionError={appearanceError}
          />

          <Section
            id="autorisations"
            icon="bell"
            title="Notifications"
            tone={3}
            lead="Appels, messages et activité. Sur iPhone, DevNet doit d’abord être sur l’écran d’accueil."
          >
            {notifyState === "granted" ? (
              <div className="mt-4 space-y-3">
                <p className="flex items-center gap-2 text-14 font-semibold text-ok">
                  <FxIcon name="check" size={18} />
                  Bannières activées sur cet appareil
                </p>
                {pushState === "loading" ? (
                  <p className="text-13 text-chalk-3">Vérification des alertes écran verrouillé…</p>
                ) : pushState === "on" ? (
                  <>
                    <p className="text-13 text-chalk-3">Les alertes arrivent aussi quand l’écran est verrouillé.</p>
                    <div className="dsec-btns">
                      <button type="button" onClick={() => void sendTestPush()} disabled={pushTest.busy} className="btn soft">
                        {pushTest.busy ? "Envoi…" : "Envoyer un test"}
                      </button>
                      <button type="button" onClick={() => void togglePush()} disabled={pushBusy} className="btn soft">
                        {pushBusy ? "Mise à jour…" : "Couper sur écran verrouillé"}
                      </button>
                    </div>
                    {pushTest.message && (
                      <p role={pushTest.failed ? "alert" : "status"} className={`text-13 ${pushTest.failed ? "text-warn" : "text-ok"}`}>
                        {pushTest.message}
                      </p>
                    )}
                  </>
                ) : pushState === "off" ? (
                  <>
                    <p className="text-13 text-chalk-3">Pour être prévenu quand l’écran est verrouillé, active aussi ces alertes.</p>
                    <button type="button" onClick={() => void togglePush()} disabled={pushBusy} className="btn pri dsec-wide">
                      {pushBusy ? "Activation…" : "Activer sur écran verrouillé"}
                    </button>
                  </>
                ) : pushState === "unsupported" ? (
                  <p className="text-13 text-chalk-3">
                    Les alertes écran verrouillé ne sont pas disponibles ici. Les bannières et le son fonctionnent tant que DevNet est ouvert.
                  </p>
                ) : pushState === "denied" ? (
                  <p className="text-13 text-warn">Les bannières sont refusées : les alertes écran verrouillé ne peuvent pas s’activer.</p>
                ) : (
                  <p className="text-13 text-warn">L’activation a échoué. Réessaie depuis l’application installée.</p>
                )}
              </div>
            ) : notifyState === "denied" ? (
              <p className="dsec-note">
                Tu les as refusées dans ce navigateur. Pour les recevoir, autorise DevNet dans les réglages du navigateur.
              </p>
            ) : notifyState === "unsupported" ? (
              <p className="dsec-note">Cet appareil ne prend pas en charge les bannières.</p>
            ) : (
              <button type="button" onClick={() => void enableNotifications()} disabled={notifyBusy} className="btn pri dsec-wide">
                {notifyBusy ? "Demande…" : "Activer les notifications"}
              </button>
            )}
            {profile && !usingDemoData() ? <NotificationPrefs me={profile.id} /> : null}
            <SenseSettings />
            <div className="dsec-rows">
              <SectionLink href="/notifications" icon="inbox" label="Centre de notifications" hint="Tout ce que tu as reçu" />
            </div>
          </Section>

          <Section icon="msg" title="Messages" tone={6}>
            <label className="dsec-row" style={{ borderBottom: 0, paddingBottom: 0 }}>
              <span>
                <b>Accepter les photos et vidéos</b>
                <small>Sinon, tes contacts ne peuvent t’envoyer que du texte en privé.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={dmMedia}
                disabled={dmMediaBusy || !profile}
                onChange={(event) => void saveDmMedia(event.target.checked)}
                className="dsec-sw"
              />
            </label>
            {(dmMediaMessage || dmMediaError) && (
              <p role={dmMediaError ? "alert" : "status"} className={`mt-3 text-13 ${dmMediaError ? "text-warn" : "text-ok"}`}>
                {dmMediaError || dmMediaMessage}
              </p>
            )}
          </Section>

          <PwaInstallSection />

          <ApiTokens />

          <Section icon="help" title="Aide et retours" tone={5}>
            <div className="dsec-rows">
              <SectionLink href="/settings/retours" icon="bulb" label="Signaler un bug ou une idée" hint="Gardé sur l’appareil et envoyé même après une coupure" />
              <SectionLink href="/aide" icon="book" label="Aide" />
              <SectionLink href="/confidentialite" icon="shield" label="Confidentialité" />
              <SectionLink href="/cgu" icon="file" label="Conditions d’utilisation" />
              <SectionLink href="/a-propos" icon="info" label="À propos" />
              <SectionLink href="/settings/developpeur" icon="code" label="Console développeur" hint="Gestes mesurés, erreurs et lenteurs de cet appareil" />
              <SectionLink href="/setup" icon="zap" label="Diagnostic" hint="Voir si les services fonctionnent" />
            </div>
          </Section>

          <Section
            icon="trash"
            title="Supprimer mon compte"
            tone={3}
            danger
            lead="L’équipe vérifie ta demande avant de supprimer le compte. Tu peux l’annuler depuis l’aide tant qu’elle n’est pas traitée."
          >
            {usingDemoData() ? (
              <p className="dsec-note">Mode démonstration : aucune demande réelle ne peut être déposée.</p>
            ) : deletionRequest ? (
              <p className="dsec-note">
                Demande enregistrée le{" "}
                {new Date(deletionRequest.created_at).toLocaleDateString("fr-FR")} ·{" "}
                {deletionRequest.status === "in_progress" ? "en cours de traitement" : "en attente"}
              </p>
            ) : deletionAsk ? (
              <div className="dsec-note">
                <h3 className="text-danger">Confirmer la demande ?</h3>
                <p className="mt-1">Rien n’est supprimé tout de suite. L’équipe vérifie d’abord ta demande.</p>
                {deletionError && <p role="alert" className="mt-2 text-danger">{deletionError}</p>}
                <div className="dsec-btns">
                  <button type="button" onClick={() => void requestDeletion()} disabled={deletionBusy} className="btn sec">
                    {deletionBusy ? "Envoi…" : "Déposer la demande"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDeletionAsk(false); setDeletionError(""); }}
                    disabled={deletionBusy}
                    className="btn out"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setDeletionAsk(true); setDeletionNotice(""); setDeletionError(""); }}
                className="btn soft dsec-out mt-4"
              >
                Demander la suppression
              </button>
            )}
            {deletionNotice && <p role="status" className="mt-3 text-14 text-chalk-2">{deletionNotice}</p>}
            {deletionError && !deletionAsk && <p role="alert" className="mt-3 text-13 text-danger">{deletionError}</p>}
          </Section>

          {signOutError && <p role="alert" className="text-13 text-warn">{signOutError}</p>}
          <button type="button" onClick={signOut} className="btn soft dsec-out">
            <FxIcon name="logout" size={18} />
            Se déconnecter
          </button>
        </div>
      </div>

    </AppShell>
  );
}
