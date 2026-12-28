"use client";

import { useState } from "react";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { Choices } from "@/components/messages/Rows";
import { MuteChoice } from "@/components/messages/QuietSheet";
import { useToast } from "@/components/Toast";
import { setChannelNotify, setGroupNotify, type SalonChannel } from "@/lib/groups/salon";
import type { NotifyLevel } from "@/lib/inbox";
import { fetchQuiet } from "@/lib/quiet";

type Level = "" | NotifyLevel;
const LEVELS: { id: NotifyLevel; label: string; say: string }[] = [
  { id: "tout", label: "Chaque message", say: "Tu es prévenu à chaque nouveau message." },
  { id: "mentions", label: "Quand on me cite", say: "Seulement si on te cite ou si on te répond." },
  { id: "rien", label: "Jamais", say: "Aucune alerte, les pastilles restent." },
];
const nameOf = (level: string | undefined) => LEVELS.find((one) => one.id === level)?.label.toLowerCase() ?? "quand on me cite";

/** Quand un salon, ou un seul de ses canaux, doit prévenir. */
export function NotifyChoice({ salon, channel }: { salon: SalonApi; channel?: SalonChannel }) {
  const toast = useToast();
  const state = channel ? salon.board[channel.id] : undefined;
  const [level, setLevel] = useState<Level>(channel ? state?.notify_level ?? "" : salon.prefs?.notify_level ?? "");
  const [until, setUntil] = useState<string | null>((channel ? state?.muted_until : salon.prefs?.muted_until) ?? null);
  const usual = nameOf(salon.group?.default_notify);
  const upper = salon.prefs?.notify_level;
  const rows = [{ id: "", label: channel ? "Comme le salon" : "Réglage du salon", say: `En ce moment : ${channel && upper ? nameOf(upper) : usual}.` }, ...LEVELS];
  async function save(nextLevel: Level, nextUntil: string | null) {
    const before = { level, until };
    setLevel(nextLevel);
    setUntil(nextUntil);
    const error = channel ? await setChannelNotify(channel.id, nextLevel, nextUntil) : await setGroupNotify(salon.id, nextLevel, nextUntil);
    if (error) { setLevel(before.level); setUntil(before.until); return toast(error, "err"); }
    void fetchQuiet(true);
    if (channel) salon.setState(channel.id, { notify_level: nextLevel, muted_until: nextUntil });
    else void salon.reloadPrefs();
    toast("C'est réglé");
  }
  return (
    <div className="fm">
      <MuteChoice until={until} onPick={(next) => void save(level, next)} />
      <Choices name={channel ? "alertes-canal" : "alertes-salon"} value={level} rows={rows} onPick={(id) => void save(id as Level, until)} />
    </div>
  );
}
