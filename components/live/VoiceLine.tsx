"use client";

import { useEffect, useRef } from "react";
import { stillness } from "@/lib/ui/motion";

/**
 * La voix, en un trait.
 *
 * Une ligne traverse la surface et prend la forme de l'onde réellement
 * entendue. Quand personne ne parle, elle est droite : elle ne mime jamais une
 * voix absente. Les deux bouts restent attachés.
 */
export function VoiceLine({ analyser, weight = 7, className = "" }: { analyser: AnalyserNode | null; weight?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext("2d");
    if (!canvas || !pen) return;
    const still = stillness();
    // La fenêtre qui porte le dessin : la régie peut vivre dans la sienne.
    const view = canvas.ownerDocument.defaultView ?? window;
    const wave = analyser ? new Uint8Array(analyser.fftSize) : null;
    let points = new Float32Array(0);
    let frame = 0;
    let quiet = 0;

    const draw = () => {
      const ratio = Math.min(2, view.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      const count = Math.max(8, Math.round(w / 15));
      if (points.length !== count + 1) points = new Float32Array(count + 1);
      let loud = 0;
      if (wave && analyser && !still) {
        analyser.getByteTimeDomainData(wave);
        const span = wave.length / (count + 1);
        for (let i = 0; i <= count; i++) {
          let peak = 0;
          for (let k = Math.floor(i * span); k < (i + 1) * span; k++) {
            const value = (wave[k] - 128) / 128;
            if (Math.abs(value) > Math.abs(peak)) peak = value;
          }
          points[i] += (peak - points[i]) * 0.34;
          loud = Math.max(loud, Math.abs(points[i]));
        }
      } else {
        for (let i = 0; i <= count; i++) {
          points[i] *= 0.86;
          loud = Math.max(loud, Math.abs(points[i]));
        }
      }
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, w, h);
      pen.strokeStyle = getComputedStyle(canvas).color;
      pen.lineWidth = weight;
      pen.lineCap = "round";
      pen.lineJoin = "round";
      const reach = h / 2 - weight;
      const at = (i: number) => {
        const x = weight / 2 + ((w - weight) * i) / count;
        const hold = Math.sqrt(Math.max(0, Math.sin((Math.PI * i) / count)));
        return [x, h / 2 + Math.max(-1, Math.min(1, points[i] * 2.6)) * reach * hold] as const;
      };
      pen.beginPath();
      pen.moveTo(...at(0));
      for (let i = 1; i < count; i++) {
        const [x, y] = at(i);
        const [nx, ny] = at(i + 1);
        pen.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      pen.lineTo(...at(count));
      pen.stroke();
      quiet = loud < 0.002 ? quiet + 1 : 0;
      // Sans source, une ligne droite n'a plus rien à redessiner.
      if (analyser ? !still : quiet < 3) frame = view.requestAnimationFrame(draw);
    };
    draw();
    const resize = new ResizeObserver(() => {
      view.cancelAnimationFrame(frame);
      quiet = 0;
      draw();
    });
    resize.observe(canvas);
    return () => {
      view.cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [analyser, weight]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
