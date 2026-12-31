"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useCall } from "@/components/calls/CallContext";
import { FxIcon } from "@/components/flamme/FxIcon";
import { HouseArt } from "@/components/flamme/HouseArt";
import { GroupRail } from "@/components/groups/GroupRail";
import { JoinGate } from "@/components/groups/JoinGate";
import { ChannelForm } from "@/components/groups/salon/ChannelForm";
import { ChannelList } from "@/components/groups/salon/ChannelList";
import { ChannelSheet, SalonSearch, type ChannelView } from "@/components/groups/salon/ChannelSheet";
import { Forum } from "@/components/groups/salon/Forum";
import { MemberList, PersonSheet } from "@/components/groups/salon/People";
import { Room, type Target } from "@/components/groups/salon/Room";
import { SalonSettings, type SettingsView } from "@/components/groups/salon/SalonSettings";
import { useSalon } from "@/components/groups/salon/useSalon";
import { useThreads } from "@/components/groups/salon/useThreads";
import { VoiceRoom } from "@/components/groups/salon/VoiceRoom";
import { emojiMap, HouseEmojis, HouseRoles } from "@/components/messages/HouseEmojis";
import { ThreadSkeleton } from "@/components/messages/InboxParts";
import { Sheet } from "@/components/Sheet";
import { useSession } from "@/hooks/useSession";
import type { Person } from "@/lib/conversations";
import { fetchKeeping, type Keeping } from "@/lib/groups/admin";
import { landing, nameOfChannel, roleTag, salonAddress, shelves, type SalonChannel } from "@/lib/groups/salon";
import { fetchStickers, type StickerRowView } from "@/lib/stickers";

/** Largeurs où la discussion, puis une quatrième colonne, tiennent à côté des canaux. */
const WIDE = 960;
const EXTRA = 1240;
const CROWD = "devnet:salon-membres";

/**
 * Changer l'adresse sans ajouter de marche. On ne repasse jamais l'état tel
 * quel : Next y reconnaît le sien et ne prévient plus la page.
 */
function swapAddress(address: string): void {
  const ours = (window.history.state as { salon?: boolean } | null)?.salon;
  window.history.replaceState(ours ? { salon: true } : null, "", address);
}

/** Un salon entier. L'adresse dit quel canal, quel fil et quel message sont ouverts. */
export function Salon({ id }: { id: string }) {
  const { profile } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const me = profile?.id ?? null;
  const salon = useSalon(id, me);
  const { channels, categories, group, members, inside, rights, staff, reloadBoard } = salon;
  const person = useMemo<Person | null>(() => profile && ({ ...profile } as unknown as Person), [profile]);

  const [width, setWidth] = useState(0);
  // La coque peut arriver après nous : on mesure quand la grille se pose.
  const frame = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const wide = width >= WIDE;
  const extra = width >= EXTRA;

  const slug = params.get("c");
  const jumpTo = params.get("m");
  const asked = channels?.find((one) => one.slug === slug || one.id === slug) ?? null;
  const channel = asked ?? (wide && channels ? landing(channels, categories) : null);
  const threads = useThreads(inside && channel && channel.kind !== "vocal" ? channel.id : null);
  const threadId = asked ? params.get("fil") : null;
  const thread = threadId ? threads.byId.get(threadId) ?? null : null;

  const [stickers, setStickers] = useState<Map<string, StickerRowView>>(new Map());
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [about, setAbout] = useState<{ channel: SalonChannel; view: ChannelView } | null>(null);
  const [searching, setSearching] = useState(false);
  const [form, setForm] = useState<{ channel: SalonChannel | null; category: string | null } | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [crowd, setCrowd] = useState(() => typeof window === "undefined" || localStorage.getItem(CROWD) !== "non");
  const [crowdSheet, setCrowdSheet] = useState(false);
  const [keeping, setKeeping] = useState<Keeping | null>(null);
  useEffect(() => { void fetchStickers().then((rows) => setStickers(new Map(rows.map((one) => [one.id, one])))); }, []);

  const keeps = staff || rights.has("inviter") || rights.has("exclure");
  const loadKeeping = useCallback(async () => { if (keeps) setKeeping(await fetchKeeping(id)); }, [id, keeps]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture à l'ouverture, l'état change à la réponse
    void loadKeeping();
  }, [loadKeeping]);
  // Une notification « demande à rejoindre » ouvre directement la file.
  const wantsQueue = params.get("panneau") === "demandes";
  useEffect(() => {
    if (!wantsQueue || !rights.has("inviter")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ouverture demandée par l'adresse
    setSettings("demandes");
    swapAddress(salonAddress(id));
  }, [id, rights, wantsQueue]);

  // Entrer ou sortir d'un vocal se voit tout de suite dans la liste.
  const { phase } = useCall();
  useEffect(() => {
    if (!inside) return;
    const timer = setTimeout(() => void reloadBoard(), 600);
    return () => clearTimeout(timer);
  }, [inside, phase, reloadBoard]);

  /* ── Aller quelque part. Une marche dans l'historique par étage : liste, canal, fil. ── */
  const level = !asked ? (wide ? 1 : 0) : threadId ? 2 : 1;
  const go = useCallback((to: Target) => {
    const target = to.channel ? channels?.find((one) => one.id === to.channel) : channel;
    if (!target) return;
    const address = salonAddress(id, target.slug, to.thread, to.message);
    const next = to.thread ? 2 : 1;
    if (next > level) window.history.pushState({ salon: true }, "", address);
    else swapAddress(address);
  }, [channel, channels, id, level]);
  const back = useCallback(() => {
    const ours = (window.history.state as { salon?: boolean } | null)?.salon;
    if (ours) return window.history.back();
    swapAddress(threadId && channel ? salonAddress(id, channel.slug) : salonAddress(id));
  }, [channel, id, threadId]);

  // Alt + flèches : le canal d'avant ou d'après, comme on les voit dans la liste.
  useEffect(() => {
    if (!channels) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      const all = shelves(channels, categories).flatMap((one) => one.channels);
      const at = all.findIndex((one) => one.id === channel?.id);
      const next = all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length];
      if (!next) return;
      e.preventDefault();
      go({ channel: next.id });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [categories, channel, channels, go]);

  const emojis = useMemo(() => emojiMap(salon.emojis), [salon.emojis]);
  const roles = useMemo(() => new Map(salon.roles.map((one) => [roleTag(one.name), { name: one.name, tone: one.color ?? 0, mine: salon.mine?.role_id === one.id }])), [salon.roles, salon.mine]);

  const forum = channel?.kind === "forum";
  /** Un fil se met à côté du canal quand la place le permet ; un sujet de forum prend le canal. */
  const beside = Boolean(thread && extra && !forum);
  const showCrowd = extra && inside && crowd && !beside;
  const toggleCrowd = () => {
    if (!extra) return setCrowdSheet(true);
    if (beside) back();
    const next = beside ? true : !crowd;
    setCrowd(next);
    try { localStorage.setItem(CROWD, next ? "oui" : "non"); } catch { /* rien à retenir */ }
  };
  const waiting = keeping?.requests.length ?? 0;
  const common = { salon, me: person!, stickers, onStickerAdded: (one: StickerRowView) => setStickers((prev) => new Map(prev).set(one.id, one)), onGo: go, onPerson: setWho, onMembers: toggleCrowd, membersOpen: showCrowd };
  const outside = Boolean(me && salon.membershipLoaded && !inside);
  const lost = threadId && threads.list !== null && !thread;

  const pane = !person || !group || members === null || channels === null ? (
    <div className="feed"><ThreadSkeleton /></div>
  ) : !salon.membershipLoaded ? (
    salon.membershipError ? (
      <div className="feed">
        <div className="jg" role="alert">
          <HouseArt file="prise" />
          <h2 className="disp">Impossible de vérifier ton accès</h2>
          <p>La vérification de ton adhésion a échoué. Réessaie avant de demander à entrer.</p>
          <button type="button" className="btn soft" onClick={() => { void salon.reloadPeople(); void salon.reloadPrefs(); }}>Réessayer</button>
        </div>
      </div>
    ) : <div className="feed"><ThreadSkeleton /></div>
  ) : outside ? (
    <>
      <div className="th"><Link className="ib back" href="/groups" aria-label="Retour aux salons"><FxIcon name="back" size={24} /></Link><span className="who"><b>{group.name}</b><small>{group.member_count} membre{group.member_count > 1 ? "s" : ""}</small></span></div>
      <div className="feed"><JoinGate me={person.id} group={group} onJoined={() => { void salon.reloadPeople(); void salon.reloadChannels(); void reloadBoard(); void salon.reloadPrefs(); salon.change({ member_count: group.member_count + 1 }); }} /></div>
    </>
  ) : !channel ? null : !salon.ready ? <div className="feed"><ThreadSkeleton /></div> : channel.kind === "vocal" ? (
    <VoiceRoom salon={salon} channel={channel} me={person.id} onBack={back} onAbout={() => setAbout({ channel, view: "canal" })} onPerson={setWho} onMembers={toggleCrowd} membersOpen={showCrowd} />
  ) : thread && !beside ? (
    <Room key={`${thread.id}${jumpTo ?? ""}`} {...common} channel={channel} thread={thread} threads={threads} jumpTo={jumpTo} onBack={back} onAbout={() => undefined} />
  ) : threadId && !thread && !lost ? <div className="feed"><ThreadSkeleton /></div> : forum ? (
    <Forum key={channel.id} salon={salon} channel={channel} threads={threads} me={person} onBack={back} onOpen={(one) => go({ thread: one })} onAbout={(what) => (what === "chercher" ? setSearching(true) : setAbout({ channel, view: "canal" }))} onMembers={toggleCrowd} membersOpen={showCrowd} />
  ) : (
    <Room key={`${channel.id}${beside ? "" : jumpTo ?? ""}`} {...common} channel={channel} thread={null} threads={threads} jumpTo={beside ? null : jumpTo} onBack={back} onAbout={(what) => (what === "chercher" ? setSearching(true) : setAbout({ channel, view: what }))} />
  );

  if (group === null) {
    return (
      <AppShell title="Salon" path="~/salons">
        <div className="jg"><HouseArt file="loupe" /><h1 className="disp">Ce salon n&apos;est pas ouvert ici</h1><p>Il a été supprimé, ou il faut une invitation pour le voir.</p><Link className="btn pri" href="/groups">Voir les salons</Link></div>
      </AppShell>
    );
  }
  return (
    <AppShell title={group?.name ?? "Salon"} path={channel ? `~/salons/${channel.slug}` : "~/salons"} wide immersive>
      <HouseEmojis.Provider value={emojis}><HouseRoles.Provider value={roles}>
        <div className="comm sal" ref={frame} data-side={beside || showCrowd || undefined}>
          <GroupRail me={me} current={id} />
          <ChannelList key={id} salon={salon} openId={wide || asked ? channel?.id ?? null : null} waiting={rights.has("inviter") ? waiting : 0} onOpen={(one) => go({ channel: one.id })} onAbout={(one) => setAbout({ channel: one, view: "canal" })}
            onSettings={() => setSettings("")} onInvite={() => setSettings("inviter")} onAdd={(category) => setForm({ channel: null, category })} onNotify={() => setSettings("alertes")} onRequests={() => setSettings("demandes")} />
          <div className={`pane${asked || outside ? " open" : ""}`}>{pane}</div>
          {beside && person && channel && thread ? (
            <aside className="sal-side" aria-label={`Fil ${thread.title}`}><Room key={`${thread.id}${jumpTo ?? ""}`} {...common} channel={channel} thread={thread} threads={threads} jumpTo={jumpTo} onBack={back} onAbout={() => undefined} /></aside>
          ) : showCrowd && me ? (
            <aside className="sal-side" aria-label="Membres"><div className="th"><b>Membres</b></div><div className="feed"><MemberList salon={salon} me={me} onPerson={setWho} onInvite={rights.has("inviter") ? () => setSettings("inviter") : undefined} /></div></aside>
          ) : null}
        </div>
        {me && settings !== null ? <SalonSettings key={settings} salon={salon} me={me} start={settings} keeping={keeping} onKeeping={loadKeeping} onClose={() => setSettings(null)} onMembers={toggleCrowd} onChannel={(one) => { setSettings(null); setForm({ channel: channels?.find((two) => two.id === one) ?? null, category: null }); }} onLeft={() => router.replace("/groups")} /> : null}
        {me && about ? <ChannelSheet key={`${about.channel.id}${about.view}`} salon={salon} channel={about.channel} me={me} start={about.view} onClose={() => setAbout(null)} onGo={go} onSettings={() => setForm({ channel: about.channel, category: null })} /> : null}
        {searching ? <SalonSearch salon={salon} channel={channel} onClose={() => setSearching(false)} onGo={go} /> : null}
        {me && form ? <ChannelForm salon={salon} me={me} channel={form.channel} category={form.category} onClose={() => setForm(null)} onDone={(one) => { setForm(null); if (!form.channel) swapAddress(salonAddress(id, one.slug)); }} onGone={() => { setForm(null); swapAddress(salonAddress(id)); }} /> : null}
        {crowdSheet && me ? <Sheet open onClose={() => setCrowdSheet(false)} title={`Membres${channel?.is_private ? ` du salon` : ""}`}><MemberList salon={salon} me={me} onPerson={(one) => { setCrowdSheet(false); setWho(one); }} onInvite={rights.has("inviter") ? () => { setCrowdSheet(false); setSettings("inviter"); } : undefined} /></Sheet> : null}
        {me && who ? <PersonSheet key={who} salon={salon} me={me} id={who} onClose={() => setWho(null)} /> : null}
        <span className="sr-only" aria-live="polite">{channel && asked ? `Canal ${nameOfChannel(channel)}` : ""}</span>
      </HouseRoles.Provider></HouseEmojis.Provider>
    </AppShell>
  );
}
