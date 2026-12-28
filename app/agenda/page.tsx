"use client";

import { RowsSkeleton } from "@/components/Skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/Toast";
import { EventSheet } from "@/components/agenda/EventSheet";
import { NewEventSheet, type EventPreset } from "@/components/agenda/NewEventSheet";
import { LiveSheet } from "@/components/live/LiveSheet";
import { EVENT_KINDS } from "@/components/agenda/kinds";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { useSession } from "@/hooks/useSession";
import { cancelEvent, dayKey, fetchAgenda, linkLive, setDone, setGoing } from "@/lib/events";
import { fetchLives, startLive } from "@/lib/lives";
import { haptic } from "@/lib/haptics";
import { clockTime } from "@/lib/utils";
import type { AgendaEvent, EventKind } from "@/lib/types";

type Filter = "tout" | "moi" | EventKind;

/** Les deux semaines à venir, à partir d'aujourd'hui. */
function nextDays(count = 14): Date[] {
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function dayTitle(key: string): string {
  const date = new Date(`${key}T12:00`);
  const days = nextDays(2).map(dayKey);
  if (key === days[0]) return "Aujourd'hui";
  if (key === days[1]) return "Demain";
  const text = date.toLocaleDateString("fr", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Un rendez-vous commencé hier et pas fini se range aujourd'hui. */
function dayOf(event: AgendaEvent): string {
  const today = dayKey(new Date());
  const day = dayKey(event.starts_at);
  return day < today ? today : day;
}

export default function AgendaPage() {
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();
  const me = profile?.id ?? null;

  const [events, setEvents] = useState<AgendaEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("tout");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState<EventPreset | null>(null);
  const [launching, setLaunching] = useState(false);
  const [onAir, setOnAir] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [days] = useState(() => nextDays());

  const load = useCallback(async () => {
    const [res, lives] = await Promise.all([fetchAgenda(me), fetchLives()]);
    setOnAir(new Set((lives ?? []).map((live) => live.id)));
    setFailed(Boolean(res.error));
    if (!res.error) setEvents(res.events);
    return res;
  }, [me]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const res = await load();
      // Un lien partagé ouvre directement son rendez-vous.
      const query = new URLSearchParams(window.location.search);
      const shared = query.get("e");
      // « Planifier » depuis un projet, un dépôt ou les statuts.
      const wanted = query.get("nouveau");
      if (alive && me && (wanted === "tache" || wanted === "direct")) {
        setCreating({
          kind: wanted,
          projectId: query.get("projet") ?? undefined,
          repo: query.get("depot") ?? undefined,
        });
        window.history.replaceState(null, "", "/agenda");
      }
      if (!alive || !shared || res.error) return;
      if (res.events.some((e) => e.id === shared)) setOpenId(shared);
      else toast("Ce rendez-vous est passé ou annulé", "err");
    })();
    return () => {
      alive = false;
    };
  }, [load, toast, me]);

  const matching = useMemo(
    () =>
      (events ?? []).filter((e) =>
        filter === "tout" ? true : filter === "moi" ? e.attendees.some((a) => a.id === me) || (e.kind === "tache" && e.host_id === me) : e.kind === filter,
      ),
    [events, filter, me],
  );
  const groups = useMemo(() => {
    const byDay = new Map<string, AgendaEvent[]>();
    for (const e of matching) {
      const key = dayOf(e);
      if (day && key !== day) continue;
      byDay.set(key, [...(byDay.get(key) ?? []), e]);
    }
    return [...byDay];
  }, [matching, day]);
  const busyDays = useMemo(() => new Set(matching.map(dayOf)), [matching]);
  const current = events?.find((e) => e.id === openId) ?? null;

  async function onGoing(event: AgendaEvent, going: boolean) {
    if (!me || busy) return;
    setBusy(true);
    haptic(going ? "medium" : "light");
    const { error } = await setGoing(event.id, me, going);
    setBusy(false);
    if (error) toast("Inscription impossible, réessaie", "err");
    else toast(going ? "C'est noté, tu y vas" : "Tu n'es plus inscrit");
    await load();
  }

  async function onCancel(event: AgendaEvent) {
    if (busy) return;
    setBusy(true);
    const { error } = await cancelEvent(event.id);
    setBusy(false);
    if (error) {
      toast("Annulation impossible, réessaie", "err");
      return;
    }
    setOpenId(null);
    toast("Rendez-vous annulé");
    await load();
  }

  async function onDone(event: AgendaEvent, done: boolean) {
    if (busy) return;
    setBusy(true);
    haptic("medium");
    const { error } = await setDone(event.id, done);
    setBusy(false);
    if (error) return toast("La tâche n'a pas pu être mise à jour, réessaie", "err");
    if (done) {
      setOpenId(null);
      toast("Tâche terminée");
    }
    await load();
  }

  /** Ouvre le salon du direct programmé et y emmène l'hôte. */
  async function onStart(event: AgendaEvent) {
    if (!me || busy) return;
    setBusy(true);
    const { live, error } = await startLive(me, event.title);
    if (error || !live) {
      setBusy(false);
      return toast("Le direct n'a pas pu s'ouvrir, réessaie", "err");
    }
    await linkLive(event.id, live.id);
    router.push(`/live/${live.id}`);
  }

  const chips: { id: Filter; label: string; icon?: Parameters<typeof FxIcon>[0]["name"]; tone?: number }[] = [
    { id: "tout", label: "Tout" },
    { id: "moi", label: "Mon programme", icon: "check", tone: 6 },
    ...(Object.keys(EVENT_KINDS) as EventKind[]).map((k) => ({
      id: k,
      label: EVENT_KINDS[k].plural,
      icon: EVENT_KINDS[k].icon,
      tone: EVENT_KINDS[k].tone,
    })),
  ];

  return (
    <AppShell
      path="~/agenda"
      action={
        <button type="button" className="ev-new" onClick={() => setCreating({})}>
          <FxIcon name="plus" size={18} /> Planifier
        </button>
      }
    >
      <div className="ev">
        <div className="ev-days" data-overflow-ok role="group" aria-label="Choisir un jour">
          <SlideMark on={day} />
          {days.map((d) => {
            const key = dayKey(d);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={day === key}
                aria-label={`${d.toLocaleDateString("fr", { weekday: "long", day: "numeric", month: "long" })}${busyDays.has(key) ? ", rendez-vous prévu" : ""}`}
                className={busyDays.has(key) ? "has" : undefined}
                onClick={() => {
                  haptic("light");
                  setDay((cur) => (cur === key ? null : key));
                }}
              >
                <small>{d.toLocaleDateString("fr", { weekday: "short" }).replace(".", "")}</small>
                <b>{d.getDate()}</b>
                <i aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="ev-sheet">
          <button type="button" className="ev-golive" disabled={!me} onClick={() => setLaunching(true)}>
            <FxIcon name="live" size={26} />
            <span><b>Lancer un direct</b>Voix, caméra ou écran</span>
            <FxIcon name="chev" size={20} />
          </button>
          <div className="ev-chips" data-overflow-ok role="group" aria-label="Filtrer">
            <SlideMark on={filter} />
            {chips.map((c) => (
              <button key={c.id} type="button" aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
                {c.icon ? (
                  <span style={{ "--bgc": `var(--av-${c.tone})`, "--fgc": `var(--av-${c.tone}-fg)` } as React.CSSProperties}>
                    <FxIcon name={c.icon} size={14} />
                  </span>
                ) : null}
                {c.label}
              </button>
            ))}
          </div>

          {failed ? (
            <div className="ev-empty">
              <b>L&apos;agenda ne s&apos;est pas chargé</b>
              <button type="button" className="btn pri" onClick={() => void load()}>Réessayer</button>
            </div>
          ) : events === null ? (
            <RowsSkeleton rows={5} label="Chargement de l’agenda" />
          ) : groups.length === 0 ? (
            <div className="ev-empty">
              <b>Rien de prévu ici</b>
              <button
                type="button"
                className="btn pri"
                onClick={() => {
                  if (day || filter !== "tout") {
                    setDay(null);
                    setFilter("tout");
                  } else setCreating({});
                }}
              >
                {day || filter !== "tout" ? "Tout voir" : "Planifier quelque chose"}
              </button>
            </div>
          ) : (
            groups.map(([key, list]) => (
              <section key={key}>
                <h2 className="disp ev-day">{dayTitle(key)}</h2>
                <ul>
                  {list.map((e, i) => {
                    const kind = EVENT_KINDS[e.kind];
                    const going = e.attendees.some((a) => a.id === me);
                    return (
                      <li key={e.id} style={{ "--i": i } as React.CSSProperties}>
                        <button type="button" className="ev-row" onClick={() => setOpenId(e.id)}>
                          <span
                            className="ev-row__art"
                            style={{ "--bgc": `var(--av-${kind.tone})`, "--fgc": `var(--av-${kind.tone}-fg)` } as React.CSSProperties}
                          >
                            <FxIcon name={kind.icon} size={30} />
                          </span>
                          <span className="ev-row__mid">
                            <b data-done={e.done_at ? 1 : undefined}>{e.title}</b>
                            <span>
                              {e.live_id && onAir.has(e.live_id) ? <span className="ev-live">En direct · </span> : null}
                              {e.kind === "tache" && !e.done_at && e.ends_at < new Date().toISOString() ? (
                                <span className="ev-late">En retard · </span>
                              ) : null}
                              {clockTime(e.starts_at)}
                              {e.kind === "tache"
                                ? e.project || e.repo ? ` · ${e.project?.name ?? e.repo}` : ""
                                : e.place ? ` · ${e.place}` : " · En ligne"}
                            </span>
                            {e.kind === "tache" ? (
                              <span className="ev-row__who">
                                <FxIcon name={e.visibility === "prive" ? "lock" : "users"} size={15} />
                                {e.visibility === "prive" ? "Pour toi seul" : `Par ${e.host?.prenom ?? "quelqu'un"}`}
                              </span>
                            ) : <span className="ev-row__who">
                              {e.attendees.slice(0, 4).map((a) => (
                                <Avatar key={a.id} name={a.prenom} handle={a.pseudo} color={a.avatar_color} src={a.avatar_url} px={22} />
                              ))}
                              {e.attendees.length > 0 ? `${e.attendees.length} inscrit${e.attendees.length > 1 ? "s" : ""}` : "Personne pour l'instant"}
                            </span>}
                          </span>
                        </button>
                        {e.kind === "tache" ? (
                          e.host_id === me ? (
                            <button
                              type="button"
                              className="ev-go"
                              aria-pressed={Boolean(e.done_at)}
                              aria-label={e.done_at ? `Rouvrir ${e.title}` : `Terminer ${e.title}`}
                              disabled={busy}
                              onClick={() => void onDone(e, !e.done_at)}
                            >
                              <FxIcon name="check" size={20} />
                            </button>
                          ) : null
                        ) : <button
                          type="button"
                          className="ev-go"
                          aria-pressed={going}
                          aria-label={going ? `Ne plus aller à ${e.title}` : `Aller à ${e.title}`}
                          disabled={busy || !me}
                          onClick={() => void onGoing(e, !going)}
                        >
                          <FxIcon name={going ? "check" : "plus"} size={20} />
                        </button>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>

      {current && me ? (
        <EventSheet
          key={current.id}
          event={current}
          me={me}
          busy={busy}
          liveOpen={Boolean(current.live_id && onAir.has(current.live_id))}
          onStart={(e) => void onStart(e)}
          onDone={(e, done) => void onDone(e, done)}
          onClose={() => setOpenId(null)}
          onGoing={(e, going) => void onGoing(e, going)}
          onCancel={(e) => void onCancel(e)}
        />
      ) : null}
      {creating && me ? (
        <NewEventSheet
          me={me}
          day={day}
          preset={creating}
          onClose={() => setCreating(null)}
          onCreated={(created) => {
            setCreating(null);
            setFilter("tout");
            setDay(days.some((d) => dayKey(d) === created) ? created : null);
            toast("C'est dans l'agenda");
            void load();
          }}
        />
      ) : null}
      {launching && me ? (
        <LiveSheet
          me={me}
          onClose={() => setLaunching(false)}
          onSchedule={() => {
            setLaunching(false);
            setCreating({ kind: "direct" });
          }}
        />
      ) : null}
    </AppShell>
  );
}
