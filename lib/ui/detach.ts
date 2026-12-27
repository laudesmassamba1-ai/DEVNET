/**
 * Sortir un morceau de l'application dans sa propre fenêtre.
 *
 * Chrome et Edge savent garder une vraie fenêtre au premier plan, au-dessus de
 * toutes les autres (Document Picture-in-Picture). Ailleurs, on ouvre une petite
 * fenêtre ordinaire : elle ne reste pas devant, mais elle se place où l'on veut.
 *
 * La page garde le contrôle : ce qu'on y affiche est un portail React, la même
 * session et les mêmes données, sans rien recharger.
 */
type PipHost = { requestWindow: (options: { width: number; height: number }) => Promise<Window> };
const host = (): PipHost | null => (window as Window & { documentPictureInPicture?: PipHost }).documentPictureInPicture ?? null;

export type Detached = { view: Window; onTop: boolean };

/** Ce navigateur sait garder une fenêtre devant les autres. */
export const canPin = (): boolean => typeof window !== "undefined" && host() !== null;

/** Une fenêtre à part a-t-elle un sens ici ? Un téléphone n'en a qu'une. */
export const canDetach = (): boolean => typeof window !== "undefined" && (canPin() || window.matchMedia("(pointer: fine)").matches);

/** À appeler depuis un geste. Rend `null` si le navigateur refuse. */
export async function detach({ title, width, height, onClose }: { title: string; width: number; height: number; onClose: () => void }): Promise<Detached | null> {
  let view: Window | null = null;
  let onTop = false;
  try {
    view = (await host()?.requestWindow({ width, height })) ?? null;
    onTop = view !== null;
  } catch {
    /* refusé : on tente la fenêtre simple */
  }
  view ??= window.open("", "devnet-regie", `popup,width=${width},height=${height}`);
  if (!view) return null;
  dress(view, title);
  const leave = () => view.close();
  // La page part : sans elle, la fenêtre n'aurait plus rien à montrer.
  window.addEventListener("pagehide", leave);
  view.addEventListener("pagehide", () => {
    window.removeEventListener("pagehide", leave);
    onClose();
  });
  return { view, onTop };
}

/** Les mêmes styles, les mêmes réglages d'apparence et de mouvement. */
function dress(view: Window, title: string): void {
  const { document: doc } = view;
  doc.title = title;
  doc.head.querySelectorAll("style, link").forEach((node) => node.remove());
  for (const sheet of document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style')) {
    const copy = doc.importNode(sheet, true);
    if (sheet instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = sheet.href;
    doc.head.append(copy);
  }
  for (const { name, value } of document.documentElement.attributes) doc.documentElement.setAttribute(name, value);
  doc.body.className = `${document.body.className} detached`;
}
