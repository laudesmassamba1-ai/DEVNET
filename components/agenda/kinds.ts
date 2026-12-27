import type { FxIconName } from "@/components/flamme/FxIcon";
import type { StickerTone } from "@/components/flamme/Sticker";
import type { EventKind } from "@/lib/types";

/** Un genre de rendez-vous : son mot, son pictogramme, sa couleur. */
export const EVENT_KINDS: Record<EventKind, { label: string; plural: string; icon: FxIconName; tone: StickerTone }> = {
  direct: { label: "Direct", plural: "Directs", icon: "video", tone: 3 },
  tache: { label: "Tâche", plural: "Mes tâches", icon: "todo", tone: 5 },
  atelier: { label: "Atelier", plural: "Ateliers", icon: "code", tone: 2 },
  rencontre: { label: "Rencontre", plural: "Rencontres", icon: "users", tone: 1 },
  hackathon: { label: "Hackathon", plural: "Hackathons", icon: "zap", tone: 4 },
};
