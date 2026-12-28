"use client";

import { useCallback, useEffect, useState } from "react";
import { echoDay, fetchCatalog, fetchMine, followMonth, leaveMonth, saveChapter, saveDay, savePass, syncQuietly, type Catalog, type Mine } from "@/lib/shift180/client";
import type { DayProgress } from "@/lib/shift180/course";
import { cachedQuery, invalidateCache } from "@/lib/queryCache";

type State = { catalog: Catalog | null; mine: Mine | null; failed: boolean };

/** Prévient les autres vues ouvertes (panneau, profil) qu'on a avancé. */
const CHANGED = "devnet:shift180-changed";

/**
 * Le catalogue et mon avancement. Chaque geste s'affiche tout de suite, puis
 * s'écrit ; s'il échoue, l'écran revient à ce qui est vraiment enregistré.
 */
const KEY = "shift180Mine";
/* La carte, le panneau et la page demandent la même chose au même moment :
   une seule lecture part, les autres l'attendent. */
const readMine = (me: string) => cachedQuery(KEY, [me], () => fetchMine(me), 20_000);

export function useShift180(me: string | null) {
  const [state, setState] = useState<State>({ catalog: null, mine: null, failed: false });

  const load = useCallback(async () => {
    if (!me) return;
    invalidateCache(KEY);
    const [catalog, mine] = await Promise.all([fetchCatalog(), readMine(me)]);
    setState({ catalog, mine, failed: mine === null });
  }, [me]);

  useEffect(() => {
    let alive = true;
    if (!me) return;
    void Promise.all([fetchCatalog(), readMine(me)]).then(([catalog, mine]) => {
      if (alive) setState({ catalog, mine, failed: mine === null });
      /* Compte relié : ce qui a avancé là-bas arrive ici sans rien demander. */
      if (mine?.linked) void syncQuietly().then((brought) => brought > 0 && window.dispatchEvent(new Event(CHANGED)));
    });
    const again = () => void load();
    window.addEventListener(CHANGED, again);
    return () => {
      alive = false;
      window.removeEventListener(CHANGED, again);
    };
  }, [me, load]);

  const write = useCallback(
    async (next: (mine: Mine) => Mine, save: () => Promise<boolean>, tell: boolean) => {
      setState((now) => (now.mine ? { ...now, mine: next(now.mine) } : now));
      const ok = await save();
      invalidateCache(KEY);
      if (!ok) await load();
      else if (tell) window.dispatchEvent(new Event(CHANGED));
      return ok;
    },
    [load],
  );

  const follow = (month: number) =>
    write((mine) => ({ ...mine, months: [...new Set([...mine.months, month])].sort((a, b) => a - b) }), () => followMonth(me!, month), true);
  const leave = (month: number) =>
    write((mine) => ({ ...mine, months: mine.months.filter((m) => m !== month) }), () => leaveMonth(me!, month), true);
  const save = (row: DayProgress) =>
    write(
      (mine) => ({ ...mine, progress: [...mine.progress.filter((r) => r.day_number !== row.day_number), row] }),
      async () => {
        const before = state.mine?.progress.find((r) => r.day_number === row.day_number)?.done_at ?? null;
        const ok = await saveDay(me!, row);
        if (ok && state.mine?.linked && Boolean(before) !== Boolean(row.done_at)) echoDay(row.day_number, Boolean(row.done_at));
        return ok;
      },
      row.done_at !== null,
    );

  const read = (chapter: number, done: boolean) =>
    write((mine) => ({ ...mine, chapters: done ? [...new Set([...mine.chapters, chapter])] : mine.chapters.filter((n) => n !== chapter) }), () => saveChapter(me!, chapter, done), false);

  const pass = (day: number, code: string) => write((mine) => ({ ...mine, passed: [...new Set([...mine.passed, day])] }), () => savePass(me!, day, code), false);

  return { ...state, load, follow, leave, save, read, pass };
}
