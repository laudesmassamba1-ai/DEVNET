"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { isValidChannelName, type ChannelLite } from "@/lib/groups/channels";
import { saveChannel, SLOW_CHOICES, waitText } from "@/lib/groups/roles";

/** Le nom, le sujet et le mode lent de chaque canal. */
export function ChannelsPanel({ channels, onSaved }: { channels: ChannelLite[]; onSaved: (next: ChannelLite) => void }) {
  const [open, setOpen] = useState(channels.length === 1 ? channels[0].id : "");
  if (channels.length === 0) return <p className="lvs-note">Ce salon n’a pas encore de canal.</p>;
  return (
    <ul className="gr">
      {channels.map((one) => (
        <li key={one.id} className="gr-c">
          <button type="button" className="gr-h" aria-expanded={open === one.id} onClick={() => setOpen(open === one.id ? "" : one.id)}>
            <b># {one.name || one.slug}</b><small>{one.slow_s ? `Mode lent, ${waitText(one.slow_s)}` : "Sans attente"}</small>
          </button>
          {open === one.id ? <ChannelForm channel={one} onSaved={onSaved} /> : null}
        </li>
      ))}
    </ul>
  );
}

function ChannelForm({ channel, onSaved }: { channel: ChannelLite; onSaved: (next: ChannelLite) => void }) {
  const toast = useToast();
  const [name, setName] = useState(channel.name || channel.slug);
  const [topic, setTopic] = useState(channel.topic ?? "");
  const [slow, setSlow] = useState(channel.slow_s ?? 0);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!isValidChannelName(name)) return toast("Ce nom de canal ne convient pas.", "err");
    setBusy(true);
    const values = { name: name.trim(), topic: topic.trim(), slow_s: slow };
    const error = await saveChannel(channel.id, values);
    setBusy(false);
    if (error) return toast(error, "err");
    toast("Canal enregistré");
    onSaved({ ...channel, ...values });
  }
  return (
    <div className="fm">
      <label>Nom<input className="cx-in" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} /></label>
      <label>Sujet<input className="cx-in" value={topic} maxLength={160} onChange={(e) => setTopic(e.target.value)} /></label>
      <fieldset className="cx"><legend>Attente entre deux messages</legend>
        <div className="pck">{SLOW_CHOICES.map((one) => <button key={one} type="button" aria-pressed={slow === one} onClick={() => setSlow(one)}>{one ? waitText(one) : "Aucune"}</button>)}</div>
        <p className="lvs-note">Chaque membre attend ce temps avant d’écrire à nouveau. L’équipe et les rôles qui effacent n’attendent pas.</p>
      </fieldset>
      <button type="button" className="ev-cta" disabled={busy} onClick={() => void save()}>Enregistrer</button>
    </div>
  );
}
