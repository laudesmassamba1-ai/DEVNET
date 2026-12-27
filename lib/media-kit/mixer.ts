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
import { initials } from "@/lib/utils";
import { deviceTier } from "./quality";

export type Scene = "camera" | "ecran" | "duo" | "cote" | "pause";
/** Place de la caméra : `x` et `y` vont d'un bord (0) à l'autre (1). */
export type Inset = { x: number; y: number; size: number; round: boolean };
export type Card = { title: string; name: string; paper: string; ink: string };
type Visual = HTMLVideoElement | HTMLImageElement;
type Box = { x: number; y: number; w: number; h: number; r: number; a: number };
type Layer = "main" | "camera" | "card";
/** Quelqu'un à l'antenne. Sans caméra, sa place montre son visage ou ses initiales. */
export type Person = { id: string; name: string; back: string; front: string; face?: string | null; video: MediaStreamTrack | null; audio: MediaStreamTrack | null; hushed: boolean };
type Seat = { person: Person; view: HTMLVideoElement | null; face: HTMLImageElement | null; box: Box; ear: AnalyserNode | null; loud: number };

export const DEFAULT_INSET: Inset = { x: 1, y: 1, size: 0.2, round: false };
/** La place de l'hôte dans la grille. */
const HOST = "hote";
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

/**
 * Le rythme de la toile. Un ouvrier le tient : il bat encore quand l'onglet est
 * caché. Chaque image attend que la précédente soit finie et laisse au moins la
 * moitié du temps au reste de la page : un appareil lent dessine moins souvent,
 * il ne se fige pas.
 */
function metronome(run: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let worker: Worker | null = null;
  const next = (cost: number) => {
    const rest = Math.max(4, 1000 / FPS - cost, cost);
    if (worker) worker.postMessage(rest);
    else timer = setTimeout(beat, rest);
  };
  const beat = () => {
    const from = performance.now();
    run();
    next(performance.now() - from);
  };
  try {
    const url = URL.createObjectURL(new Blob(["onmessage=(e)=>setTimeout(()=>postMessage(0),e.data)"], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = beat;
  } catch {
    worker = null;
  }
  next(0);
  return () => {
    clearTimeout(timer);
    if (worker) worker.onmessage = null;
    worker?.terminate();
    worker = null;
  };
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
  /** Les invités, dans l'ordre où ils sont montés. */
  private seats = new Map<string, Seat>();
  /** L'hôte lui-même, quand il partage la scène sans montrer sa caméra. */
  private host: Seat | null = null;
  private last = 0;
  private calm = 0;
  /** Le coût moyen d'une image, en ms. Trop lourd, la toile rapetisse. */
  private cost = 0;
  private lite = false;
  private sent: MediaStreamTrack | null = null;

  private audio: AudioContext | null = null;
  private bus: MediaStreamAudioDestinationNode | null = null;
  private mic: MediaStreamTrack | null = null;
  private micNode: MediaStreamAudioSourceNode | null = null;
  private extraNode: AudioNode | null = null;
  private returns = new Map<string, MediaStreamAudioDestinationNode>();
  private wires: AudioNode[] = [];

  constructor(
    private card: Card,
    private readonly out: {
      video: (track: MediaStreamTrack | null) => void;
      /** `returns` : ce que chaque invité entend, sans sa propre voix. */
      audio: (track: MediaStreamTrack | null, returns: Map<string, MediaStreamTrack>) => void;
    },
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

  /** Qui est sur scène avec l'hôte. Une piste changée se rebranche sans couper les autres. */
  setPeople(host: Person, guests: Person[]): void {
    const seat = (person: Person, known: Seat | null | undefined): Seat => {
      const next: Seat = known ?? { person, view: null, face: null, box: { x: 0.35, y: 1, w: 0.3, h: 0.3, r: 0.2, a: 0 }, ear: null, loud: 0 };
      if (person.video !== (known?.person.video ?? null) || (person.video && !next.view)) {
        next.view?.remove();
        next.view = person.video ? player(person.video) : null;
      }
      if (person.face && !next.face) {
        const image = new Image();
        // Sans accord du serveur de l'image, la toile ne pourrait plus partir.
        image.crossOrigin = "anonymous";
        image.src = person.face;
        next.face = image;
      }
      next.person = person;
      return next;
    };
    for (const [id, gone] of this.seats) {
      if (guests.some((guest) => guest.id === id)) continue;
      gone.view?.remove();
      this.seats.delete(id);
    }
    this.host = seat(host, this.host);
    for (const guest of guests) this.seats.set(guest.id, seat(guest, this.seats.get(guest.id)));
    this.wire();
    this.wake();
  }

  /** Les places des personnes, de l'hôte au dernier invité. */
  private places(): Map<string, Box> {
    const tall = this.canvas.height > this.canvas.width;
    const ratio = this.canvas.width / this.canvas.height;
    const guests = [...this.seats.keys()];
    const shared = this.main !== null && this.scene !== "camera";
    const ids = shared && this.scene === "ecran" ? guests : [HOST, ...guests];
    const n = ids.length;
    const area = shared ? (tall ? [0, 0.64, 1, 0.36] : [0.76, 0, 0.24, 1]) : [0, 0, 1, 1];
    // [colonne, rangée, largeur, hauteur] en part de la surface.
    const grid: [number, number, number, number][] = shared
      ? ids.map((_, i) => (tall ? [i / n, 0, 1 / n, 1] : [0, i / n, 1, 1 / n]))
      : n === 2
        ? ids.map((_, i) => (tall ? [0, i / 2, 1, 0.5] : [i / 2, 0, 0.5, 1]))
        : n === 3
          ? tall
            ? [[0, 0, 1, 0.56], [0, 0.56, 0.5, 0.44], [0.5, 0.56, 0.5, 0.44]]
            : [[0, 0, 0.56, 1], [0.56, 0, 0.44, 0.5], [0.56, 0.5, 0.44, 0.5]]
          : ids.map((_, i) => [(i % 2) / 2, Math.floor(i / 2) / 2, 0.5, 0.5]);
    const gap = 0.005;
    return new Map(
      ids.map((id, i) => {
        const [x, y, w, h] = grid[i] ?? [0, 0, 1, 1];
        return [
          id,
          {
            x: area[0] + x * area[2] + gap,
            y: area[1] + y * area[3] + gap * ratio,
            w: w * area[2] - gap * 2,
            h: h * area[3] - gap * 2 * ratio,
            r: 0.06,
            a: this.scene === "pause" ? 0 : 1,
          },
        ];
      }),
    );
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
    return this.scene === "duo" && this.camera && this.seats.size === 0 ? this.goal("camera") : null;
  }

  aspect(): number {
    return this.canvas.width / this.canvas.height;
  }

  private goal(layer: Layer): Box {
    const { scene, inset } = this;
    const hidden = (box: Box): Box => ({ ...box, a: 0 });
    if (this.seats.size > 0 && layer !== "card") {
      const host = this.places().get(HOST);
      if (layer === "camera") return this.camera && host ? host : hidden(this.boxes.camera);
      if (!this.main || scene === "camera" || scene === "pause") return hidden(FULL);
      const upright = this.canvas.height > this.canvas.width;
      return upright ? { x: 0, y: 0, w: 1, h: 0.64, r: 0, a: 1 } : { x: 0, y: 0, w: 0.76, h: 1, r: 0, a: 1 };
    }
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
    const tier = deviceTier();
    const [width, height] = this.lite ? [tier.width / 2, tier.height / 2] : [tier.width, tier.height];
    const shown = this.scene === "camera" || (!this.main && this.scene !== "pause") ? this.camera : (this.main ?? this.camera);
    let [w, h] = sizeOf(shown);
    if (!w || !h) [w, h] = this.canvas.width === 300 ? [width, height] : [this.canvas.width, this.canvas.height];
    // À plusieurs, la toile suit la forme de l'image principale, au format plein.
    if (this.seats.size > 0) [w, h] = w >= h ? [width, height] : [height, width];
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
    if (this.seats.size > 0) return null;
    if (this.scene === "camera") return this.cameraTrack;
    if (this.scene === "ecran" || (this.scene !== "pause" && !this.camera)) return this.mainTrack;
    return null;
  }

  private tick(): void {
    const now = performance.now();
    const step = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.fit();
    const from = performance.now();
    const moving = this.draw(step);
    this.cost += (performance.now() - from - this.cost) * 0.05;
    if (this.cost > 26) this.lite = true;
    this.calm = moving ? 0 : this.calm + step;
    const nothing = this.seats.size === 0 && !this.main && !this.camera && this.scene !== "pause";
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
    if (this.main) this.paint(this.main, this.boxes.main, this.scene === "cote" || this.seats.size > 0 || this.main instanceof HTMLImageElement);
    if (this.camera) this.paint(this.camera, this.boxes.camera, false, this.seats.size === 0 && this.boxes.camera.r > 0.02);
    if (this.seats.size > 0 && this.paintPeople(ease)) moving = true;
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

  /** Chacun à sa place : l'image ou le visage, le nom, et un liseré quand il parle. */
  private paintPeople(ease: number): boolean {
    const { pen, canvas } = this;
    const places = this.places();
    const unit = Math.min(canvas.width, canvas.height) / 100;
    let moving = false;
    for (const [id, goal] of places) {
      const seat = id === HOST ? this.host : this.seats.get(id);
      if (!seat) continue;
      const box = id === HOST && this.camera ? this.boxes.camera : seat.box;
      if (box === seat.box) {
        for (const key of ["x", "y", "w", "h", "r", "a"] as const) {
          const gap = goal[key] - box[key];
          if (Math.abs(gap) > 0.0015) moving = true;
          box[key] = Math.abs(gap) > 0.0015 ? box[key] + gap * ease : goal[key];
        }
      }
      if (box.a < 0.01) continue;
      const [x, y, w, h] = [box.x * canvas.width, box.y * canvas.height, box.w * canvas.width, box.h * canvas.height];
      const radius = box.r * Math.min(w, h);
      const shown = id === HOST ? this.camera : seat.view;
      if (id !== HOST && shown?.videoWidth) this.paint(shown, box, false);
      else if (!shown?.videoWidth) this.paintFace(seat, x, y, w, h, radius, box.a);
      seat.loud += (this.loudness(seat) - seat.loud) * 0.3;
      pen.save();
      pen.globalAlpha = box.a;
      if (seat.loud > 0.02) {
        pen.lineWidth = unit * (0.5 + Math.min(1, seat.loud * 3) * 0.9);
        pen.strokeStyle = seat.person.back;
        pen.beginPath();
        pen.roundRect(x + pen.lineWidth / 2, y + pen.lineWidth / 2, w - pen.lineWidth, h - pen.lineWidth, radius);
        pen.stroke();
      }
      this.paintName(seat.person, x + unit * 2, y + h - unit * 2, w - unit * 4, unit);
      pen.restore();
    }
    return moving;
  }

  private loudness({ ear }: Seat): number {
    if (!ear) return 0;
    const wave = new Uint8Array(ear.fftSize);
    ear.getByteTimeDomainData(wave);
    let sum = 0;
    for (const value of wave) sum += ((value - 128) / 128) ** 2;
    return Math.sqrt(sum / wave.length);
  }

  private paintFace({ person, face }: Seat, x: number, y: number, w: number, h: number, radius: number, alpha: number): void {
    const { pen } = this;
    const reach = Math.min(w, h) * 0.24;
    const [cx, cy] = [x + w / 2, y + h * 0.46];
    pen.save();
    pen.globalAlpha = alpha;
    pen.beginPath();
    pen.roundRect(x, y, w, h, radius);
    pen.fillStyle = person.back;
    pen.fill();
    pen.beginPath();
    pen.arc(cx, cy, reach, 0, Math.PI * 2);
    pen.fillStyle = person.front;
    pen.fill();
    if (face?.complete && face.naturalWidth) {
      pen.clip();
      const scale = Math.max((reach * 2) / face.naturalWidth, (reach * 2) / face.naturalHeight);
      pen.drawImage(face, cx - (face.naturalWidth * scale) / 2, cy - (face.naturalHeight * scale) / 2, face.naturalWidth * scale, face.naturalHeight * scale);
    } else {
      pen.fillStyle = person.back;
      pen.font = `800 ${reach * 0.9}px ${getComputedStyle(document.body).fontFamily}`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(initials(person.name), cx, cy + reach * 0.05);
    }
    pen.restore();
  }

  private paintName(person: Person, x: number, bottom: number, room: number, unit: number): void {
    const { pen, card } = this;
    const size = unit * 3.6;
    const off = person.hushed || !person.audio?.enabled;
    pen.font = `750 ${size}px ${getComputedStyle(document.body).fontFamily}`;
    pen.textBaseline = "middle";
    const sign = off ? size * 1.25 : 0;
    const width = Math.min(room, pen.measureText(person.name).width + sign + size * 1.3);
    const height = size * 1.8;
    pen.fillStyle = card.ink;
    pen.beginPath();
    pen.roundRect(x, bottom - height, width, height, height * 0.36);
    pen.fill();
    pen.fillStyle = card.paper;
    pen.fillText(person.name, x + size * 0.65, bottom - height / 2, Math.max(1, width - sign - size * 1.3));
    if (!off) return;
    // Un micro barré, en trois traits.
    const mx = x + width - size * 0.95;
    const my = bottom - height / 2;
    pen.strokeStyle = card.paper;
    pen.lineWidth = size * 0.13;
    pen.lineCap = "round";
    pen.beginPath();
    pen.roundRect(mx - size * 0.16, my - size * 0.45, size * 0.32, size * 0.58, size * 0.16);
    pen.moveTo(mx - size * 0.38, my);
    pen.quadraticCurveTo(mx, my + size * 0.62, mx + size * 0.38, my);
    pen.moveTo(mx - size * 0.45, my - size * 0.45);
    pen.lineTo(mx + size * 0.45, my + size * 0.5);
    pen.stroke();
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
      // Une vidéo de l'appareil s'entend aussi chez celui qui la montre (`wire`).
      this.extraNode = audio.createMediaElementSource(source);
    }
    this.wire();
  }

  private sound(): AudioContext {
    this.audio ??= new AudioContext({ sampleRate: 48_000 });
    void this.audio.resume().catch(() => undefined);
    return this.audio;
  }

  private wire(): void {
    this.wires.forEach((node) => node.disconnect());
    this.wires = [];
    this.micNode?.disconnect();
    this.micNode = null;
    const guests = [...this.seats.values()].filter((seat) => seat.person.audio && !seat.person.hushed);
    if (!this.extraNode && this.seats.size === 0) return this.out.audio(this.mic, new Map());
    const audio = this.sound();
    this.bus ??= audio.createMediaStreamDestination();
    // À plusieurs, un pic de voix ne doit pas saturer tout le direct.
    const tame = audio.createDynamicsCompressor();
    tame.threshold.value = -14;
    tame.ratio.value = 4;
    tame.connect(this.bus);
    this.wires.push(tame);
    const returns = new Map<string, MediaStreamTrack>();
    for (const id of [...this.returns.keys()]) if (!this.seats.has(id)) this.returns.delete(id);
    for (const id of this.seats.keys()) {
      const back = this.returns.get(id) ?? audio.createMediaStreamDestination();
      this.returns.set(id, back);
      returns.set(id, back.stream.getAudioTracks()[0]);
    }
    const feed = (node: AudioNode, except?: string) => {
      node.connect(tame);
      for (const [id, back] of this.returns) if (id !== except) node.connect(back);
    };
    this.extraNode?.disconnect();
    if (this.extraNode) feed(this.extraNode);
    if (this.extraNode instanceof MediaElementAudioSourceNode) this.extraNode.connect(audio.destination);
    if (this.mic) {
      this.micNode = audio.createMediaStreamSource(new MediaStream([this.mic]));
      feed(this.micNode);
      if (this.host) this.host.ear = this.listen(audio, this.micNode);
    }
    for (const seat of guests) {
      const node = audio.createMediaStreamSource(new MediaStream([seat.person.audio!]));
      feed(node, seat.person.id);
      seat.ear = this.listen(audio, node);
      this.wires.push(node);
    }
    for (const seat of this.seats.values()) if (!guests.includes(seat)) seat.ear = null;
    const [mixed] = this.bus.stream.getAudioTracks();
    mixed.contentHint = "music";
    this.out.audio(mixed, returns);
  }

  private listen(audio: AudioContext, node: AudioNode): AnalyserNode {
    const ear = audio.createAnalyser();
    ear.fftSize = 512;
    node.connect(ear);
    return ear;
  }

  close(): void {
    this.stopClock?.();
    this.stopClock = null;
    this.camera?.remove();
    if (this.mainTrack && this.main instanceof HTMLVideoElement) this.main.remove();
    this.woven?.stop();
    for (const seat of this.seats.values()) seat.view?.remove();
    this.seats.clear();
    this.wires.forEach((node) => node.disconnect());
    this.micNode?.disconnect();
    this.extraNode?.disconnect();
    void this.audio?.close().catch(() => undefined);
  }
}
