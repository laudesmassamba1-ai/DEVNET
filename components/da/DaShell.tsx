"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CommandPalette } from "@/components/da/CommandPalette";
import { FlammeShell } from "@/components/flamme/FlammeShell";
import { useSession } from "@/hooks/useSession";
import { fetchUnreadSummary } from "@/lib/notifications";
import { announce } from "@/lib/alerts";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";
import { isDesktop } from "@/lib/desktop";
import type { ShellSlot } from "@/lib/ui/shell-slots";

/** Gardés si la coque se démonte (visite d'une page publique). */
let lastUnread = { total: 0, message: 0 };
const UNREAD_MS = 30_000;

export function DaShell({ slot }: { slot: ShellSlot | null }) {
  /* La palette s'ouvre au clavier, partout où la coque est là. */
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { profile } = useSession();
  const router = useRouter();
  /* Le composeur vit dans le fil. Ailleurs, on y va et il s'ouvre : sans
     cela, « Publier » ne faisait rien hors de /feed. */
  const ready = slot !== null;
  const waiting = useRef(false);
  const compose = useCallback(() => {
    if (window.location.pathname === "/feed" && !ready) {
      // Le fil arrive encore : le geste est retenu, pas perdu.
      waiting.current = true;
    } else if (window.location.pathname === "/feed") {
      window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT));
    } else {
      router.push("/feed?compose=1");
    }
  }, [router, ready]);
  useEffect(() => {
    if (!ready || !waiting.current) return;
    waiting.current = false;
    const soon = setTimeout(() => window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT)), 0);
    return () => clearTimeout(soon);
  }, [ready]);
  /** Non-lus réels, une seule requête : la cloche de la barre du haut. */
  const [unread, setUnread] = useState(lastUnread);
  useEffect(() => {
    lastUnread = unread;
  }, [unread]);

  /* Sur mobile, le clavier logiciel réduit le viewport sans changer la
     mise en page : le dock resterait posé au-dessus des touches. On expose
     donc l'état au document, et la feuille de style le range. */
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let baseline = viewport?.height ?? window.innerHeight;

    const update = () => {
      const height = viewport?.height ?? window.innerHeight;
      const active = document.activeElement;
      const editing =
        active instanceof HTMLElement &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable);
      if (!editing) baseline = Math.max(baseline, height);
      const open = editing && height < baseline - 120;
      root.setAttribute("data-keyboard-open", open ? "true" : "false");
    };

    update();
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    viewport?.addEventListener("resize", update);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      viewport?.removeEventListener("resize", update);
      root.removeAttribute("data-keyboard-open");
    };
  }, []);

  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    const load = async () => {
      try {
        const summary = await fetchUnreadSummary(profile.id);
        if (!alive) return;
        const next = { total: summary.total, message: summary.byKind.message };
        announce(profile.id, next);
        setUnread(next);
      } catch {
        /* sans non-lus, la colonne reste silencieuse */
      }
    };
    void load();
    // Lire une notification ou une conversation ne change pas de route :
    // sans ce signal, la cloche gardait le chiffre du chargement.
    const onChanged = () => void load();
    window.addEventListener("devnet:unread-changed", onChanged);
    // Un onglet caché laisse les alertes au service worker ou à l'application.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" || isDesktop()) void load();
    }, UNREAD_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("devnet:unread-changed", onChanged);
    };
  }, [profile?.id]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        event.key.toLowerCase() === "n" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        target?.tagName !== "INPUT" &&
        target?.tagName !== "TEXTAREA" &&
        target?.tagName !== "SELECT" &&
        !target?.isContentEditable
      ) {
        event.preventDefault();
        compose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compose]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Le clavier virtuel réduit le viewport visuel, mais iOS peut laisser la
  // barre fixe dans sa position d'origine. Le dock disparaît seulement quand
  // un champ éditable a le focus ET que le visual viewport confirme la hausse
  // du clavier. Le zoom/pincement seul ne suffit pas à déclencher cet état.
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let frame = 0;

    const isEditable = (element: Element | null): boolean => {
      if (!(element instanceof HTMLElement)) return false;
      if (element.isContentEditable) return true;
      if (element.matches("textarea, select")) return true;
      if (!element.matches("input")) return false;
      const type = (element as HTMLInputElement).type;
      return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "hidden"].includes(type);
    };

    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const mobile = window.matchMedia("(max-width: 819px)").matches;
        const editing = isEditable(document.activeElement);
        const reducedHeight = viewport
          ? window.innerHeight - viewport.height > Math.max(120, window.innerHeight * 0.18)
          : window.matchMedia("(pointer: coarse)").matches && editing;

        if (mobile && editing && reducedHeight) {
          root.dataset.keyboardOpen = "true";
        } else {
          delete root.dataset.keyboardOpen;
        }
      });
    };

    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    viewport?.addEventListener("resize", update);
    update();

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      viewport?.removeEventListener("resize", update);
      delete root.dataset.keyboardOpen;
    };
  }, []);


  return (
    <>
      <FlammeShell slot={slot} profile={profile} unread={unread} onCompose={compose} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}
