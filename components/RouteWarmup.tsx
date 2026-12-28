"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/hooks/useSession";
import { OFFLINE_CACHE_PURGED_EVENT } from "@/lib/offline-cache";

/**
 * Préchauffe les destinations principales après l'ouverture.
 *
 * Une navigation App Router récupère un payload RSC, pas seulement du HTML.
 * Sans préchauffage, le premier clic vers un onglet jamais ouvert paie ce
 * payload avant de peindre. On le demande pendant un temps mort, après la
 * première interaction possible : l'écran courant reste prioritaire, mais
 * les onglets suivants sont déjà dans le routeur et dans le cache du
 * service worker.
 *
 * On ne préchauffe pas les pages publiques ni l'administration : la
 * première est déjà souvent ouverte, la seconde reste visitée à la
 * demande. Sur `saveData`, on ne consomme pas le forfait mobile pour un
 * confort de navigation.
 */
const ROUTES = [
  "/feed",
  "/search",
  "/groups",
  "/annonces",
  "/agenda",
  "/messages",
  "/profile",
  "/notifications",
  "/settings",
  "/signets",
  "/communities",
  "/projects",
  "/github",
  "/moderation",
];

const warmedUsers = new Set<string>();
const warmedDynamicUsers = new Set<string>();

/* La chaîne de préchauffage vit au niveau module, et non dans le cycle de
   l'effet : un remontage (rafraîchissement de session, transition) lançait
   le nettoyage, qui coupait la chaîne en vol — et le garde `warmedUsers`
   empêchait toute reprise. Les routes restaient froides et le premier clic
   vers chaque onglet restait muet des secondes : la barre de navigation
   avait l'aise d'être cassée. Une chaîne de module ne se coupe qu'au
   démontage du document. */
let warmRouter: { prefetch: (href: string) => void } | null = null;
let warmTimer: ReturnType<typeof setTimeout> | undefined;

function stepWarmup(routes: string[], index: number) {
  if (index >= routes.length) return;
  const href = routes[index];
  if (href !== window.location.pathname) warmRouter?.prefetch(href);
  warmTimer = setTimeout(() => stepWarmup(routes, index + 1), 220);
}

function startWarmup(
  routes: string[],
  router: { prefetch: (href: string) => void },
  userId: string,
) {
  if (warmedUsers.has(userId)) return;
  warmedUsers.add(userId);
  warmRouter = router;

  void navigator.serviceWorker?.ready
    .then((registration) => {
      registration.active?.postMessage({ type: "WARM_ROUTES", routes });
    })
    .catch(() => undefined);

  const begin = () => stepWarmup(routes, 0);
  if (window.requestIdleCallback) window.requestIdleCallback(begin, { timeout: 4_000 });
  else warmTimer = setTimeout(begin, 1_600);
}

export function RouteWarmup() {
  const router = useRouter();
  const { session, loading } = useSession();
  const warmedFor = useRef<string | null>(null);

  useEffect(() => {
    const reset = () => {
      if (warmTimer) clearTimeout(warmTimer);
      warmedUsers.clear();
      warmedDynamicUsers.clear();
      warmedFor.current = null;
    };
    window.addEventListener(OFFLINE_CACHE_PURGED_EVENT, reset);
    return () => window.removeEventListener(OFFLINE_CACHE_PURGED_EVENT, reset);
  }, []);

  useEffect(() => {
    if (loading || !session) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (connection?.saveData || connection?.effectiveType === "slow-2g") return;

    warmedFor.current = session.user.id;
    startWarmup(ROUTES, router, session.user.id);
  }, [loading, router, session]);

  useEffect(() => {
    if (loading || !session) return;
    const userId = session.user.id;
    if (warmedDynamicUsers.has(userId)) return;
    warmedDynamicUsers.add(userId);
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (connection?.saveData || connection?.effectiveType === "slow-2g") return;

    let cancelled = false;
    // Après le préchauffage statique : les pages récentes ne doivent pas
    // retarder les onglets que l'on ouvre tous les jours.
    const timer = window.setTimeout(() => {
      void fetch("/api/offline/routes", { cache: "no-store", credentials: "same-origin" })
        .then((response) => response.ok ? response.json() : null)
        .then((data: { paths?: unknown } | null) => {
          if (cancelled) return;
          const paths = Array.isArray(data?.paths)
            ? data.paths.filter((path): path is string =>
                typeof path === "string" && path.startsWith("/"))
            : [];
          if (paths.length === 0) return;
          /* Le service worker garde chaque page pour le hors-ligne. Au routeur,
             une seule par famille suffit : le code et la coque de `/post/…`
             sont les mêmes d'une publication à l'autre. */
          const families = new Set<string>();
          for (const path of paths) {
            const family = path.split("/")[1];
            if (families.has(family)) continue;
            families.add(family);
            router.prefetch(path);
          }
          void navigator.serviceWorker?.ready
            .then((registration) => {
              registration.active?.postMessage({ type: "WARM_ROUTES", routes: paths });
            })
            .catch(() => undefined);
        })
        .catch(() => undefined);
    }, 2_800);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [loading, router, session]);

  return null;
}
