"use client";

import { useState } from "react";
import { FlairTag } from "@/components/communities/FlairTag";
import { GuideText } from "@/components/communities/Guides";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { Switch } from "@/components/messages/Rows";
import { useToast } from "@/components/Toast";
import { plainError } from "@/lib/api/call";
import { dropPart, orderParts, savePart, type Part } from "@/lib/communities-team";
import { focusOnMount } from "@/lib/focus-on-mount";
import type { CommunityFlair, CommunityGuide, CommunityRule } from "@/lib/types";

type Row = { id: string; position: number };

/** Une liste qu'on écrit et qu'on range : règles, étiquettes, guides. */
function Shelf<T extends Row>({ api, table, rows, max, add, empty, name, line, form }: {
  api: CommunityApi; table: Part; rows: T[]; max: number; add: string; empty: string; name: (row: T) => string; line: (row: T) => React.ReactNode;
  form: (row: T | null, done: (values: Record<string, unknown>) => void, busy: boolean) => React.ReactNode;
}) {
  const toast = useToast();
  const [open, setOpen] = useState<T | "new" | null>(null);
  const [dropping, setDropping] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(work: Promise<string | null>, said?: string) {
    setBusy(true);
    const error = await work;
    await api.reloadParts();
    setBusy(false);
    if (error) return toast(plainError(error, "Ça n'a pas été gardé, réessaie"), "err");
    if (said) toast(said);
    setOpen(null); setDropping("");
  }
  const move = (at: number, by: number) => {
    const next = [...rows];
    const [one] = next.splice(at, 1);
    next.splice(at + by, 0, one);
    void run(orderParts(table, next));
  };
  if (open) {
    const row = open === "new" ? null : open;
    return <div className="fm">{form(row, (values) => void run(savePart(table, api.place!.id, row ? { ...values, id: row.id } : { ...values, position: (rows.at(-1)?.position ?? 0) + 1 }), "C'est enregistré"), busy)}<button type="button" className="ev-b" onClick={() => setOpen(null)}>Annuler</button></div>;
  }
  return (
    <div className="sh" aria-busy={busy}>
      <button type="button" className="ev-cta" disabled={rows.length >= max} onClick={() => setOpen("new")}>{add}</button>
      {rows.length === 0 ? <p className="lvs-note">{empty}</p> : null}
      <ul>
        {rows.map((row, at) => (
          <li key={row.id} className="cm-row">
            <button type="button" className="sh-c" onClick={() => setOpen(row)}>{line(row)}</button>
            <button type="button" className="ib" aria-label={`Monter ${name(row)}`} disabled={busy || at === 0} onClick={() => move(at, -1)}><FxIcon name="up" size={18} /></button>
            <button type="button" className="ib" aria-label={`Descendre ${name(row)}`} disabled={busy || at === rows.length - 1} onClick={() => move(at, 1)}><FxIcon name="down" size={18} /></button>
            <button type="button" className="ib" aria-label={`Supprimer ${name(row)}`} aria-expanded={dropping === row.id} onClick={() => setDropping(dropping === row.id ? "" : row.id)}><FxIcon name="trash" size={18} /></button>
            {dropping === row.id ? <p className="sh-ask"><span>Supprimer « {name(row)} » ?</span><button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(dropPart(table, row.id), "Supprimé")}>Supprimer</button></p> : null}
          </li>
        ))}
      </ul>
      {rows.length >= max ? <p className="lvs-note">{max} au plus.</p> : null}
    </div>
  );
}

export function RulesPanel({ api }: { api: CommunityApi }) {
  return <Shelf<CommunityRule> api={api} table="community_rules" rows={api.parts.rules} max={15} add="Ajouter une règle" empty="Aucune règle. Elles s'affichent à côté du fil, à l'arrivée d'un membre et quand on signale."
    name={(row) => row.title} line={(row) => <span>{row.title}</span>} form={(row, done, busy) => <TextForm row={row} titleLabel="La règle" titleMax={100} bodyLabel="Précision" bodyMax={500} rows={3} optional busy={busy} onDone={done} />} />;
}
export function GuidesPanel({ api }: { api: CommunityApi }) {
  return <Shelf<CommunityGuide> api={api} table="community_pages" rows={api.parts.guides} max={30} add="Écrire un guide" empty="Aucun guide. C'est l'endroit pour les réponses qu'on redonne souvent."
    name={(row) => row.title} line={(row) => <span>{row.title}</span>} form={(row, done, busy) => <TextForm row={row} titleLabel="Titre" titleMax={100} bodyLabel="Texte" bodyMax={20_000} rows={12} preview busy={busy} onDone={done} />} />;
}
function TextForm({ row, titleLabel, titleMax, bodyLabel, bodyMax, rows, optional = false, preview = false, busy, onDone }: { row: { title: string; body: string } | null; titleLabel: string; titleMax: number; bodyLabel: string; bodyMax: number; rows: number; optional?: boolean; preview?: boolean; busy: boolean; onDone: (values: Record<string, unknown>) => void }) {
  const [title, setTitle] = useState(row?.title ?? "");
  const [body, setBody] = useState(row?.body ?? "");
  const [seeing, setSeeing] = useState(false);
  return (
    <>
      <label>{titleLabel}<input className="cx-in" ref={focusOnMount} value={title} maxLength={titleMax} onChange={(e) => setTitle(e.target.value)} /></label>
      {preview ? <div className="cx-seg" role="group" aria-label="Écrire ou relire"><SlideMark on={String(seeing)} /><button type="button" aria-pressed={!seeing} onClick={() => setSeeing(false)}>Écrire</button><button type="button" aria-pressed={seeing} onClick={() => setSeeing(true)}>Relire</button></div> : null}
      {seeing ? <GuideText body={body} /> : <label>{bodyLabel}<textarea className="cx-in" rows={rows} maxLength={bodyMax} value={body} placeholder={optional ? "Facultatif" : preview ? "# Un titre\nDu texte, des listes avec -, du code entre ```" : ""} onChange={(e) => setBody(e.target.value)} /></label>}
      <button type="button" className="ev-cta" disabled={busy || title.trim().length < 2 || (!optional && !body.trim())} onClick={() => onDone({ title: title.trim(), body: body.trim() })}>Enregistrer</button>
    </>
  );
}

const KINDS = { post: { add: "Nouvelle étiquette", empty: "Aucune étiquette de publication. Elles servent à trier le fil." }, member: { add: "Nouvelle étiquette", empty: "Aucune étiquette de membre. Chacun en choisit une, affichée à côté de son nom." } };
export function FlairsPanel({ api }: { api: CommunityApi }) {
  const [kind, setKind] = useState<CommunityFlair["kind"]>("post");
  return (
    <div className="fm">
      <div className="cx-seg" role="group" aria-label="Type d'étiquette"><SlideMark on={kind} /><button type="button" aria-pressed={kind === "post"} onClick={() => setKind("post")}>Publications</button><button type="button" aria-pressed={kind === "member"} onClick={() => setKind("member")}>Membres</button></div>
      <Shelf<CommunityFlair> key={kind} api={api} table="community_flairs" rows={api.parts.flairs.filter((one) => one.kind === kind)} max={20} {...KINDS[kind]}
        name={(row) => row.name} line={(row) => <><FlairTag flair={row} />{row.staff_only ? <small>Équipe seulement</small> : null}</>}
        form={(row, done, busy) => <FlairForm row={row} busy={busy} onDone={(values) => done({ ...values, kind })} />} />
    </div>
  );
}
const TONES = ["Sans couleur", "Vert", "Ciel", "Rose", "Ambre", "Dragée", "Brique"];
function FlairForm({ row, busy, onDone }: { row: CommunityFlair | null; busy: boolean; onDone: (values: Record<string, unknown>) => void }) {
  const [name, setName] = useState(row?.name ?? "");
  const [tone, setTone] = useState(row?.tone ?? 0);
  const [staff_only, setStaffOnly] = useState(row?.staff_only ?? false);
  return (
    <>
      <p className="cm-see">{name.trim() ? <FlairTag flair={{ name, tone }} /> : null}</p>
      <label>Nom<input className="cx-in" ref={focusOnMount} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>
      <fieldset className="cx"><legend>Couleur</legend><div className="rl-t">{TONES.map((label, i) => <button key={label} type="button" aria-label={label} aria-pressed={tone === i} onClick={() => setTone(i)}><i className="rl-dot" data-tone={i || undefined} /></button>)}</div></fieldset>
      <Switch label="Réservée à l'équipe" say="Les membres la voient sans pouvoir la choisir" on={staff_only} onChange={setStaffOnly} />
      <button type="button" className="ev-cta" disabled={busy || !name.trim()} onClick={() => onDone({ name: name.trim(), tone, staff_only })}>Enregistrer</button>
    </>
  );
}
