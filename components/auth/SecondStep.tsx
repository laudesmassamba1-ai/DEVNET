"use client";

import { useState } from "react";
import { focusIn } from "@/lib/ui/focus";
import { post } from "@/lib/passkey";
import { adoptSession } from "@/lib/rest/client";

/** Le code de l'application, ou un code de secours. */
export function SecondStep({ onDone, onCancel }: { onDone: (next: string | null) => void; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(value: string) {
    if (busy || !value.trim()) return;
    setBusy(true);
    setError("");
    const res = await post<{ user: { id: string; email: string }; expiresAt: string; next: string | null }>("/api/auth/second-factor", { code: value });
    if (!res.data) {
      setBusy(false);
      setCode("");
      return setError(res.error ?? "Réessaie.");
    }
    adoptSession(res.data.user, res.data.expiresAt);
    onDone(res.data.next);
  }

  return (
    <form
      className="stp"
      onSubmit={(e) => {
        e.preventDefault();
        void send(code);
      }}
    >
      <label htmlFor="code">{backup ? "Code de secours" : "Code à six chiffres"}</label>
      <input
        id="code" key={String(backup)} className="cx-in" ref={focusIn} autoComplete="one-time-code" spellCheck={false}
        inputMode={backup ? "text" : "numeric"} maxLength={backup ? 12 : 7} data-code={backup ? undefined : ""}
        value={code} aria-invalid={error ? true : undefined} aria-describedby={error ? "code-erreur" : undefined}
        onChange={(e) => {
          const next = backup ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6);
          setCode(next);
          // Six chiffres suffisent : le bouton n'est là que pour qui préfère appuyer.
          if (!backup && next.length === 6) void send(next);
        }}
      />
      {error ? <p id="code-erreur" role="alert" className="stp-e">{error}</p> : null}
      <button type="submit" className="ev-cta" disabled={busy || !code.trim()}>{busy ? "Vérification…" : "Continuer"}</button>
      <div className="stp-f">
        <button type="button" onClick={() => { setBackup(!backup); setCode(""); setError(""); }}>
          {backup ? "Utiliser l’application" : "Je n’ai plus mon téléphone"}
        </button>
        <button type="button" onClick={onCancel}>Changer de compte</button>
      </div>
      {backup ? <p className="lvs-note">Ce sont les dix codes que tu as gardés en activant la double authentification. Chacun sert une fois.</p> : null}
    </form>
  );
}
