"use client";

import { useLayoutEffect, useRef } from "react";
import { stillness } from "@/lib/ui/motion";

const MS = 360;
const EASE = "cubic-bezier(.22, .8, .25, 1)";

/** La place de chaque caractère d'un texte, depuis le bord de `host`. */
function places(node: Text, host: HTMLElement) {
  const base = host.getBoundingClientRect().left;
  const range = node.ownerDocument.createRange();
  return [...node.data].map((char, i) => {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    return { char, x: range.getBoundingClientRect().left - base };
  });
}

/** Une lettre commune se retrouve par son rang ; un chiffre, par sa colonne. */
function keysOf(chars: { char: string }[], digits: boolean) {
  const seen = new Map<string, number>();
  return chars.map(({ char }, i) => {
    if (digits) return `${char}@${chars.length - i}`;
    const n = seen.get(char) ?? 0;
    seen.set(char, n + 1);
    return `${char}#${n}`;
  });
}

/**
 * Un mot, ou un nombre, qui devient le suivant.
 *
 * Les lettres communes aux deux mots restent et rejoignent leur nouvelle
 * place ; les autres se dissolvent ou se forment. « Suivre » devient
 * « Suivi » en perdant deux lettres. Un nombre, lui, roule : vers le haut
 * s'il monte, vers le bas s'il descend, et seules les colonnes qui changent
 * bougent.
 *
 * Au repos il n'y a qu'un texte ordinaire : rien à mesurer au montage, rien
 * de particulier pour un lecteur d'écran.
 */
export function Swap({ children, className = "" }: { children: string | number; className?: string }) {
  const text = String(children);
  const ref = useRef<HTMLSpanElement>(null);
  const before = useRef(text);

  useLayoutEffect(() => {
    const old = before.current;
    before.current = text;
    const el = ref.current;
    const inner = el?.firstElementChild as HTMLElement | null;
    const node = inner?.firstChild as Text | null | undefined;
    // Pas de `instanceof` : une fenêtre détachée a ses propres classes.
    if (!el || !inner || node?.nodeType !== 3 || old === text || stillness()) return;

    const stop = () => {
      for (const layer of el.querySelectorAll(".swap__fly")) layer.remove();
      inner.style.visibility = "";
      for (const run of el.getAnimations()) run.cancel();
    };
    stop();

    const width = el.offsetWidth;
    const to = places(node, el);
    node.data = old;
    const was = el.offsetWidth;
    const from = places(node, el);
    node.data = text;

    const digits = /^\d+\+?$/.test(old) && /^\d+\+?$/.test(text);
    const up = digits && parseInt(text, 10) > parseInt(old, 10);
    const toKeys = keysOf(to, digits);
    const fromKeys = keysOf(from, digits);
    const layer = document.createElement("span");
    layer.className = "swap__fly";
    layer.setAttribute("aria-hidden", "true");
    const letter = (char: string, x: number) => {
      const span = document.createElement("span");
      span.textContent = char === " " ? "\u00a0" : char;
      span.style.left = `${x}px`;
      layer.append(span);
      return span;
    };
    inner.style.visibility = "hidden";
    el.append(layer);

    const timing: KeyframeAnimationOptions = { duration: MS, easing: EASE, fill: "both" };
    const away = digits ? (up ? "translateY(-85%)" : "translateY(85%)") : "none";
    const come = digits ? (up ? "translateY(85%)" : "translateY(-85%)") : "none";
    to.forEach(({ char, x }, i) => {
      const at = fromKeys.indexOf(toKeys[i]);
      const span = letter(char, x);
      if (at >= 0) {
        span.animate([{ transform: `translateX(${from[at].x - x}px)` }, { transform: "none" }], timing);
      } else {
        span.animate([{ opacity: 0, transform: come }, { opacity: 1, transform: "none" }], digits ? timing : { ...timing, delay: MS * 0.3, duration: MS * 0.7 });
      }
    });
    from.forEach(({ char, x }, i) => {
      if (toKeys.includes(fromKeys[i])) return;
      letter(char, x).animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: away }], digits ? timing : { ...timing, duration: MS * 0.45 });
    });
    // La largeur garde la taille d'arrivée jusqu'à la fin des lettres.
    const run = el.animate([{ width: `${was}px` }, { width: `${width}px` }], { duration: MS, easing: EASE });
    run.onfinish = stop;
    return stop;
  }, [text]);

  return (
    <span ref={ref} className={`swap ${className}`}>
      <span>{text}</span>
    </span>
  );
}
