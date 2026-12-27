"use client";

import { useCallback, useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { QrCode } from "@/components/QrCode";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { deviceName } from "@/lib/device-name";
import { addPasskey, passkeysHere, post } from "@/lib/passkey";
import { slotLabel } from "@/lib/post-drafts";

type Status = {
  secondFactor: boolean;
  codesLeft: number;
  hasPassword: boolean;
  keys: { id: string; label: string; created_at: string; last_used_at: string | null }[];
  sessions: { id: string; user_agent: string | null; created_at: string; here: boolean }[];
};
type Step =
  | { kind: "password"; for: "totp" | "key" }
  | { kind: "scan"; secret: string; uri: string }
  | { kind: "code"; for: "totp-stop" | "codes" }
  | { kind: "codes"; codes: string[] };

const PATH = "/api/account/security";
const TITLE: Record<Step["kind"], string> = { password: "Confirme que c’est toi", scan: "Relie ton application", code: "Code de l’application", codes: "Codes de secours" };

/** Double authentification, clés d'accès et appareils connectés. */
export function AccountSecurity() {
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(PATH, { cache: "no-store" }).catch(() => null);
    const data = response?.ok ? ((await response.json()) as Status) : null;
    setFailed(!data);
    if (data) setStatus(data);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const go = (next: Step | null) => {
    setStep(next);
    setValue("");
    setError("");
  };

  async function begin(what: "totp" | "key", password = "") {
    setBusy(true);
    setError("");
    if (what === "key") {
      const res = await addPasskey(password, deviceName(navigator.userAgent));
      setBusy(false);
      if (res.error) return step ? setError(res.error) : toast(res.error, "err");
      go(null);
      if (res.ok) toast("Clé d’accès ajoutée");
      return void load();
    }
    const res = await post<{ secret: string; uri: string }>(PATH, { action: "totp-start", password });
    setBusy(false);
    if (!res.data) return step ? setError(res.error ?? "") : toast(res.error ?? "Réessaie", "err");
    go({ kind: "scan", ...res.data });
  }
  const start = (what: "totp" | "key") => (status?.hasPassword ? go({ kind: "password", for: what }) : void begin(what));

  async function submit() {
    if (!step || busy) return;
    if (step.kind === "password") return void begin(step.for, value);
    if (step.kind === "codes") return go(null);
    setBusy(true);
    setError("");
    const action = step.kind === "scan" ? "totp-confirm" : step.for;
    const res = await post<{ codes?: string[] }>(PATH, { action, code: value });
    setBusy(false);
    if (!res.data) return setError(res.error ?? "Réessaie.");
    void load();
    if (res.data.codes) return go({ kind: "codes", codes: res.data.codes });
    go(null);
    toast("Double authentification retirée");
  }

  async function drop(body: Record<string, unknown>, done: string) {
    const res = await post(PATH, body);
    toast(res.error ?? done, res.error ? "err" : "ok");
    void load();
  }

  if (failed) return <p className="lvs-note" role="alert">Double authentification et appareils : lecture impossible. Recharge la page.</p>;
  if (!status) return <p className="lvs-note" role="status">Chargement…</p>;
  const others = status.sessions.filter((one) => !one.here);

  return (
    <>
      <div className="dsec-sub sec">
        <h3>Double authentification</h3>
        <p className="lvs-note">
          {status.secondFactor
            ? `Active. Il te reste ${status.codesLeft} code${status.codesLeft > 1 ? "s" : ""} de secours.`
            : "Un code de ton téléphone en plus du mot de passe. Même volé, le mot de passe ne suffit plus."}
        </p>
        <div className="sec-b">
          {status.secondFactor ? (
            <>
              <button type="button" className="btn soft" onClick={() => go({ kind: "code", for: "codes" })}>Nouveaux codes de secours</button>
              <button type="button" className="btn out" onClick={() => go({ kind: "code", for: "totp-stop" })}>Désactiver</button>
            </>
          ) : (
            <button type="button" className="btn soft" disabled={busy} onClick={() => start("totp")}><FxIcon name="device" size={18} /> Activer</button>
          )}
        </div>
      </div>

      <div className="dsec-sub sec">
        <h3>Clés d’accès</h3>
        <p className="lvs-note">Entre avec ton empreinte, ton visage ou le code de ton appareil, sans mot de passe.</p>
        <ul className="sec-l">
          {status.keys.map((one) => (
            <li key={one.id}>
              <FxIcon name="key" size={19} />
              <span><b>{one.label}</b><small>{one.last_used_at ? `Utilisée ${slotLabel(one.last_used_at)}` : `Ajoutée ${slotLabel(one.created_at)}`}</small></span>
              <button type="button" className="btn out" onClick={() => void drop({ action: "key-drop", id: one.id }, "Clé retirée")}>Retirer</button>
            </li>
          ))}
        </ul>
        {passkeysHere() ? (
          <div className="sec-b"><button type="button" className="btn soft" disabled={busy} onClick={() => start("key")}><FxIcon name="plus" size={18} /> Ajouter une clé</button></div>
        ) : <p className="lvs-note">Cet appareil ne sait pas créer de clé d’accès.</p>}
      </div>

      <div className="dsec-sub sec">
        <h3>Appareils connectés</h3>
        <ul className="sec-l">
          {status.sessions.map((one) => (
            <li key={one.id}>
              <FxIcon name="device" size={19} />
              <span><b>{deviceName(one.user_agent ?? "")}</b><small>{one.here ? "Cet appareil" : `Connecté ${slotLabel(one.created_at)}`}</small></span>
              {one.here ? null : <button type="button" className="btn out" onClick={() => void drop({ action: "sessions-close", id: one.id }, "Appareil déconnecté")}>Déconnecter</button>}
            </li>
          ))}
        </ul>
        {others.length > 1 ? (
          <div className="sec-b"><button type="button" className="btn soft" onClick={() => void drop({ action: "sessions-close" }, "Les autres appareils sont déconnectés")}>Déconnecter les {others.length} autres</button></div>
        ) : null}
      </div>

      <Sheet
        open={step !== null}
        onClose={() => go(null)}
        title={step ? TITLE[step.kind] : ""}
        footer={
          <button type="button" className="ev-cta" disabled={busy || (step?.kind !== "codes" && !value)} onClick={() => void submit()}>
            {step?.kind === "codes" ? "Je les ai gardés" : busy ? "Un instant…" : "Continuer"}
          </button>
        }
      >
        <form className="stp" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {step?.kind === "scan" ? (
            <>
              <p>Dans une application comme Google Authenticator, Aegis ou 1Password, ajoute un compte et vise ce code.</p>
              <QrCode text={step.uri} label="Code à viser avec ton application" />
              <p className="lvs-note">Sur ce même téléphone ? <a href={step.uri}>Ouvre l’application</a> ou écris cette clé : <code>{step.secret.match(/.{1,4}/g)?.join(" ")}</code></p>
            </>
          ) : null}
          {step?.kind === "codes" ? (
            <>
              <p>Garde ces dix codes ailleurs que sur ton téléphone. Chacun ouvre ton compte une fois si tu le perds. Ils ne s’afficheront plus.</p>
              <ol className="sec-c">{step.codes.map((one) => <li key={one}><code>{one}</code></li>)}</ol>
              <button type="button" className="ev-b" onClick={() => void navigator.clipboard.writeText(step.codes.join("\n")).then(() => toast("Codes copiés"), () => toast("Copie impossible, recopie-les à la main", "err"))}>
                <FxIcon name="copy" size={18} /> Copier
              </button>
            </>
          ) : step ? (
            <>
              <label htmlFor="sec-champ">{step.kind === "password" ? "Ton mot de passe" : step.kind === "scan" ? "Le code affiché par l’application" : "Code à six chiffres"}</label>
              <input id="sec-champ" key={step.kind} className="cx-in" type={step.kind === "password" ? "password" : "text"}
                autoComplete={step.kind === "password" ? "current-password" : "one-time-code"}
                inputMode={step.kind === "password" || (step.kind === "code" && step.for === "totp-stop") ? "text" : "numeric"}
                value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={error ? true : undefined} />
              {step.kind === "code" && step.for === "totp-stop" ? <p className="lvs-note">Un code de secours marche aussi.</p> : null}
            </>
          ) : null}
          {error ? <p role="alert" className="stp-e">{error}</p> : null}
        </form>
      </Sheet>
    </>
  );
}
