import { settle, smooth, stillness } from "@/lib/ui/motion";

/**
 * L'éclosion : un bouton devient la surface qu'il ouvre.
 *
 * La surface part de la place, de la forme et de la couleur du bouton touché,
 * grandit jusqu'à la sienne, et y retourne quand on la ferme. On sait donc
 * d'où elle vient et où elle est partie. Sans bouton connu (ouverture au
 * clavier, minuteur), elle monte simplement du bas.
 */
type Seed = { el: HTMLElement; at: number };
type Place = { box: DOMRect; round: number; paint: string };

let seed: Seed | null = null;
/** La place d'un bouton au moment du geste : il peut partir avec sa page. */
const places = new WeakMap<HTMLElement, Place>();
const RECENT = 1500;
const STEPS = 22;

/** Retient le dernier élément touché (`Trace` écoute pour toute l'app). */
export function notePress(target: Element | null) {
  const el = target?.closest<HTMLElement>("button, a[href], [role='button'], label");
  if (!el) return;
  seed = { el, at: performance.now() };
  places.set(el, measure(el));
}

export function takeSeed(): HTMLElement | null {
  if (seed && performance.now() - seed.at < RECENT) return seed.el;
  const focused = document.activeElement;
  return focused instanceof HTMLElement && focused.matches("button, a[href]") ? focused : null;
}

const alive = (el: HTMLElement | null): el is HTMLElement => {
  if (!el?.isConnected) return false;
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
};

function measure(el: HTMLElement): Place {
  const own = getComputedStyle(el);
  return { box: el.getBoundingClientRect(), round: parseFloat(own.borderTopLeftRadius) || 12, paint: own.backgroundColor };
}

/** Images-clés entre la place du bouton (0) et celle de la surface (1). */
function path({ box, round: r }: Place, panel: DOMRect, round: number, back: boolean) {
  const r0 = Math.min(r, box.height / 2);
  const dx = box.left + box.width / 2 - (panel.left + panel.width / 2);
  // Seule la partie visible se dessine : on part du haut de la surface.
  const seen = Math.min(panel.height, innerHeight);
  const dy = box.top + box.height / 2 - (panel.top + seen / 2);
  const side = Math.max(0, (panel.width - box.width) / 2);
  const cap = Math.max(0, (seen - box.height) / 2);
  const foot = cap + (panel.height - seen);
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const raw = i / STEPS;
    const t = back ? 1 - smooth(raw) : raw;
    // Le trajet a de l'avance sur l'ouverture : la courbe se lit.
    const move = back ? t : settle(Math.min(1, t * 1.15));
    const open = back ? t : smooth(Math.min(1, t * 1.08));
    const k = 1 - open;
    return {
      transform: `translate(${(dx * (1 - move)).toFixed(1)}px, ${(dy * (1 - move)).toFixed(1)}px)`,
      clipPath: `inset(${(cap * k).toFixed(1)}px ${(side * k).toFixed(1)}px ${(foot * k).toFixed(1)}px round ${(r0 * k + round * open).toFixed(1)}px)`,
    };
  });
}

function skin({ paint: own }: Place) {
  const clear = own === "transparent" || /rgba?\([^)]*[,/]\s*0\)/.test(own);
  const tint = document.createElement("div");
  tint.className = "bloom-tint";
  tint.setAttribute("aria-hidden", "true");
  if (!clear) tint.style.background = own;
  return tint;
}

/** Ouvre `panel` depuis `from`. Rend de quoi l'interrompre. */
export function bloomIn(panel: HTMLElement, from: HTMLElement | null): () => void {
  if (stillness()) return () => {};
  const box = panel.getBoundingClientRect();
  const place = alive(from) ? measure(from) : from ? places.get(from) : undefined;
  if (!place || (from && panel.contains(from))) {
    const run = panel.animate([{ transform: "translateY(56px)", opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: "none", opacity: 1 }], {
      duration: 380,
      easing: "cubic-bezier(.22, .8, .25, 1)",
    });
    return () => run.cancel();
  }
  const round = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
  const tint = skin(place);
  panel.append(tint);
  const run = panel.animate(path(place, box, round, false), { duration: 460, easing: "linear" });
  const fade = tint.animate([{ opacity: 1 }, { opacity: 1, offset: 0.12 }, { opacity: 0, offset: 0.62 }, { opacity: 0 }], { duration: 460 });
  fade.onfinish = () => tint.remove();
  return () => {
    run.cancel();
    fade.cancel();
    tint.remove();
  };
}

/**
 * Ferme : à appeler quand `overlay` va quitter le document. Une copie muette
 * joue la sortie, la vraie surface est déjà partie et ne bloque plus rien.
 */
export function bloomOut(overlay: HTMLElement, panel: HTMLElement, to: HTMLElement | null | (() => HTMLElement | null)) {
  if (stillness()) return;
  const box = panel.getBoundingClientRect();
  const round = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
  const dragged = new DOMMatrix(getComputedStyle(panel).transform).m42;
  panel.dataset.bloom = "";
  const copy = overlay.cloneNode(true) as HTMLElement;
  delete panel.dataset.bloom;
  const twin = copy.querySelector<HTMLElement>("[data-bloom]") ?? copy;
  const scrolls = [...panel.querySelectorAll<HTMLElement>("*")].map((el) => el.scrollTop);
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.removeAttribute("id");
  for (const el of copy.querySelectorAll("[id]")) el.removeAttribute("id");
  for (const el of copy.querySelectorAll("[role='dialog'], [aria-modal]")) {
    el.removeAttribute("role");
    el.removeAttribute("aria-modal");
  }
  for (const el of copy.querySelectorAll("video, audio, iframe")) el.remove();
  copy.style.pointerEvents = "none";
  copy.classList.add("bloom-out");

  // Au remontage de contrôle de React, la surface est toujours là : rien à jouer.
  queueMicrotask(() => {
    if (overlay.isConnected) return;
    document.body.append(copy);
    twin.scrollTop = panel.scrollTop;
    [...twin.querySelectorAll<HTMLElement>("*")].forEach((el, i) => {
      if (scrolls[i]) el.scrollTop = scrolls[i];
    });
    twin.style.transition = "none";
    const from = typeof to === "function" ? to() : to;
    const home = dragged < 40 && alive(from) ? measure(from) : null;
    const ms = home ? 340 : 260;
    if (home) {
      twin.style.transform = "none";
      const tint = skin(home);
      twin.append(tint);
      tint.animate([{ opacity: 0 }, { opacity: 1, offset: 0.72 }, { opacity: 1 }], { duration: ms, fill: "both" });
      twin.animate(path(home, box, round, true), { duration: ms, easing: "linear", fill: "both" });
      twin.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: ms, fill: "both" });
    } else {
      twin.animate(
        [{ transform: `translateY(${dragged}px)` }, { transform: `translateY(${Math.min(box.height, innerHeight - box.top + dragged)}px)` }],
        { duration: ms, easing: "cubic-bezier(.4, 0, .7, .4)", fill: "both" },
      );
    }
    const veil = getComputedStyle(copy).backgroundColor;
    copy.animate([{ backgroundColor: veil, backdropFilter: getComputedStyle(copy).backdropFilter }, { backgroundColor: "transparent", backdropFilter: "none" }], {
      duration: ms,
      easing: "ease-out",
      fill: "both",
    });
    setTimeout(() => copy.remove(), ms + 20);
  });
}
