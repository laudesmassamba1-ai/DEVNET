"use client";

import { useState } from "react";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { Go, Switch } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { communitiesChanged, leaveCommunity, ROLE_LABEL, setMine } from "@/lib/communities";

/** Mon étiquette parmi celles que l'équipe propose. */
export function MyFlair({ api, me }: { api: CommunityApi; me: string }) {
  const toast = useToast();
  const { place, mine, parts, staff } = api;
  const flairs = parts.flairs.filter((one) => one.kind === "member" && (staff || !one.staff_only));
  if (!place || !mine || flairs.length === 0) return null;
  const pick = (id: string) => {
    const was = mine.flair_id;
    const flair_id = was === id ? null : id;
    api.changeMine({ flair_id });
    void setMine(place.id, me, { flair_id }).then((error) => { if (error) { api.changeMine({ flair_id: was }); toast("Étiquette non gardée, réessaie", "err"); } });
  };
  return (
    <fieldset className="cx"><legend>Ton étiquette</legend>
      <div className="cm-flairs">{flairs.map((one) => <button key={one.id} type="button" data-tone={one.tone || undefined} aria-pressed={mine.flair_id === one.id} onClick={() => pick(one.id)}>{one.name}</button>)}</div>
      <p className="lvs-note">Elle s&apos;affiche à côté de ton nom dans {place.name}.</p>
    </fieldset>
  );
}

/** Ce qui me regarde : mon étiquette, les alertes, et la sortie. */
export function Mine({ api, me, onNotify, onClose, onLeft }: { api: CommunityApi; me: string; onNotify: () => void; onClose: () => void; onLeft: () => void }) {
  const toast = useToast();
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const { place, mine, owner } = api;
  if (!place || !mine) return null;
  async function leave() {
    setBusy(true);
    const { error } = await leaveCommunity(place!.id, me);
    setBusy(false);
    if (error) return toast("Tu n'as pas pu sortir, réessaie", "err");
    communitiesChanged();
    toast(`Tu as quitté ${place!.name}`);
    onLeft();
  }
  return (
    <Sheet open onClose={onClose} title={place.name}>
      <div className="fm">
        <p className="lvs-note">{ROLE_LABEL[mine.role]}</p>
        <MyFlair api={api} me={me} />
        <Switch label="Nouvelles publications" say="Une notification à chaque publication" on={mine.notify} onChange={onNotify} />
        {owner ? <p className="lvs-note">Tu as créé cette communauté. Pour partir, donne-la d&apos;abord à quelqu&apos;un depuis la liste des membres.</p> : leaving ? (
          <div className="fm"><p className="lvs-note">Tes publications et tes commentaires restent. {place.visibility === "private" ? "Pour revenir, il faudra une invitation ou l'accord de l'équipe." : "Tu pourras revenir quand tu veux."}</p><button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void leave()}>Quitter {place.name}</button></div>
        ) : <div className="ms-gos"><Go danger icon="logout" label="Quitter la communauté" onClick={() => setLeaving(true)} /></div>}
      </div>
    </Sheet>
  );
}

/** À l'arrivée : le mot de l'équipe, les règles, et de quoi se présenter. */
export function Welcome({ api, me, onClose }: { api: CommunityApi; me: string; onClose: () => void }) {
  const { place, parts } = api;
  if (!place) return null;
  return (
    <Sheet open onClose={onClose} title={`Bienvenue dans ${place.name}`} footer={<button type="button" className="ev-cta" onClick={onClose}>Voir les publications</button>}>
      <div className="fm">
        {place.welcome ? <p className="cm-hello">{place.welcome}</p> : null}
        {parts.rules.length > 0 ? <section><h3>Règles</h3><ol className="cm-short">{parts.rules.map((one) => <li key={one.id}>{one.title}</li>)}</ol></section> : null}
        <MyFlair api={api} me={me} />
      </div>
    </Sheet>
  );
}
