"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";

const NEAR_BOTTOM = 90;

/**
 * Le mur de messages : où il s'ouvre, ce qui le fait descendre, et ce qui ne
 * le bouge pas. Commun aux conversations et aux canaux.
 */
export function useWall<T extends { id: string; author_id: string }>({ messages, me, jumpTo, more, older, reach, prefix }: {
  messages: T[] | null;
  me: string;
  /** Un message à montrer en arrivant. */
  jumpTo: string | null;
  more: boolean;
  older: () => Promise<unknown>;
  /** Va chercher un message ancien ; faux s'il n'existe plus. */
  reach: (id: string) => Promise<boolean>;
  prefix: string;
}) {
  const toast = useToast();
  const wall = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const [bottom, setBottom] = useState(true);
  const [below, setBelow] = useState(0);
  const opened = useRef(false);
  const height = useRef<{ first: string; from: number } | null>(null);
  const lastId = useRef<string | null>(null);
  /** Seul un mouvement vers le haut décroche du bas : une image qui grandit n'en est pas un. */
  const top = useRef(0);

  const down = useCallback((smooth: boolean) => {
    const el = wall.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    stuck.current = true;
  }, []);

  const show = useCallback(async (messageId: string) => {
    const find = () => document.getElementById(`${prefix}${messageId}`);
    if (!find() && !(await reach(messageId))) return toast("Ce message n'est plus là", "err");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = find();
      if (!el) return;
      stuck.current = false;
      el.scrollIntoView({ block: "center", behavior: "auto" });
      el.classList.remove("ms-lit");
      void el.offsetWidth;
      el.classList.add("ms-lit");
    }));
  }, [prefix, reach, toast]);

  /* L'arrivée : sur la ligne « non lus », sur le message demandé, ou en bas.
     Ensuite, un message neuf ne déplace que qui était déjà en bas. */
  useLayoutEffect(() => {
    const el = wall.current;
    if (!el || !messages) return;
    const last = messages[messages.length - 1];
    if (!opened.current) {
      opened.current = true;
      lastId.current = last?.id ?? null;
      const line = el.querySelector<HTMLElement>(".ms-new");
      if (jumpTo) void show(jumpTo);
      else if (line) { el.scrollTop = line.offsetTop - 70; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM; }
      else down(false);
      return;
    }
    // Des messages plus anciens sont arrivés au-dessus : l'œil ne bouge pas.
    if (height.current && messages[0]?.id !== height.current.first) {
      el.scrollTop += el.scrollHeight - height.current.from;
      height.current = null;
      return;
    }
    if (!last || last.id === lastId.current) return;
    lastId.current = last.id;
    if (stuck.current || last.author_id === me) down(true);
    else setBelow((n) => n + 1);
  }, [messages, jumpTo, show, down, me]);

  // Une image qui se charge ou le clavier qui s'ouvre ne cachent pas la fin.
  const ready = messages !== null;
  useEffect(() => {
    const el = wall.current;
    if (!el || !ready) return;
    const watch = new ResizeObserver(() => { if (stuck.current) el.scrollTop = el.scrollHeight; });
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, [ready]);

  const onScroll = (el: HTMLDivElement) => {
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
    const up = el.scrollTop < top.current - 2;
    top.current = el.scrollTop;
    if (!near && stuck.current && !up) return;
    stuck.current = near;
    setBottom(near);
    if (near) setBelow(0);
    if (el.scrollTop < 400 && more && !height.current && messages?.[0]) {
      height.current = { first: messages[0].id, from: el.scrollHeight };
      void older().then(() => { requestAnimationFrame(() => { height.current = null; }); });
    }
  };

  return { wall, bottom, below, down, show, onScroll };
}
