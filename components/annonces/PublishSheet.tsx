"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NewEventSheet } from "@/components/agenda/NewEventSheet";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { OfferForm } from "@/components/offers/OfferForm";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { forgetAnnonces } from "@/lib/annonces/client";

type Choice = "offre" | "hackathon" | "evenement" | "projet";
const CHOICES: { id: Choice; label: string; hint: string; icon: FxIconName; tone: number }[] = [
  { id: "offre", label: "Une offre", hint: "Stage, alternance, emploi ou mission", icon: "brief", tone: 2 },
  { id: "hackathon", label: "Un hackathon", hint: "Les équipes se forment sur DevNet", icon: "trophy", tone: 4 },
  { id: "evenement", label: "Un rendez-vous", hint: "Atelier, rencontre ou direct", icon: "cal", tone: 1 },
  { id: "projet", label: "Un projet qui recrute", hint: "Dis quels profils te manquent", icon: "fork", tone: 6 },
];

/** Choisir ce qu'on annonce, puis remplir le formulaire qui existe déjà. */
export function PublishSheet({ me, first = null, onClose, onDone }: { me: string; first?: Choice | null; onClose: () => void; onDone: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [choice, setChoice] = useState<Choice | null>(first);

  if (choice === "offre") {
    return <OfferForm me={me} offer={null} onClose={onClose} onSaved={(id) => { forgetAnnonces(); router.push(`/offres/${id}`); }} />;
  }
  if (choice === "hackathon" || choice === "evenement") {
    return (
      <NewEventSheet
        me={me}
        day={null}
        preset={choice === "hackathon" ? { kind: "hackathon" } : {}}
        onClose={onClose}
        onCreated={() => {
          forgetAnnonces();
          toast("C’est annoncé");
          onDone();
        }}
      />
    );
  }
  return (
    <Sheet open onClose={onClose} title="Publier une annonce">
      <ul className="an-c">
        {CHOICES.map((one) => (
          <li key={one.id}>
            <button type="button" onClick={() => (one.id === "projet" ? router.push("/projects?nouveau=1") : setChoice(one.id))}>
              <span style={{ "--bgc": `var(--av-${one.tone})`, "--fgc": `var(--av-${one.tone}-fg)` } as React.CSSProperties}><FxIcon name={one.icon} size={24} /></span>
              <b>{one.label}</b>
              <small>{one.hint}</small>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
