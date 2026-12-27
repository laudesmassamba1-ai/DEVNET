import Link from "next/link";
import type { ReactNode } from "react";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import "./section.css";

/** Une couleur par sujet : la même partout où le sujet revient. */
export type SectionTone = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Une rubrique des réglages ou du profil : son icône, son titre, une phrase
 * si elle aide, puis le contenu. Un seul gabarit, pour que deux rubriques
 * voisines aient toujours le même air.
 */
export function Section({
  icon,
  title,
  tone,
  lead,
  aside,
  id,
  danger = false,
  children,
}: {
  icon: FxIconName;
  title: string;
  tone: SectionTone;
  lead?: ReactNode;
  aside?: ReactNode;
  id?: string;
  danger?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="dsec" id={id} data-danger={danger || undefined} aria-label={title}>
      <header className="dsec-h">
        <span className="dsec-i" data-tone={tone}><FxIcon name={icon} size={20} /></span>
        <h2>{title}</h2>
        {aside ? <span className="dsec-a">{aside}</span> : null}
      </header>
      {lead ? <p className="dsec-l">{lead}</p> : null}
      {children}
    </section>
  );
}

/** Une ligne qui mène ailleurs. */
export function SectionLink({ href, icon, label, hint }: { href: string; icon: FxIconName; label: string; hint?: string }) {
  return (
    <Link href={href} className="dsec-go">
      <FxIcon name={icon} size={20} />
      <span><b>{label}</b>{hint ? <small>{hint}</small> : null}</span>
      <FxIcon name="chev" size={18} />
    </Link>
  );
}
