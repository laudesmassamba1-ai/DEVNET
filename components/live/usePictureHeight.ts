"use client";

import { useEffect } from "react";
import { showHeight } from "@/lib/live-listen";

/**
 * Dit à l'hôte la hauteur d'image réellement affichée. Une petite fenêtre ne
 * reçoit pas du 1080p, et un onglet caché ne reçoit plus que le son.
 */
export function usePictureHeight(video: React.RefObject<HTMLVideoElement | null>, on: boolean): void {
  useEffect(() => {
    const el = video.current;
    if (!on || !el) return;
    let float: PictureInPictureWindow | null = null;
    const tell = () => {
      if (float) return showHeight(float.height * devicePixelRatio);
      if (document.visibilityState !== "visible") return showHeight(0);
      const shape = el.videoWidth && el.videoHeight ? el.videoHeight / el.videoWidth : 9 / 16;
      const tall = shape > 1 ? el.clientHeight : Math.min(el.clientHeight, el.clientWidth * shape);
      showHeight(Math.max(1, tall * devicePixelRatio));
    };
    const enter = (event: Event) => {
      float = (event as Event & { pictureInPictureWindow?: PictureInPictureWindow }).pictureInPictureWindow ?? null;
      float?.addEventListener("resize", tell);
      tell();
    };
    const exit = () => {
      float = null;
      tell();
    };
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    el.addEventListener("resize", tell);
    el.addEventListener("enterpictureinpicture", enter);
    el.addEventListener("leavepictureinpicture", exit);
    document.addEventListener("visibilitychange", tell);
    return () => {
      watch.disconnect();
      el.removeEventListener("resize", tell);
      el.removeEventListener("enterpictureinpicture", enter);
      el.removeEventListener("leavepictureinpicture", exit);
      document.removeEventListener("visibilitychange", tell);
      // Le lecteur réduit n'a pas d'image : elle cesse de voyager.
      showHeight(0);
    };
  }, [video, on]);
}
