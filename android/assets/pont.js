/**
 * Posé dans chaque page de DevNet par l'application Android.
 *
 * Il donne les mesures de l'écran au CSS (`--natif-*`) et ajoute ce que le
 * navigateur d'Android n'a pas : `getDisplayMedia`. Les images de l'écran
 * arrivent en JPEG sur une adresse que seule l'application sait servir.
 */
(() => {
  const app = window.DevNetNatif;
  if (!app || window.__natif) return;
  window.__natif = true;

  let edges = JSON.parse(app.marges());
  const paint = () => {
    const root = document.documentElement;
    if (root) ["t", "r", "b", "l"].forEach((side, i) => root.style.setProperty(`--natif-${side}`, `${edges[i]}px`));
  };
  window.__natifMarges = (...next) => { edges = next; paint(); };
  paint();
  document.addEventListener("DOMContentLoaded", paint);

  // Un site plus ancien ne connaît pas ces mesures : l'application pose les marges elle-même.
  const settle = () => {
    const known = getComputedStyle(document.documentElement).getPropertyValue("--sa-t") !== "";
    app.pleinEcran(known);
    if (known || window.__TAURI_INTERNALS__) return;
    // Il sait en revanche parler à l'application de bureau : on répond à sa place.
    window.__TAURI_INTERNALS__ = {
      async invoke(name, args = {}) {
        if (name === "open_external") return app.ouvrir(args.url);
        if (name === "notify_native") return app.notifier(args.title, args.body, "/notifications", "devnet");
        if (name === "set_taskbar_badge") return app.badge(args.count);
        return null;
      },
    };
  };
  if (document.readyState === "complete") settle();
  else window.addEventListener("load", settle);

  // Un fichier fabriqué par la page (`blob:`) : l'application l'écrit dans Téléchargements.
  const click = HTMLAnchorElement.prototype.click;
  const save = async (link) => {
    const blob = await (await fetch(link.href)).blob();
    const reader = new FileReader();
    reader.onload = () => app.enregistrer(link.download || "devnet", blob.type, String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  };
  HTMLAnchorElement.prototype.click = function () {
    return this.download && this.href.startsWith("blob:") ? void save(this) : click.call(this);
  };
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[download][href^='blob:']");
    if (!link) return;
    event.preventDefault();
    void save(link);
  }, true);

  let current = null;
  window.__natifEcran = (width, height) => current?.answer(width, height);
  window.__natifEcranFini = () => current?.end();

  if (!navigator.mediaDevices) return;
  Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
    configurable: true,
    value: async () => {
      current?.end();
      const share = {};
      current = share;
      const [width, height] = await new Promise((resolve, reject) => {
        share.answer = (w, h) => (w ? resolve([w, h]) : reject(new DOMException("Partage refusé", "NotAllowedError")));
        share.end = () => reject(new DOMException("Partage refusé", "NotAllowedError"));
        app.ecran(true);
      });

      let track;
      let show;
      if (typeof MediaStreamTrackGenerator === "function") {
        track = new MediaStreamTrackGenerator({ kind: "video" });
        const writer = track.writable.getWriter();
        show = async (image) => {
          const frame = new VideoFrame(image, { timestamp: Math.round(performance.now() * 1000) });
          await writer.write(frame).catch(() => frame.close());
        };
      } else {
        const canvas = Object.assign(document.createElement("canvas"), { width, height });
        const pen = canvas.getContext("2d", { alpha: false });
        [track] = canvas.captureStream(30).getVideoTracks();
        show = async (image) => {
          if (canvas.width !== image.width) canvas.width = image.width;
          if (canvas.height !== image.height) canvas.height = image.height;
          pen.drawImage(image, 0, 0);
        };
      }

      let on = true;
      const stop = track.stop.bind(track);
      const close = () => {
        if (!on) return false;
        on = false;
        if (current === share) current = null;
        app.ecran(false);
        stop();
        return true;
      };
      track.stop = close;
      share.end = () => close() && track.dispatchEvent(new Event("ended"));

      void (async () => {
        for (let n = 0; on; n += 1) {
          try {
            const response = await fetch(`/__natif/image?${n}`, { cache: "no-store" });
            const shot = await response.blob();
            if (!on) return;
            // Vide : l'écran n'a pas bougé. L'image précédente reste bonne.
            if (!shot.size) {
              await new Promise((again) => setTimeout(again, 60));
              continue;
            }
            const image = await createImageBitmap(shot);
            if (on) await show(image);
            image.close();
          } catch {
            await new Promise((again) => setTimeout(again, 200));
          }
        }
      })();
      return new MediaStream([track]);
    },
  });
})();
