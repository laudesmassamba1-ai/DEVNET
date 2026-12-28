"use client";

import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { ShellWait } from "@/components/PageWait";
import { DaShell } from "@/components/da/DaShell";
import { REFRESH_EVENT } from "@/components/flamme/PullLine";
import { useSession } from "@/hooks/useSession";
import { setGoing, useShellSlot } from "@/lib/ui/shell-slots";

/** Les sections qui vivent dans la coque. Une page publique n'y est pas. */
const IN_SHELL = [
  "/feed", "/post", "/decouvrir", "/search", "/agenda", "/notifications", "/messages", "/communities",
  "/groups", "/github", "/projects", "/profile", "/u", "/signets", "/shift180", "/settings", "/stickers",
  "/moderation", "/ide", "/admin", "/annonces", "/autour", "/classement", "/offres", "/hackathons", "/mentorat", "/listes",
];

/** Le CV est une feuille seule, rangée sous un profil. */
const ALONE = /^\/u\/[^/]+\/cv$/;

/**
 * Monte la coque une seule fois, à côté des pages.
 *
 * Elle reste en place pendant qu'une route se charge : c'est ce qui permet au
 * repère de la colonne et au sillage de courir d'une section à l'autre.
 */
export function ShellHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { session, loading } = useSession();
  const slot = useShellSlot();
  const inShell = !ALONE.test(pathname) && IN_SHELL.some((root) => pathname === root || pathname.startsWith(`${root}/`));
  const shown = !loading && Boolean(session) && (inShell || slot !== null);

  /* Le clic répond tout de suite : la section touchée devient la section
     ouverte avant que sa page soit prête. */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target || link.origin !== window.location.origin) return;
      if (link.pathname === window.location.pathname) return;
      setGoing(link.pathname);
      clearTimeout(timer);
      timer = setTimeout(() => setGoing(null), 10_000);
    };
    document.addEventListener("click", onClick, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);
  useEffect(() => setGoing(null), [pathname]);

  /* Tirer pour actualiser : la page se remonte, ses lectures repartent. */
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const again = () => setTurn((n) => n + 1);
    window.addEventListener(REFRESH_EVENT, again);
    return () => window.removeEventListener(REFRESH_EVENT, again);
  }, []);

  return (
    <>
      {shown ? <DaShell slot={slot} /> : null}
      {shown && !slot ? <ShellWait pathname={pathname} /> : null}
      <Fragment key={`page-${turn}`}>{children}</Fragment>
    </>
  );
}
