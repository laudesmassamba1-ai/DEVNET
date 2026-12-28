"use client";

import { Board } from "@/components/annonces/Board";
import { AppShell } from "@/components/AppShell";
import { useSession } from "@/hooks/useSession";

/** Offres, hackathons, rendez-vous et projets qui recrutent. */
export default function AnnoncesPage() {
  const { profile } = useSession();
  return (
    <AppShell title="Annonces">
      <Board me={profile?.id ?? null} />
    </AppShell>
  );
}
