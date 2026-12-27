"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { AppShell } from "@/components/AppShell";
import { Icon, asIconName } from "@/components/Icon";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";
import { useSession } from "@/hooks/useSession";
import type { Group } from "@/lib/types";
import { useRouter } from "next/navigation";
import { AccessField } from "@/components/groups/GroupDesk";
import type { Access } from "@/lib/groups/admin";
import { SpaceCard, SpaceSkeleton } from "@/components/flamme/SpaceCard";
import { HouseArt } from "@/components/flamme/HouseArt";

const ICONS = ["code", "server", "terminal", "bolt", "grid",
  "layers", "lock", "globe", "package", "star"] as const;
const CATEGORIES = ["Groupe", "Algorithmique", "Web", "Data & IA", "Cybersécurité", "Mobile", "Carrière"];

export default function GroupsPage() {
  const { profile } = useSession();
  const toast = useToast();

  const [groups, setGroups] = useState<Group[] | null>(() => {
    if (typeof window === "undefined") return null;
    return peekCachedQuery<Group[]>("groupsList");
  });
  /**
   * Les groupes dont je suis membre.
   *
   * L'adhésion est une **ligne** dans `group_members` — c'est la source
   * de vérité, et la seule que la RLS laisse écrire. `groups.members`
   * n'était qu'un tableau dénormalisé que le client ne peut plus mettre
   * à jour : classer les groupes sur lui, c'est se fier à un cache que
   * personne ne maintient.
   */
  const [myGroupIds, setMyGroupIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    return new Set(peekCachedQuery<string[]>("groupMemberships") ?? []);
  });
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [emoji, setEmoji] = useState<(typeof ICONS)[number]>(ICONS[0]);
  const [access, setAccess] = useState<Access>("public");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    const rows = await cachedQuery("groupsList", [], async () => {
      const { data } = await api
        .from("groups").select("*").order("created_at", { ascending: false });
      return (data as Group[]) ?? [];
    }, 60_000);
    setGroups(rows);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const rows = await cachedQuery("groupsList", [], async () => {
        const { data } = await api
          .from("groups").select("*").order("created_at", { ascending: false });
        return (data as Group[]) ?? [];
      }, 60_000);
      if (alive) setGroups(rows);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Mes adhésions — une requête, une fois : c'est ce qui distingue « mes
  // groupes » de « découvrir », et c'est la même vérité que le bouton
  // Rejoindre écrit.
  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;

    cachedQuery("groupMemberships", [profile.id], async () => {
      const { data } = await api
        .from("group_members")
        .select("group_id")
        .eq("user_id", profile.id);
      return (data as { group_id: string }[] | null) ?? [];
    }, 60_000).then((rows) => {
      if (!alive) return;
      setMyGroupIds(new Set(rows.map((r) => r.group_id)));
    });

    return () => {
      alive = false;
    };
  }, [profile?.id]);

  /**
   * Rejoindre un groupe — on écrit une **adhésion**, pas un compteur.
   *
   * L'ancien chemin recopiait `groups.members` et `member_count`. Deux
   * raisons de ne plus le faire : la RLS réserve la mise à jour du
   * groupe à son créateur (un rejoignant n'écrit donc rien), et le
   * compteur est un cache recalculé par un déclencheur. Écrire la ligne
   * d'adhésion est la seule action juste — et la seule que la base
   * accepte de quelqu'un qui n'a pas créé le groupe.
   */
  async function join(g: Group) {
    if (!profile) return;
    // Sur demande : la page du salon montre ses règles et la porte.
    if (g.visibility === "demande") return router.push(`/groups/${g.id}`);
    const { error } = await api
      .from("group_members")
      .insert({ group_id: g.id, user_id: profile.id, role: "member" });

    // Rejoindre deux fois n'est pas une faute : la clé primaire
    // `(group_id, user_id)` la refuse. On ne crie que sur un vrai refus.
    if (error && !/duplicate|unique/i.test(error.message)) {
      return toast("Impossible de rejoindre", "err");
    }

    invalidateCache("groupsList");
    invalidateCache("groupMemberships");
    setMyGroupIds((prev) => new Set(prev).add(g.id));
    setGroups((prev) =>
      (prev ?? []).map((x) =>
        x.id === g.id ? { ...x, member_count: (x.member_count || 0) + 1 } : x,
      ),
    );
    toast("Groupe rejoint");
  }

  async function create() {
    if (!profile) return;
    if (!name.trim()) return toast("Donne un nom au groupe", "err");

    setBusy(true);
    const { data, error } = await api
      .from("groups")
      .insert({
        name: name.trim(),
        description: desc.trim(),
        category,
        emoji,
        visibility: access,
        created_by: profile.id,
        members: [profile.id],
        member_count: 1,
      })
      .select("id")
      .single();

    setBusy(false);
    if (error) return toast(`Erreur : ${error.message}`, "err");

    // Tout groupe naît avec son #général : sans canal, l'écran du groupe
    // n'a ni discussion active ni composeur — un chargement sans fin.
    // Le backfill de 004_foundation.sql fait la même chose pour les
    // groupes créés avant les canaux.
    const gid = (data as { id: string } | null)?.id;
    let setupError: string | null = null;
    if (gid) {
      // Le créateur est membre **owner** de son groupe : sans cette
      // ligne, il ne serait membre d'aucun rôle, les fonctions de rôle
      // le liraient comme un inconnu, et il ne pourrait pas être
      // reconnu comme propriétaire dans la salle des membres.
      const { error: ownerError } = await api.from("group_members").insert({
        group_id: gid,
        user_id: profile.id,
        role: "owner",
      });
      if (ownerError) setupError = `rôle de créateur non enregistré (${ownerError.message})`;
      invalidateCache("groupsList");
      invalidateCache("groupMemberships");
      setMyGroupIds((prev) => new Set(prev).add(gid));
      const { error: channelError } = await api.from("channels").insert({
        group_id: gid,
        slug: "general",
        name: "général",
        topic: "Conversation principale du groupe.",
        position: 0,
        created_by: profile.id,
      });
      // Un groupe sans canal s'ouvre sur un écran qui ne peut rien
      // afficher. Le groupe existe déjà : on le dit au lieu de laisser
      // croire que tout est prêt.
      if (channelError) {
        setupError = setupError
          ? `${setupError} ; canal #général non créé (${channelError.message})`
          : `canal #général non créé (${channelError.message})`;
      }
    }

    setOpen(false);
    setName(""); setDesc("");
    if (setupError) {
      toast(`Salon créé, mais ${setupError}.`, "err");
    } else {
      toast("Salon créé");
    }
    load();
  }

  const q = query.trim().toLowerCase();
  const visible = (groups ?? []).filter(
    (g) => !q
      || g.name.toLowerCase().includes(q)
      || g.description.toLowerCase().includes(q),
  );

  const amMember = (g: Group) =>
    myGroupIds.has(g.id) || g.created_by === profile?.id;

  const mine = visible.filter(amMember);
  const others = visible.filter((g) => !amMember(g));

  return (
    <AppShell
      title="Salons"
      path="~/groupes"
      action={
        <button
          type="button"
          className="btn pri"
          style={{ height: 36, padding: "0 14px", fontSize: 13 }}
          data-tour="groups-new"
          onClick={() => setOpen(true)}
        >
          <FxIcon name="plus" size={16} />
          Créer
        </button>
      }
    >
      <div data-tour="groups-list">
        <label className="search" style={{ marginTop: 4 }}>
          <FxIcon name="search" size={20} />
          <input
            aria-label="Rechercher un salon"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un salon"
          />
        </label>

        {groups === null && (
          <SpaceSkeleton label="Chargement des salons" />
        )}

        {groups !== null && visible.length === 0 && (
          <div className="dn-empty" role="status">
            <HouseArt file="coucou" />
            <b>{q ? "Aucun résultat" : "Pas encore de salon"}</b>
            <p>{q ? "Essaie un autre nom, ou crée ce salon." : "Tu peux créer le premier et inviter des membres."}</p>
          </div>
        )}

        {mine.length > 0 && (
          <>
            <div className="sec-t">
              <h2 className="disp">Mes salons</h2>
            </div>
            <div className="sp-grid casc">
              {mine.map((g) => (
                <SpaceCard
                  key={g.id}
                  seed={g.id}
                  icon={g.emoji}
                  name={g.name}
                  description={g.description}
                  members={Math.max(1, g.member_count || 1)}
                  label={g.visibility === "secret" ? "Secret" : g.category}
                  href={`/groups/${g.id}`}
                />
              ))}
            </div>
          </>
        )}

        {others.length > 0 && (
          <>
            <div className="sec-t" style={{ paddingTop: 18 }}>
              <h2 className="disp">Découvrir</h2>
            </div>
            <div className="sp-grid casc">
              {others.map((g) => (
                <SpaceCard
                  key={g.id}
                  seed={g.id}
                  icon={g.emoji}
                  name={g.name}
                  description={g.description}
                  members={Math.max(1, g.member_count || 1)}
                  label={g.visibility === "demande" ? "Sur demande" : g.category}
                  joinLabel={g.visibility === "demande" ? "Voir" : undefined}
                  onJoin={() => join(g)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="Nouveau salon">
        <div className="mb-4">
          <label className="label mb-1.5 block text-chalk">
            Nom
          </label>
          <input value={name} aria-label="Nom du salon" onChange={(e) => setName(e.target.value)}
            placeholder="ex: Algo & Structures L2"
            className="h-(--h-input) w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5
              text-15 shadow-sh-1 placeholder:text-chalk-4" />
        </div>

        <div className="mb-4">
          <label className="label mb-1.5 block text-chalk">
            Description
          </label>
          <textarea value={desc} aria-label="Description du salon" onChange={(e) => setDesc(e.target.value)} rows={2}
            placeholder="À quoi sert ce salon ?"
            className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
              text-15 shadow-sh-1 placeholder:text-chalk-4" />
        </div>

        <div className="mb-4"><AccessField value={access} onChange={setAccess} /></div>

        <div className="mb-4">
          <label className="label mb-1.5 block text-chalk">
            Catégorie
          </label>
          <select value={category} aria-label="Catégorie du salon" onChange={(e) => setCategory(e.target.value)}
            className="h-(--h-input) w-full cursor-pointer rounded-(--radius-input) border border-line-3
              bg-surface px-3.5 text-15 shadow-sh-1">
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>

        <div className="mb-4">
          <label className="label mb-1.5 block text-chalk">
            Icône
          </label>
          <div className="mt-1.5 grid grid-cols-5 gap-1.5">
            {ICONS.map((name) => (
              <button key={name} type="button" onClick={() => setEmoji(name)}
                aria-label={`Icône ${name}`} aria-pressed={emoji === name}
                className={`flex aspect-square items-center justify-center rounded-(--radius-input)
                  border-(--bw-thin) text-signal-d transition-[transform,border-color]
                  ${emoji === name
                    ? "border-line-3 bg-surface"
                    : "border-line-2 bg-surface-2 hover:border-line-3"}`}
              >
                <Icon name={name} size={18} strokeWidth={1.7} />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-1 flex gap-2.5">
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
