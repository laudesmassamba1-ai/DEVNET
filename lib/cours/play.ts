"use client";

/** Joue une page d'exercice dans un cadre isolé, et rend ce qu'elle a dit. */
export type Line = { kind: "log" | "error"; text: string };
export type Check = { nom: string; ok: boolean; dit?: string };
export type Played = { done: boolean; late: boolean; results: Check[]; lines: Line[] };

const LIMIT_MS = 15_000;
export const engineUrl = () => `${window.location.origin}/cours/atelier.js`;

/** Écoute un cadre jusqu'à sa réponse. `stop` l'abandonne. */
export function listen(frame: HTMLIFrameElement, onEnd: (played: Played) => void): () => void {
  const lines: Line[] = [];
  const end = (done: boolean, results: Check[] = [], late = false) => {
    stop();
    onEnd({ done, late, results, lines: lines.slice(0, 200) });
  };
  const hear = ({ source, data }: MessageEvent) => {
    if (source !== frame.contentWindow || (data as { s180?: number })?.s180 !== 1) return;
    const said = data as { kind: string; text?: unknown; results?: Check[] };
    if (said.kind === "fini") end(true, said.results);
    else if (said.kind === "casse") end(false);
    else lines.push({ kind: said.kind === "error" ? "error" : "log", text: String(said.text) });
  };
  const timer = window.setTimeout(() => end(false, [], true), LIMIT_MS);
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener("message", hear);
  };
  window.addEventListener("message", hear);
  return stop;
}

/* Le cadre n'a ni adresse, ni session, ni accès à DevNet. */
export const SANDBOX = "allow-scripts allow-forms";

/** Le même jeu sans rien montrer : le cadre couvre l'écran, transparent, car un cadre hors champ est mis en pause. */
export function playHidden(page: string): Promise<Played> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    host.className = "cours-cadre";
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", SANDBOX);
    frame.title = "Vérification";
    frame.srcdoc = page;
    host.append(frame);
    document.body.append(host);
    listen(frame, (played) => {
      host.remove();
      resolve(played);
    });
  });
}
