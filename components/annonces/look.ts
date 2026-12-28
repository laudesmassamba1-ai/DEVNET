import { EVENT_KINDS } from "@/components/agenda/kinds";
import type { FxIconName } from "@/components/flamme/FxIcon";
import type { Annonce, Nature } from "@/lib/annonces/model";
import { kindOf, OFFER_KINDS, type OfferKind } from "@/lib/offers";
import type { EventKind } from "@/lib/types";

type Look = { label: string; icon: FxIconName; tone: number };

export const NATURES: { id: Nature; label: string }[] = [
  { id: "offre", label: "Offres" },
  { id: "hackathon", label: "Hackathons" },
  { id: "evenement", label: "Rendez-vous" },
  { id: "projet", label: "Projets" },
];

/** Le mot, l'icône et la couleur d'une annonce, les mêmes que sur sa page. */
export function lookOf(one: Pick<Annonce, "nature" | "kind">): Look {
  if (one.nature === "offre") {
    const known = OFFER_KINDS.some((kind) => kind.id === one.kind);
    const kind = kindOf(known ? (one.kind as OfferKind) : "emploi");
    return { label: kind.label, icon: "brief", tone: kind.tone };
  }
  if (one.nature === "projet") return { label: "Projet", icon: "fork", tone: 6 };
  const kind = EVENT_KINDS[one.kind as EventKind] ?? EVENT_KINDS.rencontre;
  return { label: kind.label, icon: one.nature === "hackathon" ? "trophy" : kind.icon, tone: kind.tone };
}
