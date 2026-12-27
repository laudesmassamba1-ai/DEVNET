/**
 * Les voix qu'on entend : un lecteur audio par personne, hors de l'affichage.
 *
 * Elles sortaient de la vidéo de chaque tuile. Or un appel audio réserve quand
 * même une piste d'image, vide, pour le partage d'écran : une balise `video`
 * attend sa première image avant de jouer quoi que ce soit, et l'appel restait
 * muet. Réduire l'appel retirait aussi les tuiles, donc le son. Un lecteur qui
 * ne porte que la piste audio ne dépend ni de l'un ni de l'autre.
 */
type Voice = { audio: HTMLAudioElement; track: MediaStreamTrack };
type Routed = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };

export const canPickOutput = (): boolean =>
  typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

/** iPhone : un appel s'entend même quand le bouton silencieux est mis. */
function talkSession(on: boolean): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  try {
    if (session) session.type = on ? "play-and-record" : "auto";
  } catch {
    /* Safari ancien */
  }
}

export class Voices {
  private voices = new Map<string, Voice>();
  private muted = new Set<string>();
  private sink = "";
  private blocked = false;

  constructor(private readonly onBlocked: (blocked: boolean) => void = () => undefined) {}

  /** Aligne les lecteurs sur les flux reçus. Sans effet si rien n'a changé. */
  sync(streams: Record<string, MediaStream | null | undefined>): void {
    for (const id of [...this.voices.keys()]) if (!streams[id]) this.drop(id);
    for (const [id, stream] of Object.entries(streams)) {
      const track = stream?.getAudioTracks().find((item) => item.readyState === "live");
      if (track) this.put(id, track);
    }
  }

  private put(id: string, track: MediaStreamTrack): void {
    const known = this.voices.get(id);
    if (known?.track === track) return;
    if (this.voices.size === 0) talkSession(true);
    const audio: Routed = known?.audio ?? new Audio();
    audio.autoplay = true;
    audio.muted = this.muted.has(id);
    audio.srcObject = new MediaStream([track]);
    if (this.sink) void audio.setSinkId?.(this.sink).catch(() => undefined);
    this.voices.set(id, { audio, track });
    void this.play();
  }

  /** Fait sortir le son ; un navigateur qui refuse sera rappelé au prochain geste. */
  play = async (): Promise<void> => {
    const tries = await Promise.allSettled([...this.voices.values()].map(({ audio }) => audio.play()));
    const refused = tries.some((one) => one.status === "rejected" && (one.reason as Error)?.name === "NotAllowedError");
    if (refused === this.blocked) return;
    this.blocked = refused;
    const change = refused ? "addEventListener" : "removeEventListener";
    window[change]("pointerdown", this.retry, { capture: true });
    window[change]("keydown", this.retry, { capture: true });
    this.onBlocked(refused);
  };
  private retry = (): void => void this.play();

  mute(id: string, muted: boolean): void {
    if (muted) this.muted.add(id);
    else this.muted.delete(id);
    const voice = this.voices.get(id);
    if (voice) voice.audio.muted = muted;
  }

  /** Haut-parleur, casque, enceinte : là où le navigateur laisse choisir. */
  async route(deviceId: string): Promise<void> {
    this.sink = deviceId;
    await Promise.all([...this.voices.values()].map(({ audio }) => (audio as Routed).setSinkId?.(deviceId)));
  }

  private drop(id: string): void {
    const voice = this.voices.get(id);
    this.voices.delete(id);
    if (!voice) return;
    voice.audio.pause();
    voice.audio.srcObject = null;
    if (this.voices.size === 0) talkSession(false);
  }

  stop(): void {
    for (const id of [...this.voices.keys()]) this.drop(id);
    this.muted.clear();
    window.removeEventListener("pointerdown", this.retry, { capture: true });
    window.removeEventListener("keydown", this.retry, { capture: true });
    if (this.blocked) this.onBlocked(false);
    this.blocked = false;
  }
}
