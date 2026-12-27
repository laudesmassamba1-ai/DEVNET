"use client";

import dynamic from "next/dynamic";
import { useListening } from "@/lib/live-on";

const Card = dynamic(() => import("@/components/live/LiveDockCard").then((file) => file.LiveDockCard), { ssr: false });

/** Le lecteur réduit ne se charge que si l'on écoute un direct. */
export function LiveDock() {
  return useListening() ? <Card /> : null;
}
