/**
 * La régie de l'hôte : ses sources, ses scènes, et la diffusion.
 *
 * L'hôte choisit une scène ; la régie ouvre ce qui manque (caméra, écran,
 * fichier), compose l'image et l'envoie. Un écran déjà ouvert reste prêt quand
 * on passe à la caméra : y revenir ne redemande rien.
 */
import { LiveBroadcast } from "@/lib/live-stream";
import { updateLive } from "@/lib/lives";
import { cardColors } from "@/lib/media-kit/card";
import { captureProblem, closeFile, openCamera, openFile, openMic, openScreen, screenSupport } from "@/lib/media-kit/capture";
import { DEFAULT_INSET, Mixer, type Inset, type Scene } from "@/lib/media-kit/mixer";
import type { LiveStage } from "@/lib/types";

export type LiveScene = Scene | "voix";

export const LIVE_SCENES: { scene: LiveScene; label: string; note: string }[] = [
  { scene: "voix", label: "Voix", note: "Ton micro seul" },
  { scene: "camera", label: "Caméra", note: "Toi, plein cadre" },
  { scene: "ecran", label: "Écran", note: "Ton écran seul" },
  { scene: "duo", label: "Écran et moi", note: "Ta caméra dans un coin" },
  { scene: "cote", label: "Côte à côte", note: "L'écran et toi, séparés" },
  { scene: "pause", label: "Pause", note: "Une carte « Je reviens »" },
];

export const needsScreen = (scene: LiveScene): boolean => scene === "ecran" || scene === "duo" || scene === "cote";
const needsCamera = (scene: LiveScene): boolean => scene === "camera" || scene === "duo" || scene === "cote";
/** La base ne connaît que trois images : elle sert à la carte du direct. */
const stageOf = (scene: LiveScene): LiveStage => (scene === "voix" ? "voix" : needsScreen(scene) ? "ecran" : "camera");

export type StudioState = {
  onAir: boolean;
  muted: boolean;
  scene: LiveScene;
  camera: boolean;
  /** Ce qui est ouvert en grand. */
  source: "ecran" | "fichier" | null;
  facing: "user" | "environment";
  inset: Inset;
  preview: MediaStream | null;
  mic: MediaStreamTrack | null;
  notice: string;
  /** La scène attend un choix : ce téléphone ne filme pas son écran. */
  picking: LiveScene | null;
  busy: boolean;
};

/** La scène choisie avant l'ouverture de la salle. */
let first: LiveScene | null = null;
export function startWith(scene: LiveScene): void {
  first = scene;
}
export function firstScene(stage: LiveStage): LiveScene {
  const chosen = first ?? stage;
  first = null;
  return chosen;
}
export { stageOf };

export class LiveStudio {
  private state: StudioState = {
    onAir: false,
    muted: false,
    scene: "voix",
    camera: false,
    source: null,
    facing: "user",
    inset: DEFAULT_INSET,
    preview: null,
    mic: null,
    notice: "",
    picking: null,
    busy: false,
  };
  private readers = new Set<() => void>();
  private mixer: Mixer | null = null;
  private broadcast: LiveBroadcast | null = null;
  private camera: MediaStreamTrack | null = null;
  private screen: MediaStream | null = null;
  private file: HTMLImageElement | HTMLVideoElement | null = null;
  private sent: { audio: MediaStreamTrack | null; video: MediaStreamTrack | null } = { audio: null, video: null };

  constructor(
    private readonly liveId: string,
    private readonly me: string,
    private readonly card: { title: string; name: string },
  ) {}

  subscribe = (read: () => void): (() => void) => {
    this.readers.add(read);
    return () => this.readers.delete(read);
  };
  read = (): StudioState => this.state;

  private set(change: Partial<StudioState>): void {
    this.state = { ...this.state, ...change };
    this.readers.forEach((read) => read());
  }

  private push(): void {
    void this.broadcast?.setTracks(this.sent.audio, this.sent.video);
  }

  private stage(): Mixer {
    this.mixer ??= new Mixer(
      { ...this.card, ...cardColors() },
      {
        video: (track) => {
          this.sent.video = track;
          this.set({ preview: track ? new MediaStream([track]) : null });
          this.push();
        },
        audio: (track) => {
          this.sent.audio = track;
          this.push();
        },
      },
    );
    return this.mixer;
  }

  /** Ouvre le micro et commence. L'écran se demande d'abord : il exige un geste frais. */
  async start(scene: LiveScene): Promise<void> {
    if (this.state.busy || this.state.onAir) return;
    this.set({ busy: true, notice: "" });
    if (needsScreen(scene) && !(await this.openMain(scene))) return this.set({ busy: false });
    let mic: MediaStreamTrack;
    try {
      mic = await openMic();
    } catch (error) {
      return this.set({ busy: false, notice: captureProblem(error, "micro") });
    }
    this.broadcast = new LiveBroadcast(this.liveId, this.me);
    this.set({ onAir: true, busy: false, mic });
    this.stage().setMic(mic);
    if (scene !== "voix") await this.go(scene);
  }

  async go(scene: LiveScene): Promise<void> {
    if (this.state.busy) return;
    this.set({ busy: true, notice: "" });
    const ready =
      (!needsScreen(scene) || this.state.source !== null || (await this.openMain(scene))) &&
      (!needsCamera(scene) || this.camera !== null || (await this.openLens(scene)));
    if (ready) this.show(scene);
    this.set({ busy: false });
  }

  private show(scene: LiveScene): void {
    const mixer = this.stage();
    if (scene === "voix") {
      this.closeLens();
      this.closeMain();
    }
    mixer.setScene(scene === "voix" ? "camera" : scene);
    const before = this.state.scene;
    this.set({ scene });
    if (stageOf(before) !== stageOf(scene)) void updateLive(this.liveId, { stage: stageOf(scene) });
  }

  private async openMain(scene: LiveScene): Promise<boolean> {
    if (screenSupport() !== "oui") {
      this.set({ picking: scene });
      return false;
    }
    try {
      const screen = await openScreen();
      this.closeMain();
      this.screen = screen;
      const [image] = screen.getVideoTracks();
      // « Arrêter le partage », côté navigateur ou système.
      image.addEventListener("ended", () => {
        if (this.screen !== screen) return;
        this.closeMain();
        if (needsScreen(this.state.scene)) this.show(this.camera ? "camera" : "voix");
      });
      this.stage().setMain(image);
      if (screen.getAudioTracks().length > 0) this.stage().setExtra(screen);
      this.set({ source: "ecran" });
      return true;
    } catch (error) {
      this.set({ notice: captureProblem(error, "ecran") });
      return false;
    }
  }

  /** Une photo ou une vidéo de l'appareil, à la place de l'écran. */
  async present(file: File): Promise<void> {
    const scene = this.state.picking ?? "duo";
    this.set({ picking: null, notice: "" });
    try {
      const shown = await openFile(file);
      this.closeMain();
      this.file = shown;
      this.stage().setMain(shown);
      if (shown instanceof HTMLVideoElement) this.stage().setExtra(shown);
      this.set({ source: "fichier" });
      if (this.state.onAir) await this.go(scene);
      else await this.start(scene);
    } catch (error) {
      this.set({ notice: captureProblem(error, "fichier") });
    }
  }

  stopPicking(): void {
    this.set({ picking: null });
  }

  /** Demande un autre écran ou un autre fichier sans quitter la scène. */
  async change(): Promise<void> {
    const { scene } = this.state;
    if (await this.openMain(needsScreen(scene) ? scene : "duo")) this.show(needsScreen(scene) ? scene : "duo");
  }

  private async openLens(scene: LiveScene, facing = this.state.facing): Promise<boolean> {
    try {
      const track = await openCamera(facing);
      this.camera?.stop();
      this.camera = track;
      track.addEventListener("ended", () => {
        if (this.camera === track) this.toggleCamera();
      });
      this.stage().setCamera(track);
      this.set({ camera: true, facing });
      return true;
    } catch (error) {
      this.set({ notice: captureProblem(error, "camera") });
      // L'écran part quand même : mieux vaut lui sans visage que rien.
      if (scene !== "camera" && this.state.source) this.show("ecran");
      return false;
    }
  }

  toggleCamera(): void {
    if (!this.camera) return void this.go(this.state.source ? "duo" : "camera");
    this.closeLens();
    if (needsCamera(this.state.scene)) this.show(this.state.source ? "ecran" : "voix");
  }

  /** Un téléphone n'ouvre qu'une caméra : l'ancienne s'arrête avant. */
  async flip(): Promise<void> {
    if (!this.camera || this.state.busy) return;
    this.set({ busy: true });
    const old = this.camera;
    const { facing, scene } = this.state;
    this.camera = null;
    old.stop();
    if (!(await this.openLens(scene, facing === "user" ? "environment" : "user"))) await this.openLens(scene, facing);
    this.set({ busy: false });
  }

  /** Avec la caméra arrière, on montre ce qu'on a devant soi. */
  async rear(): Promise<void> {
    this.set({ picking: null, facing: "environment" });
    if (this.state.onAir) await this.go("camera");
    else await this.start("camera");
  }

  toggleMic(): void {
    const { mic, muted } = this.state;
    if (!mic) return;
    mic.enabled = muted;
    this.set({ muted: !muted });
  }

  setInset(change: Partial<Inset>): void {
    const inset = { ...this.state.inset, ...change };
    this.mixer?.setInset(inset);
    this.set({ inset });
  }

  insetBox() {
    return this.mixer?.insetBox() ?? null;
  }

  private closeLens(): void {
    const old = this.camera;
    this.camera = null;
    old?.stop();
    this.mixer?.setCamera(null);
    this.set({ camera: false });
  }

  private closeMain(): void {
    this.mixer?.setMain(null);
    this.mixer?.setExtra(null);
    this.screen?.getTracks().forEach((track) => track.stop());
    this.screen = null;
    if (this.file) closeFile(this.file);
    this.file = null;
    this.set({ source: null });
  }

  close(): void {
    this.broadcast?.close();
    this.broadcast = null;
    this.closeLens();
    this.closeMain();
    this.mixer?.close();
    this.mixer = null;
    this.state.mic?.stop();
    this.readers.clear();
  }
}
