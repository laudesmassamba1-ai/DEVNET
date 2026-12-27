"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { haptic } from "@/lib/haptics";
import type { DayProgress, Shift180Day } from "@/lib/shift180/course";

/** Cocher, valider, revenir en arrière : les mêmes gestes partout où un jour s'affiche. */
export function useDay(day: Shift180Day | null, row: DayProgress | undefined, save: (row: DayProgress) => Promise<boolean>) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const checks = row?.checks ?? [];

  async function put(next: Omit<DayProgress, "day_number">) {
    if (day && !(await save({ day_number: day.dayNumber, ...next }))) toast("Pas enregistré, vérifie ta connexion", "err");
  }
  async function set(done_at: string | null) {
    setBusy(true);
    await put({ checks, done_at });
    setBusy(false);
  }
  return {
    busy,
    checks,
    check(position: number, on: boolean) {
      haptic("light");
      void put({ checks: [...checks.filter((one) => one !== position), ...(on ? [position] : [])].sort((a, b) => a - b), done_at: null });
    },
    finish() {
      haptic("medium");
      return set(new Date().toISOString());
    },
    undo: () => set(null),
  };
}
