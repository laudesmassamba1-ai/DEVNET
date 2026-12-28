"use client";

import { useState } from "react";
import { HouseArt } from "@/components/flamme/HouseArt";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { plainError } from "@/lib/api/call";
import { communitiesChanged, askCommunity, joinCommunity, type CommunityCard } from "@/lib/communities";

const until = (iso: string | null) => (iso ? `jusqu'au ${new Date(iso).toLocaleDateString("fr", { day: "numeric", month: "long" })}` : "sans date de fin");

/** Devant une communauté privée : demander, répondre à une invitation, ou savoir pourquoi c'est fermé. */
export function Gate({ card, me, onChange }: { card: CommunityCard; me: string; onChange: () => Promise<void> }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(work: Promise<string | null | undefined>, failed: string) {
    setBusy(true);
    const error = await work;
    if (error) toast(plainError(error, failed), "err");
    else { communitiesChanged(); await onChange(); }
    setBusy(false);
  }
  const cancel = async () => (await api.from("community_requests").delete().eq("community_id", card.id).eq("user_id", me)).error?.message;
  return (
    <div className="jg">
      {card.ban || card.asked ? <HouseArt file={card.ban ? "cadenas" : "dort"} /> : <GroupPhoto id={card.id} title={card.name} photo={card.photo_url} px={96} />}
      <h2 className="disp">{card.ban ? `Tu n'as plus accès à ${card.name}` : card.asked ? "Ta demande est envoyée" : card.name}</h2>
      {card.ban ? <p>L&apos;équipe t&apos;a exclu {until(card.ban.until)}{card.ban.reason ? `, pour cette raison : ${card.ban.reason}` : "."}</p>
        : card.asked ? <><p>L&apos;équipe de {card.name} te répond dans tes notifications.</p><button type="button" className="btn soft" disabled={busy} onClick={() => void run(cancel(), "Ta demande n'a pas été retirée, réessaie")}>Annuler ma demande</button></>
          : (
            <>
              {card.description ? <p>{card.description}</p> : null}
              <p>Communauté privée, {card.member_count} membre{card.member_count > 1 ? "s" : ""}.</p>
              {card.invited ? <button type="button" className="btn pri" disabled={busy} onClick={() => void run(joinCommunity(card.id, me).then((one) => one.error), "Tu n'as pas pu entrer, réessaie")}>Accepter l&apos;invitation</button> : (
                <>
                  <input className="cx-in" aria-label="Un mot pour l'équipe (facultatif)" placeholder="Un mot pour l'équipe (facultatif)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                  <button type="button" className="btn pri" disabled={busy} onClick={() => void run(askCommunity(card.id, note.trim()), "Demande non envoyée, réessaie")}>Demander à entrer</button>
                </>
              )}
            </>
          )}
    </div>
  );
}
