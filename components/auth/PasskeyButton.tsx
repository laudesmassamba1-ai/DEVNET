"use client";

import { useState, useSyncExternalStore } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { passkeysHere, signInWithPasskey } from "@/lib/passkey";

const never = () => () => undefined;

/** Entrer sans mot de passe. Absent là où l'appareil ne connaît pas les clés d'accès. */
export function PasskeyButton({ onDone, onError }: { onDone: () => void; onError: (message: string) => void }) {
  const here = useSyncExternalStore(never, passkeysHere, () => false);
  const [busy, setBusy] = useState(false);
  if (!here) return null;
  return (
    <button
      type="button"
      className="ev-b mt-3 w-full"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        onError("");
        const res = await signInWithPasskey();
        setBusy(false);
        if (res.ok) onDone();
        else if (res.error) onError(res.error);
      }}
    >
      <FxIcon name="key" size={18} /> {busy ? "Regarde ton appareil…" : "Utiliser une clé d’accès"}
    </button>
  );
}
