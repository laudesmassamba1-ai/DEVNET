"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ExtraFields, ExtraTools, NO_EXTRAS } from "@/components/feed/ComposerExtras";
import { FxIcon } from "@/components/flamme/FxIcon";
import { LinkPreviewCard } from "@/components/LinkPreviewCard";
import { RemoteImage } from "@/components/RemoteImage";
import { useMentionSuggest } from "@/components/MentionSuggest";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { BLANK, keepSheet, publishIn, readSheet, sheetProblem, type PostSheet } from "@/lib/community-post";
import type { CommunityParts } from "@/lib/communities";
import { LANG_OPTIONS } from "@/lib/feed-composer";
import { fetchLinkPreview, normalizeUrl } from "@/lib/link-preview";
import { uploadMedia } from "@/lib/media";
import type { Community } from "@/lib/types";

const GifPicker = dynamic(() => import("@/components/GifPicker").then((m) => m.GifPicker), { ssr: false });
const FeedImageEditor = dynamic(() => import("@/components/FeedImageEditor").then((m) => m.FeedImageEditor), { ssr: false });

/** Écrire dans une communauté : texte, photo, GIF, lien, sondage, code et étiquette. */
export function Compose({ place, parts, staff, me, onClose, onPublished }: { place: Community; parts: CommunityParts; staff: boolean; me: string; onClose: () => void; onPublished: (waiting: boolean) => void }) {
  const toast = useToast();
  const [sheet, setSheet] = useState<PostSheet>(() => readSheet(place.id));
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [gifs, setGifs] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const set = (next: Partial<PostSheet>) => setSheet((prev) => ({ ...prev, ...next }));
  const mention = useMentionSuggest({ inputRef: area, value: sheet.text, onChange: (text) => set({ text }) });
  const flairs = parts.flairs.filter((one) => one.kind === "post" && (staff || !one.staff_only));
  const needsFlair = Boolean(place.flair_required) && flairs.length > 0;
  const missing = sheetProblem(sheet, needsFlair);
  useEffect(() => {
    const timer = window.setTimeout(() => keepSheet(place.id, sheet), 400);
    return () => window.clearTimeout(timer);
  }, [place.id, sheet]);

  const address = sheet.link ? normalizeUrl(sheet.link) : null;
  useEffect(() => {
    if (!address) return;
    let alive = true;
    const timer = window.setTimeout(() => void fetchLinkPreview(address).then(({ preview }) => { if (alive) setSheet((prev) => (prev.link && normalizeUrl(prev.link) === address ? { ...prev, preview } : prev)); }), 600);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [address]);

  async function attach(file: File) {
    setBusy(true);
    const sent = await uploadMedia(file);
    setBusy(false);
    if (!sent.ok) return toast(sent.error, "err");
    set({ image: { url: sent.media.url }, gif: null });
  }
  async function send() {
    if (sending || busy) return;
    if (missing) return toast(missing, "err");
    setSending(true);
    const { id, waiting, error, note } = await publishIn(place.id, me, sheet);
    setSending(false);
    if (!id) return toast(error ?? "Ta publication n'est pas partie, réessaie", "err");
    keepSheet(place.id, null);
    setSheet(BLANK);
    toast(note ?? (waiting ? "Envoyée à l'équipe, qui la relit avant de la publier" : "Publié"), note ? "err" : "ok");
    onPublished(Boolean(waiting));
  }
  const extras = { ...NO_EXTRAS, poll: sheet.poll, warning: sheet.warning };
  const reviewed = !staff && place.approval !== "libre";
  return (
    <Sheet open onClose={onClose} size="wide" title={`Publier dans ${place.name}`} footer={<button type="button" className="ev-cta" disabled={sending || busy || missing !== null} onClick={() => void send()}>{sending ? "Envoi…" : missing && needsFlair && !sheet.flair && sheet.title.trim() ? missing : "Publier"}</button>}>
      <div className="fm cm-write">
        {flairs.length > 0 ? (
          <fieldset className="cx"><legend>Étiquette{needsFlair ? "" : " (facultatif)"}</legend>
            <div className="cm-flairs">{flairs.map((one) => <button key={one.id} type="button" data-tone={one.tone || undefined} aria-pressed={sheet.flair === one.id} onClick={() => set({ flair: sheet.flair === one.id ? null : one.id })}>{one.name}</button>)}</div>
          </fieldset>
        ) : null}
        <label>Titre<input className="cx-in" value={sheet.title} maxLength={120} placeholder="Ce que tu veux dire, en une ligne" onChange={(e) => set({ title: e.target.value })} /></label>
        <div className="cm-text">
          <label>Texte<textarea ref={area} className="cx-in" rows={6} maxLength={4000} value={sheet.text} placeholder="Facultatif" onChange={(e) => set({ text: e.target.value })} onKeyDown={(e) => { mention.handleKeyDown(e); }} /></label>
          {mention.list}
        </div>
        {sheet.image || sheet.gif ? (
          <figure className="cm-pic">
            <RemoteImage src={sheet.image?.url ?? sheet.gif?.url ?? ""} alt={sheet.gif?.alt ?? "Photo jointe"} />
            <button type="button" className="ib" aria-label={sheet.image ? "Retirer la photo" : "Retirer le GIF"} onClick={() => set({ image: null, gif: null })}><FxIcon name="x" size={18} /></button>
          </figure>
        ) : null}
        {sheet.link !== null ? (
          <fieldset className="cx"><legend>Lien</legend>
            <input className="cx-in" type="url" inputMode="url" aria-label="Adresse du lien" placeholder="https://" value={sheet.link} onChange={(e) => set({ link: e.target.value, preview: null })} />
            {sheet.preview ? <LinkPreviewCard {...sheet.preview} /> : null}
          </fieldset>
        ) : null}
        {sheet.code ? (
          <fieldset className="cx"><legend>Code</legend>
            <textarea className="cx-in" data-code="" rows={8} aria-label="Code" spellCheck={false} value={sheet.code.text} onChange={(e) => set({ code: { ...sheet.code!, text: e.target.value } })} />
            <select className="cx-in" aria-label="Langage" value={sheet.code.lang} onChange={(e) => set({ code: { ...sheet.code!, lang: e.target.value } })}>{LANG_OPTIONS.map((one) => <option key={one} value={one}>{one || "Langage"}</option>)}</select>
          </fieldset>
        ) : null}
        <ExtraFields extras={extras} onChange={(next) => set({ poll: next.poll, warning: next.warning })} bare />
        <div className="cm-tools" role="group" aria-label="Ajouter">
          <label className="dn-tool" aria-busy={busy}><FxIcon name="image" size={16} />{busy ? "Envoi…" : "Photo"}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) setPhoto(file); }} /></label>
          <button type="button" className="dn-tool" onClick={() => setGifs(true)}><FxIcon name="play" size={16} />GIF</button>
          <button type="button" className="dn-tool" aria-pressed={sheet.link !== null} onClick={() => set({ link: sheet.link === null ? "" : null, preview: null })}><FxIcon name="link" size={16} />Lien</button>
          <button type="button" className="dn-tool" aria-pressed={sheet.code !== null} onClick={() => set({ code: sheet.code ? null : { text: "", lang: "" } })}><FxIcon name="code" size={16} />Code</button>
          <ExtraTools extras={extras} onChange={(next) => set({ poll: next.poll, warning: next.warning })} bare />
        </div>
        {reviewed ? <p className="lvs-note">{place.approval === "tous" ? "L'équipe relit chaque publication avant de l'afficher." : "L'équipe relit tes trois premières publications avant de les afficher."}</p> : null}
        {parts.rules.length > 0 ? <details className="cm-fold"><summary>Règles de {place.name}<FxIcon name="chev" size={17} /></summary><ol>{parts.rules.map((one) => <li key={one.id}>{one.title}</li>)}</ol></details> : null}
      </div>
      {gifs ? <GifPicker open onClose={() => setGifs(false)} onPick={(gif) => { set({ gif: { url: gif.url, alt: gif.alt }, image: null }); setGifs(false); }} /> : null}
      {photo ? <FeedImageEditor file={photo} busy={busy} onCancel={() => setPhoto(null)} onConfirm={(edited) => { setPhoto(null); void attach(edited); }} /> : null}
    </Sheet>
  );
}
