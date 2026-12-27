"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { keepAir, leftOnAir, useHosting } from "@/lib/live-on";
import { restoreWindow } from "@/lib/live-remote";
import { fetchLive } from "@/lib/lives";
import type { LiveWithHost } from "@/lib/types";

const Panel = dynamic(() => import("@/components/live/RemotePanel").then((file) => file.RemotePanel), { ssr: false });

/** L'onglet s'est rechargé ailleurs que dans la salle : le direct attend qu'on y revienne. */
function Return() {
  const [live, setLive] = useState<LiveWithHost | null>(null);
  useEffect(() => {
    const id = leftOnAir();
    if (!id) return;
    void fetchLive(id).then((found) => (found?.state === "en_direct" ? setLive(found) : keepAir(null)));
  }, []);
  const pathname = usePathname();
  if (!live || pathname === `/live/${live.id}`) return null;
  return (
    <aside className="lr-back" role="status">
      <p><b>Ton direct ne diffuse plus.</b> La salle t&apos;attend encore.</p>
      <Link href={`/live/${live.id}`} className="lv-cta">Reprendre</Link>
    </aside>
  );
}

/** La régie de l'hôte ne se charge que s'il diffuse. */
export function LiveRemote() {
  // Montée une fois, elle reste : c'est elle qui referme la fenêtre à part.
  const on = useHosting() !== null;
  const [used, setUsed] = useState(on);
  useEffect(restoreWindow, []);
  if (on && !used) setUsed(true);
  return (
    <>
      {used ? <Panel /> : null}
      {on ? null : <Return />}
    </>
  );
}
