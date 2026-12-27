"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { QrCode } from "@/components/QrCode";
import { ShareInside } from "@/components/ShareInside";
import { Sheet } from "@/components/Sheet";
import { objectOf } from "@/lib/objects";
import { composePost } from "@/lib/ui-events";
import { LiveSheet } from "@/components/live/LiveSheet";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/components/Toast";

/**
 * Applications disponibles pour partager. Ajouter une ligne = ajouter un
 * bouton dans la liste. Chaque cible a son URI dédiée : le partage
 * mène **toujours** dans l'application choisie, jamais dans la feuille
 * système — c'est le but du choix.
 *
 * Le partage natif n'est pas dans cette liste : il n'existe pas partout,
 * et sa présence est décidée au montage (`canShareNatively`). Un bouton
 * qui échoue à l'ouverture vaut moins que pas de bouton du tout.
 */
const APPS = [
  { id: "copy", label: "Copier le lien", icon: "copy", href: "" },
  { id: "whatsapp", label: "WhatsApp", icon: "send", href: "https://wa.me/?text=" },
  { id: "telegram", label: "Telegram", icon: "send", href: "https://t.me/share/url?url=" },
  { id: "x", label: "X", icon: "globe", href: "https://twitter.com/intent/tweet?text=" },
  { id: "facebook", label: "Facebook", icon: "globe", href: "https://www.facebook.com/sharer/sharer.php?u=" },
  { id: "linkedin", label: "LinkedIn", icon: "globe", href: "https://www.linkedin.com/sharing/share-offsite/?url=" },
  { id: "reddit", label: "Reddit", icon: "link", href: "https://www.reddit.com/submit?url=" },
  { id: "email", label: "Email", icon: "send", href: "mailto:?subject=" },
] as const;

export type ShareAppId = (typeof APPS)[number]["id"];

/**
 * Copie qui fonctionne aussi là où `navigator.clipboard` n'existe pas.
 *
 * L'API presse-papiers est absente hors HTTPS, dans une iframe non
 * autorisée, ou sur un vieux WebView : c'est exactement le cas d'un lien
 * partagé depuis un téléphone en réseau local. Le repli sélectionne un
 * champ invisible et copie — le geste doit aboutir, pas seulement
 * annoncer qu'il est possible.
 */
async function copyValue(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // On tombe dans le repli.
  }

  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  url: string;
  title: string;
  /** Texte de la publication, pour « copier le texte ». */
  text?: string;
  /** Affiche aussi le code à viser avec un téléphone. */
  qr?: boolean;
}

export function ShareSheet({ open, onClose, url, title, text, qr = false }: ShareSheetProps) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState(false);
  const { profile } = useSession();
  const object = objectOf(url);

  // Capacité lue à l'initialisation, jamais réécrite : `navigator.share`
  // ne change pas pendant la vie de l'onglet. La feuille est fermée au
  // premier rendu, donc ce choix ne produit aucun écart d'hydratation
  // visible.
  const [canShareNatively] = useState(
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
  );

  async function shareNatively() {
    setBusy(true);
    try {
      await navigator.share({ title: title.slice(0, 120), text: title, url });
      toast("Partage ouvert", "ok");
      onClose();
    } catch (error) {
      // Annuler la feuille système n'est pas une panne : on ne dit rien.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast("Partage indisponible", "err");
      }
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, message: string) {
    const copied = await copyValue(value);
    toast(copied ? message : "Copie impossible. Sélectionne le lien, puis copie-le.", copied ? "ok" : "err");
    if (copied) onClose();
  }

  async function shareViaApp(appId: string) {
    setBusy(true);
    try {
      if (appId === "copy") {
        await copy(url, "Lien copié");
        return;
      }

      const app = APPS.find((a) => a.id === appId);
      if (!app) return;

      // L'URI construit un message **porteur** : X reçoit le texte et le
      // lien, WhatsApp un « texte + lien » prêts à envoyer, l'e-mail un
      // sujet et un corps. Un lien nu serait un geste sans contexte.
      const encodedTitle = encodeURIComponent(title);
      const link = encodeURIComponent(url);
      const full =
        app.id === "whatsapp"
          ? `https://wa.me/?text=${encodeURIComponent(`${title} — ${url}`)}`
          : app.id === "telegram"
            ? `https://t.me/share/url?url=${link}&text=${encodedTitle}`
            : app.id === "x"
              ? `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${link}`
              : app.id === "email"
                ? `mailto:?subject=${encodedTitle}&body=${link}`
                : `${app.href}${link}`;

      window.open(full, "_blank", "noopener,noreferrer");
      toast(`Ouvert ${app.label}`, "ok");
      onClose();
    } catch {
      toast("Partage abandonné", "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <Sheet open={open} onClose={onClose} title="Partager">
      <div className="px-(--gutter) pb-2">
        {open && object ? <ShareInside url={url} /> : null}
        {open && qr ? <div className="shq"><QrCode text={url} label={`Code vers ${title}`} /><p>Vise ce code avec un téléphone pour ouvrir la page.</p></div> : null}
        {canShareNatively ? (
          <button
            type="button"
            onClick={shareNatively}
            disabled={busy}
            className="btn-flamme mb-3 w-full"
          >
            <Icon name="share" size={14} strokeWidth={2.2} />
            Partager…
          </button>
        ) : null}

        <div className="dn-share" role="group" aria-label="Applications pour partager">
          {APPS.map((app) => (
            <button
              key={app.id}
              type="button"
              data-app={app.id}
              onClick={() => shareViaApp(app.id)}
              disabled={busy}
            >
              <span><Icon name={app.icon} size={22} strokeWidth={2} /></span>
              {app.label}
            </button>
          ))}
        </div>

        {/* Deux gestes de plus, et pas un téléchargement : la page d'une
            publication est du HTML, pas un fichier. L'ancien bouton
            « Télécharger le post » récupérait cette page et la sauvait en
            `.bin` — un fichier qui ne s'ouvre nulle part. */}
        {text ? (
          <button
            type="button"
            onClick={() => copy(text, "Texte copié")}
            disabled={busy}
            className="dn-btn-large mt-4"
          >
            <Icon name="copy" size={12} strokeWidth={2} />
            Copier le texte
          </button>
        ) : null}

        {object ? (
          <button
            type="button"
            className="dn-btn-large mt-2"
            onClick={() => {
              onClose();
              composePost(window.location.origin + object.path, router.push);
            }}
          >
            <Icon name="send" size={14} strokeWidth={2} />
            Publier sur le fil
          </button>
        ) : null}
        {profile && object && object.kind !== "direct" && object.kind !== "membre" ? (
          <button type="button" className="dn-btn-large mt-2" onClick={() => { onClose(); setTalking(true); }}>
            <Icon name="mic" size={14} strokeWidth={2} />
            En parler en direct
          </button>
        ) : null}
      </div>
    </Sheet>
    {talking && profile && object ? (
      <LiveSheet me={profile.id} about={{ path: object.path, title: title.replace(/\s+/g, " ").trim() }} onClose={() => setTalking(false)} onSchedule={() => router.push("/agenda?nouveau=direct")} />
    ) : null}
    </>
  );
}
