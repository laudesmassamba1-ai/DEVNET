"use client";

import Link from "next/link";
import { Fragment, useContext, useMemo, useState, type ReactNode } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import { HouseEmojis, HouseRoles, onlyHouse, useHouseText } from "@/components/messages/HouseEmojis";
import { useToast } from "@/components/Toast";
import { fold } from "@/lib/fold";
import { blocks, onlyEmojis, type Run } from "@/lib/message-format";
import { EVERYONE } from "@/lib/message-thread";
import { splitContent } from "@/lib/text";

/** Le mot cherché, marqué là où il apparaît. */
function marked(text: string, found: string): ReactNode {
  const needle = fold(found.trim()).split(/\s+/)[0];
  const at = needle ? fold(text).indexOf(needle) : -1;
  if (at < 0) return text;
  return <>{text.slice(0, at)}<mark className="ms-hit">{text.slice(at, at + needle.length)}</mark>{marked(text.slice(at + needle.length), found)}</>;
}

/** Ce qu'on a caché se découvre d'un appui. */
function Hidden({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" className="ms-hidden" data-open={open} aria-label={open ? undefined : "Texte caché, touche pour lire"} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
      <span aria-hidden={!open}>{children}</span>
    </button>
  );
}

export function CodePart({ text, lang }: { text: string; lang?: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <span className="ms-code">
      <span className="ms-code__top">
        <span>{lang || "code"}</span>
        <button type="button" aria-label="Copier le code" onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }, () => toast("Le code n'a pas pu être copié", "err"));
        }}><FxIcon name={copied ? "check" : "copy"} size={15} />{copied ? "Copié" : "Copier"}</button>
      </span>
      <code tabIndex={0}>{text}</code>
    </span>
  );
}

/** L'arobase appartient au nom cité : elle entre dans la même pastille. */
function pieces(text: string) {
  const parts = splitContent(text);
  return parts.map((part, i) => {
    if (part.mention && !part.text.startsWith("@")) return { ...part, text: `@${part.text}` };
    const next = parts[i + 1];
    return next?.mention && !next.text.startsWith("@") && part.text.endsWith("@") ? { ...part, text: part.text.slice(0, -1) } : part;
  });
}

function Runs({ runs, me, found }: { runs: Run[]; me?: string; found: string }) {
  const house = useHouseText();
  const roles = useContext(HouseRoles);
  return runs.map((run, i) => {
    if (run.kind === "code") return <code key={i} className="ms-inline">{marked(run.text, found)}</code>;
    if (run.kind === "text") {
      return pieces(run.text).map((part, k) => {
        const key = `${i}-${k}`;
        if (part.href) return <InlineExternalLink key={key} href={part.href} text={part.text} plain />;
        if (part.mention) {
          const name = fold(part.mention);
          const role = roles.get(name);
          if (role) return <b key={key} className="ms-at" data-me={role.mine}>@{role.name}</b>;
          if (name === EVERYONE) return <b key={key} className="ms-at" data-me="true">{part.text}</b>;
          return <Link key={key} href={`/u/${encodeURIComponent(part.mention)}`} className="ms-at" data-me={Boolean(me) && name === fold(me!)}>{part.text}</Link>;
        }
        if (part.tag) return <Link key={key} href={`/search?tag=${encodeURIComponent(part.tag)}`} className="dm-link">{part.text}</Link>;
        return <Fragment key={key}>{house(part.text, (text) => marked(text, found))}</Fragment>;
      });
    }
    if (!("runs" in run)) return null;
    const inner = <Runs runs={run.runs} me={me} found={found} />;
    if (run.kind === "bold") return <strong key={i}>{inner}</strong>;
    if (run.kind === "italic") return <em key={i}>{inner}</em>;
    if (run.kind === "strike") return <s key={i}>{inner}</s>;
    return <Hidden key={i}>{inner}</Hidden>;
  });
}

/** Le texte d'un message : gras, italique, code, citation, liens et personnes citées. */
export function MessageText({ text, me, found = "" }: { text: string; me?: string; found?: string }) {
  const parts = useMemo(() => blocks(text), [text]);
  const big = onlyHouse(text, useContext(HouseEmojis));
  if (onlyEmojis(text)) return <span className="ms-big">{text.trim()}</span>;
  return parts.map((part, i) => {
    if (part.kind === "code") return <CodePart key={i} text={part.text} lang={part.lang} />;
    const runs = <Runs runs={part.runs} me={me} found={found} />;
    return part.kind === "quote" ? <span key={i} className="ms-cite">{runs}</span> : <span key={i} className={big ? "ms-part hs-big" : "ms-part"}>{runs}</span>;
  });
}
