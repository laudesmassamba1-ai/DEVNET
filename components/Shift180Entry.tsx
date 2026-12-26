"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { isDemoMode } from "@/lib/backend";

/** L'entrée vers Shift180 dans les réglages, seulement si elle est ouverte. */
export function Shift180Entry() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isDemoMode()) return;
    let alive = true;
    void fetch("/api/enflesh/status", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { available?: boolean } | null) => {
        if (alive) setOpen(body?.available === true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!open) return null;
  return (
    <section className="rcard">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
        <FxIcon name="flame" size={18} />
        Shift180
      </h2>
      <p className="mt-2 text-13 text-chalk-3">
        Relie ton compte pour voir tes 180 jours ici.{" "}
        <Link href="/shift180" className="font-bold text-signal hover:underline">Ouvrir</Link>
      </p>
    </section>
  );
}
