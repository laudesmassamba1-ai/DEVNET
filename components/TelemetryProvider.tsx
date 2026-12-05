"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { startTelemetry, trackScreen } from "@/lib/telemetry";

/**
 * Branche le collecteur sur la navigation.
 *
 * Le fournisseur ne rend rien : il démarre les écouteurs une fois et
 * signale chaque changement d'écran. Le garde de consentement est dans
 * `lib/telemetry` — ici, aucun test à oublier.
 */
export function TelemetryProvider() {
  const pathname = usePathname();

  useEffect(() => startTelemetry(), []);

  useEffect(() => {
    if (pathname) trackScreen(pathname);
  }, [pathname]);

  return null;
}
