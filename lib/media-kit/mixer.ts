/**
 * La régie : plusieurs sources, une seule image envoyée.
 *
 * L'écran, la caméra et la carte de pause sont dessinés sur une même toile.
 * Changer de scène déplace les cadres au lieu de couper : la caméra plein
 * cadre rétrécit jusqu'à son coin, et les spectateurs voient le même mouvement
 * que l'hôte. Quand une seule source remplit l'image et que plus rien ne
 * bouge, sa piste part telle quelle : même netteté, et le processeur se repose.
 *
 * La cadence vient d'un worker : une page cachée arrête ses images, or on
 * partage justement une autre fenêtre.
 */
import { deviceTier } from "./quality";

export type Scene = "camera" | "ecran" | "duo" | "cote" | "pause";
/** Place de la caméra : `x` et `y` vont d'un bord (0) à l'autre (1). */
export type Inset = { x: number; y: number; size: number; round: boolean };
export type Card = { title: string; name: string; paper: string; ink: string };
type Visual = HTMLVideoElement | HTMLImageElement;
type Box = { x: number; y: number; w: number; h: number; r: number; a: number };
type Layer = "main" | "camera" | "card";

export const DEFAULT_INSET: Inset = { x: 1, y: 1, size: 0.2, round: false };
const FPS = 30;
const EDGE = 0.025;
const FULL: Box = { x: 0, y: 0, w: 1, h: 1, r: 0, a: 1 };

function player(track: MediaStreamTrack): HTMLVideoElement {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.srcObject = new MediaStream([track]);
  // Safari n'anime pas une vidéo absente du document.
  video.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.append(video);
  void video.play().catch(() => undefined);
  return video;
}

function sizeOf(visual: Visual | null): [number, number] {
  if (!visual) return [0, 0];
  return visual instanceof HTMLVideoElement ? [visual.videoWidth, visual.videoHeight] : [visual.naturalWidth, visual.naturalHeight];
}

function metronome(run: () => void): () => void {
  const source = `let t=setInterval(()=>postMessage(0),${1000 / FPS});onmessage=()=>clearInterval(t)`;
  try {
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = run;
    return () => worker.terminate();
  } catch {
    const timer = setInterval(run, 1000 / FPS);
    return () => clearInterval(timer);
  }
}

export class Mixer {
  private readonly canvas = document.createElement("canvas");
  private readonly pen = this.canvas.getContext("2d", { alpha: false })!;
  private woven: MediaStreamTrack | null = null;
  private stopClock: (() => void) | null = null;

  private main: Visual | null = null;
  private mainTrack: MediaStreamTrack | null = null;
  private camera: HTMLVideoElement | null = null;
  private cameraTrack: MediaStreamTrack | null = null;

  private scene: Scene = "camera";
  private inset: Inset = DEFAULT_INSET;
  private boxes: Record<Layer, Box> = {
    main: { ...FULL, a: 0 },
    camera: { ...FULL, a: 0 },
    card: { ...FULL, a: 0 },
  };
  private last = 0;
  private calm = 0;
  private sent: MediaStreamTrack | null = null;

  private audio: AudioContext | null = null;
  private bus: MediaStreamAudioDestinationNode | null = null;
  private mic: MediaStreamTrack | null = null;
  private micNode: MediaStreamAudioSourceNode | null = null;
  private extraNode: AudioNode | null = null;

  constructor(
    private card: Card,
    private readonly out: { video: (track: MediaStreamTrack | null) => void; audio: (track: MediaStreamTrack | null) => void },
  ) {
    this.fit();
  }

  /* ── Image ── */

  setCamera(track: MediaStreamTrack | null): void {
    if (track === this.cameraTrack) return;
    this.camera?.remove();
    this.cameraTrack = track;
    this.camera = track ? player(track) : null;
    this.wake();
  }

  /** L'écran, ou un fichier. */
  setMain(source: MediaStreamTrack | Visual | null): void {
    if (this.mainTrack && this.main instanceof HTMLVideoElement) this.main.remove();
    this.mainTrack = source instanceof MediaStreamTrack ? source : null;
    this.main = source instanceof MediaStreamTrack ? player(source) : source;
    this.wake();
  }

  setScene(scene: Scene): void {
    this.scene = scene;
    this.wake();
  }

  setInset(inset: Inset): void {
    this.inset = inset;
    this.wake();
  }

  setCard(card: Card): void {
    this.card = card;
  }

  /** Le cadre de la caméra dans l'image, pour poser la poignée de l'hôte. */
  insetBox(): Box | null {
    return this.scene === "duo" && this.camera ? this.goal("camera") : null;
  }

  aspect(): number {
    return this.canvas.width / this.canvas.height;
  }

  private goal(layer: Layer): Box {
    const { scene, inset } = this;
    const hidden = (box: Box): Box => ({ ...box, a: 0 });
    const tall = this.canvas.height > this.canvas.width;
    const ratio = this.canvas.width / this.canvas.height;
    if (layer === "card") return scene === "pause" ? FULL : hidden(FULL);
    if (layer === "main") {
      if (!this.main || scene === "camera") return hidden(FULL);
      if (scene === "pause") return hidden({ x: 0.03, y: 0.03, w: 0.94, h: 0.94, r: 0.04, a: 0 });
      if (scene === "cote" && this.camera) return tall ? { x: 0, y: 0, w: 1, h: 0.66, r: 0, a: 1 } : { x: 0, y: 0, w: 0.72, h: 1, r: 0, a: 1 };
      return FULL;
    }
    if (!this.camera) return hidden(this.boxes.camera);
    if (scene === "camera") return FULL;
    if (scene === "cote") return tall ? { x: 0, y: 0.66, w: 1, h: 0.34, r: 0, a: 1 } : { x: 0.72, y: 0, w: 0.28, h: 1, r: 0, a: 1 };
    // La taille se compte sur le petit côté : pareil debout ou couché.
    const short = inset.size * (tall ? 1.25 : 1);
    const w = tall ? short : (short * 1.32) / (inset.round ? 1.32 : 1);
    const hPx = inset.round ? w * ratio : w * ratio * (tall ? 1.25 : 0.75);
    const edgeY = EDGE * ratio;
    const box = {
      x: EDGE + inset.x * (1 - w - 2 * EDGE),
      y: edgeY + inset.y * (1 - hPx - 2 * edgeY),
      w,
      h: hPx,
      r: inset.round ? 0.5 : 0.13,
      a: 1,
    };
    return scene === "duo" ? box : hidden(box);
  }

  /** La toile prend la forme de ce qu'on montre : pas de bandes noires. */
  private fit(): void {
    const { width, height } = deviceTier();
    const shown = this.scene === "camera" || (!this.main && this.scene !== "pause") ? this.camera : (this.main ?? this.camera);
    let [w, h] = sizeOf(shown);
    if (!w || !h) [w, h] = this.canvas.width === 300 ? [width, height] : [this.canvas.width, this.canvas.height];
    // À côté de l'écran, la caméra a besoin d'un cadre franchement large ou haut.
    if (this.scene === "cote") [w, h] = w >= h ? [width, height] : [height, width];
    const scale = Math.min(1, width / Math.max(w, h));
    const next = [Math.round((w * scale) / 2) * 2, Math.round((h * scale) / 2) * 2];
    if (this.canvas.width !== next[0] || this.canvas.height !== next[1]) {
      this.canvas.width = next[0];
      this.canvas.height = next[1];
    }
  }

  private wake(): void {
    this.calm = 0;
    if (this.stopClock) return;
    // La toile reprend là où la piste seule s'était arrêtée.
    this.fit();
    this.last = performance.now();
    this.draw(0);
    this.stopClock = metronome(() => this.tick());
    if (!this.woven) {
      this.woven = this.canvas.captureStream(FPS).getVideoTracks()[0];
      this.woven.contentHint = "detail";
    }
    this.send(this.woven);
  }

  private send(track: MediaStreamTrack | null): void {
    if (this.sent === track) return;
    this.sent = track;
    this.out.video(track);
  }

  /** La source qui suffit à elle seule, quand il y en a une. */
  private alone(): MediaStreamTrack | null {
    if (this.scene === "camera") return this.cameraTrack;
    if (this.scene === "ecran" || (this.scene !== "pause" && !this.camera)) return this.mainTrack;
    return null;
  }

  private tick(): void {
    const now = performance.now();
    const step = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.fit();
    const moving = this.draw(step);
    this.calm = moving ? 0 : this.calm + step;
    const nothing = !this.main && !this.camera && this.scene !== "pause";
    const alone = nothing ? null : this.alone();
    if ((nothing || alone) && this.calm > 0.35) {
      this.stopClock?.();
      this.stopClock = null;
      this.send(alone);
    }
  }

  private draw(step: number): boolean {
    const { pen, canvas } = this;
    const ease = 1 - Math.exp(-step * 8.5);
    let moving = false;
    for (const layer of ["main", "camera", "card"] as const) {
      const box = this.boxes[layer];
      const goal = this.goal(layer);
      // Une source qui apparaît naît à sa place, elle ne traverse pas l'image.
      if (box.a < 0.01 && goal.a > 0 && layer !== "card") Object.assign(box, goal, { a: 0.01 });
      for (const key of ["x", "y", "w", "h", "r", "a"] as const) {
        const gap = goal[key] - box[key];
        if (Math.abs(gap) > 0.0015) moving = true;
        box[key] = Math.abs(gap) > 0.0015 ? box[key] + gap * ease : goal[key];
      }
    }
    pen.globalAlpha = 1;
    pen.fillStyle = this.card.ink;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    if (this.main) this.paint(this.main, this.boxes.main, this.scene === "cote" || this.main instanceof HTMLImageElement);
    if (this.camera) this.paint(this.camera, this.boxes.camera, false, this.boxes.camera.r > 0.02);
    if (this.boxes.card.a > 0.004) this.paintCard(this.boxes.card.a);
    return moving;
  }

  private paint(visual: Visual, box: Box, whole: boolean, framed = false): void {
    const [vw, vh] = sizeOf(visual);
    if (!vw || !vh || box.a < 0.004) return;
    const { pen, canvas } = this;
    const [x, y, w, h] = [box.x * canvas.width, box.y * canvas.height, box.w * canvas.width, box.h * canvas.height];
    const radius = box.r * Math.min(w, h);
    pen.save();
    pen.globalAlpha = box.a;
    if (framed) {
      const rim = Math.max(3, canvas.width / 320);
      pen.fillStyle = this.card.paper;
      pen.beginPath();
      pen.roundRect(x - rim, y - rim, w + rim * 2, h + rim * 2, radius + rim);
      pen.fill();
    }
    if (radius > 0.5) {
      pen.beginPath();
      pen.roundRect(x, y, w, h, radius);
      pen.clip();
    }
    if (whole) {
      const scale = Math.min(w / vw, h / vh);
      pen.drawImage(visual, x + (w - vw * scale) / 2, y + (h - vh * scale) / 2, vw * scale, vh * scale);
    } else {
      const scale = Math.max(w / vw, h / vh);
      const [sw, sh] = [w / scale, h / scale];
      pen.drawImage(visual, (vw - sw) / 2, (vh - sh) / 2, sw, sh, x, y, w, h);
    }
    pen.restore();
  }

  /** La carte de pause monte comme un rideau, puis laisse lire le titre. */
  private paintCard(shown: number): void {
    const { pen, canvas, card } = this;
    const { width, height } = canvas;
    const unit = Math.min(width, height) / 100;
    pen.save();
    pen.fillStyle = card.paper;
    pen.fillRect(0, height * (1 - shown), width, height);
    pen.globalAlpha = Math.max(0, shown * 2 - 1);
    pen.fillStyle = card.ink;
    pen.textBaseline = "alphabetic";
    const family = getComputedStyle(document.body).fontFamily;
    pen.font = `850 ${unit * 13}px ${family}`;
    pen.fillText("Je reviens", unit * 7, height - unit * 20);
    pen.font = `650 ${unit * 4.6}px ${family}`;
    pen.fillText(card.title, unit * 7.4, height - unit * 11, width - unit * 14);
    pen.fillText(card.name, unit * 7.4, unit * 12, width - unit * 14);
    pen.restore();
  }

  /* ── Son ── */

  /** Le micro seul part tel quel ; avec le son d'un écran, les deux se mélangent. */
  setMic(track: MediaStreamTrack | null): void {
    this.mic = track;
    this.wire();
  }

  setExtra(source: MediaStream | HTMLVideoElement | null): void {
    this.extraNode?.disconnect();
    this.extraNode = null;
    if (source instanceof MediaStream && source.getAudioTracks().length > 0) {
      this.extraNode = this.sound().createMediaStreamSource(new MediaStream(source.getAudioTracks()));
    } else if (source instanceof HTMLVideoElement) {
      const audio = this.sound();
      const node = audio.createMediaElementSource(source);
      // Une vidéo de l'appareil s'entend aussi chez celui qui la montre.
      node.connect(audio.destination);
      this.extraNode = node;
    }
    this.wire();
  }

  private sound(): AudioContext {
    this.audio ??= new AudioContext({ sampleRate: 48_000 });
    void this.audio.resume().catch(() => undefined);
    return this.audio;
  }

  private wire(): void {
    this.micNode?.disconnect();
    this.micNode = null;
    if (!this.extraNode) return this.out.audio(this.mic);
    const audio = this.sound();
    this.bus ??= audio.createMediaStreamDestination();
    this.extraNode.connect(this.bus);
    if (this.mic) {
      this.micNode = audio.createMediaStreamSource(new MediaStream([this.mic]));
      this.micNode.connect(this.bus);
    }
    const [mixed] = this.bus.stream.getAudioTracks();
    mixed.contentHint = "music";
    this.out.audio(mixed);
  }

  close(): void {
    this.stopClock?.();
    this.stopClock = null;
    this.camera?.remove();
    if (this.mainTrack && this.main instanceof HTMLVideoElement) this.main.remove();
    this.woven?.stop();
    this.micNode?.disconnect();
    this.extraNode?.disconnect();
    void this.audio?.close().catch(() => undefined);
  }
}
