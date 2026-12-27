"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { OfferForm } from "@/components/offers/OfferForm";
import { ReportButton } from "@/components/ReportButton";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { plainError } from "@/lib/api/call";
import { answerApplication, applyTo, closeOffer, fetchOffer, isOpen, kindOf, STATES, whereOf, withdraw } from "@/lib/offers";

type Data = NonNullable<Awaited<ReturnType<typeof fetchOffer>>>;

export default function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const { profile } = useSession();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [panel, setPanel] = useState<"" | "postuler" | "modifier" | "fermer">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setData(await fetchOffer(id)), [id]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (data === undefined) return <AppShell title="Offre"><Loading label="Chargement de l’offre" /></AppShell>;
  if (data === null) return <AppShell title="Offre"><EmptyState title="Offre fermée ou supprimée" art="dort" action={<Link href="/offres" className="btn soft">Voir les offres</Link>} /></AppShell>;
  const { offer, applications } = data;
  const me = profile?.id;
  const mine = offer.author_id === me;
  const kind = kindOf(offer.kind);
  const sent = applications.find((one) => one.user_id === me);
  const open = isOpen(offer);

  async function act(run: Promise<string | null>, said: string) {
    setBusy(true);
    const error = await run;
    setBusy(false);
    if (error) return toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    setPanel("");
    toast(said);
    await load();
  }
  return (
    <AppShell title={offer.title}>
      <article className="ofd">
        <header style={{ "--bgc": `var(--av-${kind.tone})`, "--fgc": `var(--av-${kind.tone}-fg)` } as React.CSSProperties}>
          <span>{kind.label}{open ? "" : ", fermée"}</span>
          <h1 className="disp">{offer.title}</h1>
          <p>{offer.company}</p>
        </header>
        <ul className="ofd-f">
          <li><FxIcon name="pin" size={19} /> {whereOf(offer)}</li>
          {offer.pay ? <li><FxIcon name="award" size={19} /> {offer.pay}</li> : null}
          {offer.stack.length ? <li><FxIcon name="code" size={19} /> {offer.stack.join(", ")}</li> : null}
          {open ? <li><FxIcon name="timer" size={19} /> Jusqu’au {new Date(offer.closes_at).toLocaleDateString("fr", { day: "numeric", month: "long" })}</li> : null}
          {offer.author ? <li><Avatar name={offer.author.prenom} handle={offer.author.pseudo} src={offer.author.avatar_url} color={offer.author.avatar_color} px={24} /><Link href={`/u/${offer.author.pseudo}`}>Publiée par {offer.author.prenom}</Link></li> : null}
        </ul>
        <p className="ofd-t">{offer.description}</p>
        {mine ? (
          <div className="pg-top">
            <button type="button" className="btn soft" onClick={() => setPanel("modifier")}><FxIcon name="edit" size={18} /> Modifier</button>
            {open ? <button type="button" className="btn soft" onClick={() => setPanel("fermer")}>Fermer l’offre</button> : null}
          </div>
        ) : (
          <div className="pg-top">
            {sent ? <span className="ofd-s" data-state={sent.state}><FxIcon name={sent.state === "retenue" ? "check" : "send"} size={18} /> Candidature {STATES[sent.state].toLowerCase()}</span> : open ? <button type="button" className="btn pri" onClick={() => setPanel("postuler")}><FxIcon name="send" size={18} /> Postuler avec mon profil</button> : null}
            {sent?.state === "envoyee" && me ? <button type="button" className="btn soft" disabled={busy} onClick={() => void act(withdraw(offer.id, me), "Candidature retirée")}>Retirer</button> : null}
            {sent?.state === "retenue" && offer.author ? <Link className="btn soft" href={`/messages?to=${offer.author.pseudo}`}><FxIcon name="msg" size={18} /> Écrire à {offer.author.prenom}</Link> : null}
            {offer.apply_url && open ? <a className="btn soft" href={offer.apply_url} target="_blank" rel="noopener noreferrer nofollow"><FxIcon name="link" size={18} /> Site de l’offre</a> : null}
            <ReportButton me={me ?? null} targetId={offer.author_id} targetType="user" targetLabel="cette offre" targetAuthorId={offer.author_id} className="btn" />
          </div>
        )}
        {mine ? (
          <section className="ofd-c">
            <h2 className="disp">{applications.length === 0 ? "Aucune candidature" : `${applications.length} candidature${applications.length > 1 ? "s" : ""}`}</h2>
            <ul>
              {applications.map((one) => (
                <li key={one.user_id}>
                  <div><Avatar name={one.person?.prenom} handle={one.person?.pseudo} src={one.person?.avatar_url} color={one.person?.avatar_color} px={46} />
                    <span><Link href={`/u/${one.person?.pseudo}`}><b>{one.person?.prenom ?? "Compte supprimé"}</b></Link><small>{[one.person?.filiere, one.person?.niveau].filter(Boolean).join(", ")}</small></span></div>
                  {one.note ? <p>{one.note}</p> : null}
                  <div className="sec-b">
                    {one.person ? <Link className="ev-b" href={`/u/${one.person.pseudo}/cv`}>CV</Link> : null}
                    {one.state === "envoyee" ? <>
                      <button type="button" className="ev-b" data-kind="or" disabled={busy} onClick={() => void act(answerApplication(offer.id, one.user_id, true).then((res) => res.error), "Candidature retenue, la personne est prévenue")}>Retenir</button>
                      <button type="button" className="ev-b" disabled={busy} onClick={() => void act(answerApplication(offer.id, one.user_id, false).then((res) => res.error), "Réponse envoyée")}>Ne pas retenir</button>
                    </> : <span className="ofd-s" data-state={one.state}>{STATES[one.state]}</span>}
                    {one.state === "retenue" && one.person ? <Link className="ev-b" href={`/messages?to=${one.person.pseudo}`}>Écrire</Link> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : <p className="ofd-w">Une offre sérieuse ne te demande jamais d’argent. Signale celles qui le font.</p>}
      </article>
      <Sheet open={panel === "postuler"} onClose={() => setPanel("")} title="Postuler" footer={<button type="button" className="ev-cta" disabled={busy || !me} onClick={() => void act(applyTo(offer.id, me!, note), "Candidature envoyée")}>Envoyer ma candidature</button>}>
        <div className="fm">
          <p className="lvs-note">{offer.company} verra ton profil et ton <Link href={`/u/${profile?.pseudo}/cv`} target="_blank" rel="noopener">CV DevNet</Link>.</p>
          <label>Ton message (facultatif)<textarea className="cx-in" rows={6} maxLength={1500} value={note} placeholder="Pourquoi cette offre, ce que tu sais faire, tes dates" onChange={(e) => setNote(e.target.value)} /></label>
        </div>
      </Sheet>
      <Sheet open={panel === "fermer"} onClose={() => setPanel("")} title="Fermer l’offre ?" footer={<button type="button" className="ev-cta" disabled={busy} onClick={() => void act(closeOffer(offer.id), "Offre fermée")}>Fermer l’offre</button>}>
        <p className="lvs-note">Plus personne ne peut postuler. Tu gardes les candidatures reçues.</p>
      </Sheet>
      {panel === "modifier" && me ? <OfferForm me={me} offer={offer} onClose={() => setPanel("")} onSaved={() => { setPanel(""); void load(); }} /> : null}
    </AppShell>
  );
}
