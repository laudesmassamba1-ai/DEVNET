"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { LiveBoard } from "@/components/live/LiveBoard";
import { Body } from "@/components/live/LiveChat";
import { LiveTalk } from "@/components/live/LiveTalk";
import { RoomRules } from "@/components/live/RoomRules";
import { RoundMaker } from "@/components/live/RoundMaker";
import { SceneMark } from "@/components/live/SceneMark";
import { Uptime } from "@/components/live/Uptime";
import { useFloat } from "@/components/live/useFloat";
import { useStage } from "@/components/live/useStage";
import { VoiceLine } from "@/components/live/VoiceLine";
import { useToast } from "@/components/Toast";
import { useRoom } from "@/lib/live-feed";
import { finishLive, type Hosting } from "@/lib/live-host";
import { useHosting } from "@/lib/live-on";
import { bringRemote, canPop, popRemote, shrinkRemote, useRemote } from "@/lib/live-remote";
import { LIVE_SCENES } from "@/lib/live-studio";
import { bloomIn } from "@/lib/ui/bloom";
import { toneFor } from "@/lib/ui/tone";
import type { LiveChatLine } from "@/lib/lives";
import type { LiveWithHost } from "@/lib/types";

const inks = (live: LiveWithHost) => {
  const tone = toneFor(live.host?.pseudo ?? "devnet", live.host?.avatar_color);
  return { "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties;
};

/** L'image qui part vraiment, ou l'onde de sa voix. */
function View({ on }: { on: Hosting }) {
  const { studio, voice, live } = on;
  const state = useSyncExternalStore(studio.subscribe, studio.read, studio.read);
  const video = useRef<HTMLVideoElement>(null);
  const shown = state.scene !== "voix" || state.heard.length > 0;
  useEffect(() => {
    if (!video.current) return;
    video.current.srcObject = shown ? state.preview : null;
    if (shown && state.preview) void video.current.play().catch(() => undefined);
  }, [shown, state.preview]);
  return (
    <div className="lr-view" data-voice={!shown} style={inks(live)}>
      <video ref={video} playsInline muted hidden={!shown} aria-label="Ce que la salle voit" />
      {shown ? null : <VoiceLine analyser={state.muted ? null : voice} weight={5} className="lr-line" />}
      {shown ? null : <Avatar name={live.host?.prenom} handle={live.host?.pseudo} color={live.host?.avatar_color} src={live.host?.avatar_url} px={52} />}
    </div>
  );
}

/** Tout ce qu'il faut pour mener un direct, en un panneau. */
function Console({ on, detached, grip, onKeyDown, onEnd }: {
  on: Hosting;
  detached: boolean;
  grip?: React.HTMLAttributes<HTMLElement>;
  onKeyDown?: (event: React.KeyboardEvent) => void;
  onEnd: () => void;
}) {
  const router = useRouter();
  const { feed, studio, live, me, echo } = on;
  const state = useSyncExternalStore(studio.subscribe, studio.read, studio.read);
  const viewers = useRoom(feed, (room) => room.viewers, null);
  const { pinned } = useRemote();
  const stage = useStage(feed, me.id);
  const [tab, setTab] = useState("chat");
  const [scenes, setScenes] = useState(false);
  const [ending, setEnding] = useState(false);
  const [problem, setProblem] = useState("");
  const asking = stage.guests.filter((guest) => guest.state === "demande");
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(""), 5000);
    return () => clearTimeout(timer);
  }, [problem]);
  const say = useCallback((text: string) => setProblem(text), []);

  function toRoom() {
    if (detached) window.focus();
    if (pinned) bringRemote();
    router.push(`/live/${live.id}`);
  }

  return (
    <>
      <header className="lr-top" {...grip}>
        {onKeyDown ? (
          <button type="button" className="lr-grip" aria-label="Déplacer la régie : glisse-la, ou utilise les flèches" onKeyDown={onKeyDown}><span aria-hidden="true" /></button>
        ) : null}
        <span className="lv-on" data-soon={!state.onAir || undefined}>{state.onAir ? "Direct" : "Hors antenne"}</span>
        <Uptime from={live.started_at} />
        <span className="lv-n" aria-label={`${viewers ?? 0} personne${(viewers ?? 0) > 1 ? "s" : ""} dans la salle`}><FxIcon name="users" size={15} /> <Swap>{viewers ?? 0}</Swap></span>
        <span className="lr-tools" data-still>
          {detached ? (
            <button type="button" aria-label="Ramener la régie dans l'application" onClick={bringRemote}><FxIcon name="dock" size={20} /></button>
          ) : (
            <>
              {canPop() ? <button type="button" aria-label="Ouvrir la régie dans sa propre fenêtre" onClick={() => void popRemote().then((refused) => refused && setProblem(refused))}><FxIcon name="detach" size={20} /></button> : null}
              <button type="button" aria-label="Réduire la régie" onClick={() => shrinkRemote(true)}><FxIcon name="chev" size={21} /></button>
            </>
          )}
        </span>
      </header>

      <button type="button" className="lr-room" aria-label="Revenir dans la salle" onClick={toRoom}>
        <View on={on} />
        <span><FxIcon name="expand" size={17} /> La salle</span>
      </button>

      {!state.onAir ? (
        <div className="lv-warn" role="status">
          <p>{state.notice || (state.busy ? "Ouverture du micro…" : "Ton direct est ouvert, mais rien ne part encore.")}</p>
          <button type="button" disabled={state.busy} onClick={toRoom}>Ouvrir la salle</button>
        </div>
      ) : null}
      {problem || (state.onAir && state.notice) ? <p className="lr-problem" role="alert">{problem || state.notice}</p> : null}
      {echo ? <div className="lv-warn" role="alert"><FxIcon name="volx" size={20} /><p><b>Ton direct revient dans ton micro.</b> Coupe le son de l&apos;appareil proche.</p></div> : null}
      {asking.map((guest) => (
        <div key={guest.user_id} className="lr-knock">
          <Avatar name={guest.user?.prenom} handle={guest.user?.pseudo} color={guest.user?.avatar_color} src={guest.user?.avatar_url} px={32} />
          <p><b>{guest.user?.prenom ?? "Quelqu'un"}</b> demande à monter</p>
          <button type="button" aria-label={`Refuser ${guest.user?.prenom ?? ""}`} onClick={() => stage.act.drop(guest)}><FxIcon name="x" size={18} /></button>
          <button type="button" onClick={() => stage.act.accept(guest)}>Accepter</button>
        </div>
      ))}

      <div className="lr-body">
        {tab === "jouer" ? null : <LiveBoard feed={feed} lead canPlay={false} still onProblem={say} />}
        <LiveTalk
          feed={feed}
          me={me.id}
          lead
          tab={tab}
          onTab={setTab}
          onProblem={say}
          extras={[
            { id: "jouer", label: "Interagir", body: <RoundMaker feed={feed} me={me.id} onDone={() => setTab("chat")} /> },
            { id: "salle", label: "Règles", body: <RoomRules feed={feed} onProblem={say} /> },
          ]}
        />
      </div>

      {scenes ? (
        <div className="lr-scenes" role="group" aria-label="Scènes" data-overflow-ok>
          {LIVE_SCENES.map((item) => (
            <button key={item.scene} type="button" aria-pressed={state.scene === item.scene} aria-label={`${item.label} : ${item.note}`} disabled={!state.onAir || state.busy} onClick={() => void studio.go(item.scene).then(() => setScenes(false))}>
              <SceneMark scene={item.scene} />
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {ending ? (
        <div className="lr-end" role="alertdialog" aria-label="Terminer le direct">
          <p>Terminer le direct pour tout le monde ?</p>
          <button type="button" onClick={() => setEnding(false)}>Continuer</button>
          <button type="button" className="lv-stop" onClick={onEnd}>Terminer</button>
        </div>
      ) : (
        <div className="lv-desk" role="toolbar" aria-label="Commandes du direct">
          <button type="button" aria-pressed={!state.muted} disabled={!state.onAir} aria-label={state.muted ? "Ouvrir le micro" : "Couper le micro"} onClick={() => studio.toggleMic()}><FxIcon name={state.muted ? "micoff" : "mic"} size={21} /></button>
          <button type="button" aria-pressed={state.camera} disabled={!state.onAir || state.busy} aria-label={state.camera ? "Couper la caméra" : "Allumer la caméra"} onClick={() => studio.toggleCamera()}><FxIcon name="video" size={21} /></button>
          <button type="button" aria-pressed={state.scene === "pause"} disabled={!state.onAir || state.busy} aria-label={state.scene === "pause" ? "Reprendre" : "Mettre en pause"} onClick={() => void studio.go(state.scene === "pause" ? (state.camera ? "camera" : "voix") : "pause")}><FxIcon name={state.scene === "pause" ? "play" : "pause"} size={21} /></button>
          <button type="button" aria-expanded={scenes} disabled={!state.onAir} aria-label="Changer de scène" onClick={() => setScenes(!scenes)}><FxIcon name="layers" size={21} /></button>
          <button type="button" className="lv-stop" aria-label="Terminer le direct" onClick={() => setEnding(true)}><FxIcon name="x" size={21} /></button>
        </div>
      )}
    </>
  );
}

/** La régie réduite : l'essentiel d'un coup d'œil, et le micro sous le pouce. */
function Pill({ on, grip, onKeyDown }: { on: Hosting; grip: React.HTMLAttributes<HTMLElement>; onKeyDown: (event: React.KeyboardEvent) => void }) {
  const { studio, feed, live, voice } = on;
  const state = useSyncExternalStore(studio.subscribe, studio.read, studio.read);
  const viewers = useRoom(feed, (room) => room.viewers, null);
  const [from] = useState(() => feed.now());
  const news = useRoom(feed, (room) => room.lines.filter((line) => line.author_id !== on.me.id && Date.parse(line.created_at) > from).length + room.guests.filter((guest) => guest.state === "demande").length, 0);
  return (
    <div className="lr-pill" style={inks(live)} {...grip}>
      <button type="button" className="lr-open" aria-label={`Ouvrir la régie. ${viewers ?? 0} dans la salle${news ? `, ${news} nouveautés` : ""}`} onClick={() => shrinkRemote(false)} onKeyDown={onKeyDown}>
        <Avatar name={live.host?.prenom} handle={live.host?.pseudo} color={live.host?.avatar_color} src={live.host?.avatar_url} px={38} />
        <span><Uptime from={live.started_at} /><small><FxIcon name="users" size={14} /> <Swap>{viewers ?? 0}</Swap></small></span>
        <VoiceLine analyser={state.muted ? null : voice} weight={4} className="ld-line" />
        {news > 0 ? <i className="lr-news">{news > 99 ? "99+" : news}</i> : null}
      </button>
      <button type="button" data-still aria-label={state.muted ? "Ouvrir le micro" : "Couper le micro"} aria-pressed={!state.muted} onClick={() => studio.toggleMic()}><FxIcon name={state.muted ? "micoff" : "mic"} size={21} /></button>
    </div>
  );
}

const NO_LINES: LiveChatLine[] = [];

/** L'application Android le note sur la page quand elle passe en miniature. */
const watchMini = (changed: () => void) => {
  const watch = new MutationObserver(changed);
  watch.observe(document.documentElement, { attributeFilter: ["data-pip"] });
  return () => watch.disconnect();
};
const isMini = () => document.documentElement.hasAttribute("data-pip");

/** L'application Android en miniature : on la regarde, on ne la touche pas. */
function Mini({ on }: { on: Hosting }) {
  const { feed, studio, live, voice } = on;
  const state = useSyncExternalStore(studio.subscribe, studio.read, studio.read);
  const viewers = useRoom(feed, (room) => room.viewers, null);
  const lines = useRoom(feed, (room) => room.lines, NO_LINES);
  const asking = useRoom(feed, (room) => room.guests.filter((guest) => guest.state === "demande").length, 0);
  return (
    <aside className="lr-mini" aria-hidden="true" style={inks(live)}>
      <p><Uptime from={live.started_at} /><span className="lv-n"><FxIcon name="users" size={15} /> {viewers ?? 0}</span>{state.muted ? <span className="lv-n lr-mini__off"><FxIcon name="micoff" size={15} /></span> : null}</p>
      <VoiceLine analyser={state.muted ? null : voice} weight={6} className="lr-mini__line" />
      <ul>
        {asking > 0 ? <li><b>{asking > 1 ? `${asking} personnes demandent` : "Quelqu'un demande"} à monter</b></li> : null}
        {lines.slice(asking > 0 ? -2 : -3).map((line) => <li key={line.id}><b>{line.author?.prenom ?? "Quelqu'un"}</b> <Body text={line.body} /></li>)}
      </ul>
    </aside>
  );
}

function Floating({ on, onEnd }: { on: Hosting; onEnd: () => void }) {
  const { small } = useRemote();
  const phone = typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches;
  const { ref, grip, onKeyDown } = useFloat(small ? "devnet:regie-pastille" : "devnet:regie-panneau", { edge: small, foot: phone ? 64 : 0 });
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(small);
  // La pastille devient le panneau : il s'ouvre depuis elle.
  useLayoutEffect(() => {
    if (before.current === small || !box.current) return;
    before.current = small;
    return bloomIn(box.current, null);
  }, [small]);
  return (
    <div className="lr" ref={ref} data-small={small}>
      <section className={small ? "lr-shell" : "lr-shell lr-panel"} ref={box} aria-label="Régie de ton direct">
        {small ? <Pill on={on} grip={grip} onKeyDown={onKeyDown} /> : <Console on={on} detached={false} grip={grip} onKeyDown={onKeyDown} onEnd={onEnd} />}
      </section>
    </div>
  );
}

/** La régie de l'hôte, partout sauf dans sa salle. Elle peut aussi vivre dans sa propre fenêtre. */
export function RemotePanel() {
  const on = useHosting();
  const { out, pinned } = useRemote();
  const mini = useSyncExternalStore(watchMini, isMini, () => false);
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  // Le direct s'arrête : la fenêtre à part n'a plus de raison d'être.
  useEffect(() => {
    if (!on) bringRemote();
  }, [on]);
  if (!on) return null;

  const end = async () => {
    const { live, feed } = on;
    const problem = await finishLive(live, feed);
    if (problem) return toast(problem, "err");
    router.push(`/live/${live.id}`);
  };
  if (out) return createPortal(<section className="lr-shell lr-panel lr-window" aria-label="Régie de ton direct"><Console on={on} detached onEnd={() => void end()} /></section>, out.view.document.body);
  if (pinned) return <section className="lr-shell lr-panel lr-window lr-pinned" aria-label="Régie de ton direct"><Console on={on} detached onEnd={() => void end().then(bringRemote)} /></section>;
  return (
    <>
      {mini ? <Mini on={on} /> : null}
      {pathname === `/live/${on.live.id}` ? null : <Floating on={on} onEnd={() => void end()} />}
    </>
  );
}
