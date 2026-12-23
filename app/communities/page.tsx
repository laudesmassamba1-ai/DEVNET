"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Field } from "@/components/Field";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { FxIcon } from "@/components/flamme/FxIcon";
import {
  VISIBILITY_HELP, VISIBILITY_LABEL, createCommunity, fetchCommunities,
  fetchMyCommunityIds, joinCommunity,
} from "@/lib/communities";
import type { Community, CommunityVisibility } from "@/lib/types";

const ICONS = ["globe", "code", "terminal", "bolt", "grid",
  "layers", "lock", "package", "star", "server"] as const;

const VISIBILITIES: CommunityVisibility[] = ["public", "restricted", "private"];

/**
 * Communautés — la liste des fils publics, dans le balisage de la
 * maquette (`.search`, `.sec-t`, `.row`, `.btn`). Créer une communauté
 * ouvre la feuille existante ; rien de la logique n'a changé.
 */
export default function CommunitiesPage() {
  const { profile } = useSession();
  const toast = useToast();

  const [communities, setCommunities] = useState<Community[] | null>(null);
  const [myIds, setMyIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [rules, setRules] = useState("");
  const [icon, setIcon] = useState<(typeof ICONS)[number]>(ICONS[0]);
  const [visibility, setVisibility] = useState<CommunityVisibility>("public");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setCommunities(await fetchCommunities());
  }, []);

  const loadMine = useCallback(async () => {
    if (!profile?.id) return;
    setMyIds(await fetchMyCommunityIds(profile.id));
  }, [profile]);

  useEffect(() => {
    let alive = true;
    fetchCommunities().then((rows) => {
      if (alive) setCommunities(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    void (async () => {
      await loadMine();
    })();
  }, [loadMine]);

  async function join(c: Community) {
    if (!profile) return;
    const { error } = await joinCommunity(c.id, profile.id);
    // Rejoindre deux fois n'est pas une erreur d'écran : la clé primaire
    // `(community_id, user_id)` refuse le doublon, et c'est tant mieux.
    if (error && !/duplicate|unique/i.test(error)) {
      return toast(`Erreur : ${error}`, "err");
    }
    setMyIds((prev) => new Set(prev).add(c.id));
    setCommunities((prev) =>
      (prev ?? []).map((x) =>
        x.id === c.id ? { ...x, member_count: (x.member_count || 0) + 1 } : x,
      ),
    );
    toast("Communauté rejointe");
  }

  async function create() {
    if (!profile) return;
    if (!name.trim()) return toast("Donne un nom à la communauté", "err");

    setBusy(true);
    const { community, error } = await createCommunity(
      { name, description: desc, rules, icon, visibility },
      profile.id,
    );
    setBusy(false);
    if (error) return toast(`Erreur : ${error}`, "err");

    if (community) setMyIds((prev) => new Set(prev).add(community.id));
    setOpen(false);
    setName(""); setDesc(""); setRules(""); setIcon(ICONS[0]);
    setVisibility("public");
    toast("Communauté créée");
    await load();
  }

  const q = query.trim().toLowerCase();
  const visible = (communities ?? []).filter(
    (c) => !q
      || c.name.toLowerCase().includes(q)
      || c.description.toLowerCase().includes(q),
  );

  const amMember = (c: Community) => myIds.has(c.id) || c.created_by === profile?.id;
  const mine = visible.filter(amMember);
  const others = visible.filter((c) => !amMember(c));

  return (
    <AppShell
      title="Communautés"
      path="~/communautés"
      action={
        <button
          type="button"
          className="btn pri"
          style={{ height: 36, padding: "0 14px", fontSize: 13 }}
          data-tour="communities-new"
          onClick={() => setOpen(true)}
        >
          <FxIcon name="plus" size={16} />
          Créer
        </button>
      }
    >
      <div data-tour="communities-list">
        <label className="search" style={{ marginTop: 4 }}>
          <FxIcon name="search" size={20} />
          <input
            aria-label="Rechercher une communauté"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une communauté"
          />
        </label>

        {communities === null && (
          <p className="meta" style={{ padding: "24px 16px" }}>
            Chargement…
          </p>
        )}

        {communities !== null && visible.length === 0 && (
          <p className="meta" style={{ padding: "24px 16px" }}>
            Aucune communauté trouvée.
          </p>
        )}

        {mine.length > 0 && (
          <>
            <div className="sec-t">
              <h2 className="disp">Mes communautés</h2>
              <span className="meta">{mine.length}</span>
            </div>
            {mine.map((c) => <CommunityRow key={c.id} c={c} joined />)}
          </>
        )}

        {others.length > 0 && (
          <>
            <div className="sec-t" style={{ paddingTop: 18 }}>
              <h2 className="disp">Découvrir</h2>
              <span className="meta">{others.length}</span>
            </div>
            {others.map((c) => (
              <CommunityRow key={c.id} c={c} onJoin={() => void join(c)} />
            ))}
          </>
        )}
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="Nouvelle communauté">
        <Field label="Nom">
          <input value={name} onChange={(e) => setName(e.target.value)}
            placeholder="ex: Rust & systèmes"
            className="h-(--h-input) w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5
              text-15 shadow-sh-1 placeholder:text-chalk-4" />
        </Field>

        <Field label="Description">
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2}
            placeholder="À quoi sert cette communauté ?"
            className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
              text-15 shadow-sh-1 placeholder:text-chalk-4" />
        </Field>

        <Field label="Règlement intérieur">
          <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={3}
            placeholder="Une règle par ligne. Affiché en tête du fil."
            className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
              text-15 shadow-sh-1 placeholder:text-chalk-4" />
        </Field>

        <Field label="Visibilité">
          <div className="grid grid-cols-3 gap-2">
            {VISIBILITIES.map((v) => (
              <button key={v} type="button" onClick={() => setVisibility(v)}
                className="mo-press rounded-(--radius-input) border px-2 py-2.5 text-12 font-bold
                  transition-colors"
                data-active={visibility === v ? "true" : "false"}
                style={visibility === v
                  ? { borderColor: "var(--color-line-3)", background: "var(--color-signal)", color: "var(--color-void)" }
                  : { borderColor: "var(--color-line-3)", background: "var(--color-surface)", color: "var(--color-chalk-2)" }}>
                {VISIBILITY_LABEL[v]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-12 text-chalk-4">{VISIBILITY_HELP[visibility]}</p>
        </Field>

        <Field label="Icône">
          <div className="grid grid-cols-5 gap-2">
            {ICONS.map((k) => (
              <button key={k} type="button" onClick={() => setIcon(k)}
                aria-label={`Icône ${k}`} aria-pressed={icon === k}
                className="flex aspect-square items-center justify-center rounded-(--radius-input)
                  border border-line-3 text-12 font-bold transition-colors"
                style={icon === k
                  ? { background: "var(--color-signal)", color: "var(--color-void)" }
                  : { background: "var(--color-surface-2)", color: "var(--color-chalk)" }}>
                {k.slice(0, 1).toUpperCase()}
              </button>
            ))}
          </div>
        </Field>

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={() => setOpen(false)}
            className="rounded-(--radius-input) border border-transparent px-5 text-13
              font-bold text-chalk-2 transition-colors hover:bg-surface-2 hover:text-chalk">
            Annuler
          </button>
          <button type="button" onClick={create} disabled={busy}
            className="mo-press flex h-(--h-tap) flex-1 items-center justify-center rounded-(--radius-input)
              border border-line-3 bg-signal text-13 font-bold text-void shadow-sh-2
              disabled:opacity-40">
            Créer
          </button>
        </div>
      </Sheet>
    </AppShell>
  );
}

function CommunityRow({ c, joined, onJoin }: {
  c: Community;
  joined?: boolean;
  onJoin?: () => void;
}) {
  const inner = (
    <>
      <span
        className="av sq"
        style={{ "--s": "48px", "--bgc": "var(--psoft)", "--fgc": "var(--ptx)" } as React.CSSProperties}
        aria-hidden="true"
      >
        {c.name.slice(0, 2).toLocaleUpperCase("fr")}
      </span>
      <div className="mid">
        <div className="l1">
          <b>{c.name}</b>
        </div>
        <div className="l2">
          <span className="tx">
            <span>
              {VISIBILITY_LABEL[c.visibility]} · {c.member_count} membre{c.member_count > 1 ? "s" : ""}
              {c.description ? ` · ${c.description}` : ""}
            </span>
          </span>
        </div>
      </div>
      {joined ? (
        <span className="meta">Membre</span>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onJoin?.();
          }}
          className="btn out"
          style={{ height: 36, padding: "0 14px", fontSize: 13 }}
        >
          Rejoindre
        </button>
      )}
    </>
  );

  return joined ? (
    <Link href={`/communities/${c.slug}`} className="row">{inner}</Link>
  ) : (
    <div className="row">{inner}</div>
  );
}
