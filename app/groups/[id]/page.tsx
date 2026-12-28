"use client";

import { use, Suspense } from "react";
import { Salon } from "@/components/groups/salon/Salon";

/** L'adresse porte le canal ouvert : elle ne se lit que dans le navigateur. */
export default function SalonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Suspense fallback={null}><Salon key={id} id={id} /></Suspense>;
}
