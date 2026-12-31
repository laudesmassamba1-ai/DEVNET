/**
 * Les extraits de musique disponibles pour un statut.
 *
 * Chaque piste est un fichier local de `public/music` : aucun service externe
 * n'est appelé pour choisir une musique, et le statut reste lisible hors
 * ligne. Les morceaux durent une vingtaine de secondes — un extrait, pas un
 * album.
 */
export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  url: string;
  /** Durée approximative en secondes, pour l'affichage avant lecture. */
  duration: number;
  /** Couleur de fond de la carte (jeton de thème). */
  tone: string;
};

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: "nuit-calme",
    title: "Nuit calme",
    artist: "DevNet Studio",
    url: "/music/nuit-calme.mp3",
    duration: 24,
    tone: "1",
  },
  {
    id: "matin-leger",
    title: "Matin léger",
    artist: "DevNet Studio",
    url: "/music/matin-leger.mp3",
    duration: 24,
    tone: "2",
  },
  {
    id: "route-ouverte",
    title: "Route ouverte",
    artist: "DevNet Studio",
    url: "/music/route-ouverte.mp3",
    duration: 24,
    tone: "4",
  },
  {
    id: "etincelles",
    title: "Étincelles",
    artist: "DevNet Studio",
    url: "/music/etincelles.mp3",
    duration: 24,
    tone: "5",
  },
];

export function musicTrackById(id: string): MusicTrack | null {
  return MUSIC_TRACKS.find((track) => track.id === id) ?? null;
}
