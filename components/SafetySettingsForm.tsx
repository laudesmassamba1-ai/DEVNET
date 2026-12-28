"use client";

import { useState } from "react";
import { Section } from "@/components/Section";
import { useToast } from "@/components/Toast";

/**
 * Qui peut m'écrire, me commenter, me mentionner ; mots masqués ; médias
 * sensibles. Chaque champ est enregistré par la RPC `set_safety_settings`,
 * qui valide les valeurs et ne touche qu'à la ligne du compte courant.
 */

type Audience = "everyone" | "followers" | "nobody";

export type SafetyChoices = {
  who_can_message: Audience;
  who_can_comment: Audience;
  who_can_mention: Audience;
  filter_offensive: boolean;
  hide_sensitive_media: boolean;
  blocked_words: string[];
};

/* « followers » autorise les personnes que je suis, pas celles qui me suivent :
   voir `audienceAllows` (lib/trust-safety/incoming.ts). */
const LABEL: Record<Audience, string> = {
  everyone: "Tout le monde",
  followers: "Ceux que je suis",
  nobody: "Personne",
};

const DEFAULTS: SafetyChoices = {
  who_can_message: "everyone",
  who_can_comment: "everyone",
  who_can_mention: "everyone",
  filter_offensive: true,
  hide_sensitive_media: false,
  blocked_words: [],
};

export function SafetySettingsForm({ initial }: { initial: SafetyChoices | null }) {
  const toast = useToast();
  const [settings, setSettings] = useState<SafetyChoices>(initial ?? DEFAULTS);
  const [words, setWords] = useState((initial?.blocked_words ?? []).join(", "));
  const [busy, setBusy] = useState(false);

  /* Le choix s'affiche tout de suite ; s'il n'a pas pu s'écrire, l'écran
     revient à ce qui est vraiment enregistré. */
  async function save(patch: Partial<SafetyChoices>) {
    if (busy) return;
    const before = settings;
    setSettings({ ...settings, ...patch });
    setBusy(true);
    try {
      const response = await fetch("/api/protection/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const payload = (await response.json().catch(() => null)) as { settings?: SafetyChoices; error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Rien n’a été enregistré. Réessaie.");
      if (payload?.settings) {
        setSettings(payload.settings);
        if (patch.blocked_words) setWords(payload.settings.blocked_words.join(", "));
      }
      toast("C’est enregistré");
    } catch (cause) {
      setSettings(before);
      toast(cause instanceof Error ? cause.message : "Rien n’a été enregistré. Réessaie.", "err");
    } finally {
      setBusy(false);
    }
  }

  const audience = (key: "who_can_message" | "who_can_comment" | "who_can_mention", label: string) => (
    <label className="dsec-row">
      <span><b>{label}</b></span>
      <select
        value={settings[key]}
        disabled={busy}
        onChange={(event) => void save({ [key]: event.target.value as Audience })}
        className="cx-in dsec-sel"
      >
        {(["everyone", "followers", "nobody"] as const).map((value) => (
          <option key={value} value={value}>{LABEL[value]}</option>
        ))}
      </select>
    </label>
  );

  const toggle = (key: "filter_offensive" | "hide_sensitive_media", label: string, hint: string) => (
    <label className="dsec-row">
      <span><b>{label}</b><small>{hint}</small></span>
      <input
        type="checkbox"
        role="switch"
        checked={settings[key]}
        disabled={busy}
        onChange={(event) => void save({ [key]: event.target.checked })}
        className="dsec-sw"
      />
    </label>
  );

  return (
    <>
      <Section icon="users" title="Qui peut" tone={2}>
        <div className="dsec-rows">
          {audience("who_can_message", "M’écrire en privé")}
          {audience("who_can_comment", "Commenter mes publications")}
          {audience("who_can_mention", "Me mentionner")}
        </div>
      </Section>

      <Section icon="shield" title="Ce que je refuse" tone={4}>
        <div className="dsec-rows">
          {toggle("filter_offensive", "Refuser les insultes", "Un message privé ou un commentaire offensant n’est pas envoyé.")}
          {toggle("hide_sensitive_media", "Masquer les images sensibles", "Une image signalée est remplacée par un cache.")}
        </div>
        <form
          className="dsec-sub"
          onSubmit={(event) => {
            event.preventDefault();
            void save({ blocked_words: words.split(",").map((word) => word.trim()).filter(Boolean).slice(0, 100) });
          }}
        >
          <h3><label htmlFor="mots-refuses">Mots refusés</label></h3>
          <textarea
            id="mots-refuses"
            value={words}
            onChange={(event) => setWords(event.target.value)}
            rows={2}
            maxLength={2000}
            aria-describedby="mots-refuses-aide"
            className="cx-in"
          />
          <p id="mots-refuses-aide" className="dsec-l">Un message ou un commentaire qui en contient un ne t’arrive pas. Sépare-les par des virgules, 100 au plus.</p>
          <button type="submit" disabled={busy} className="btn soft dsec-wide">Enregistrer</button>
        </form>
      </Section>
    </>
  );
}
