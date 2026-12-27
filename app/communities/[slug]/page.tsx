"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading, PrimaryButton } from "@/components/Avatar";
import { keepScores } from "@/lib/score-guard";
import { CommentsPanel } from "@/components/CommentsPanel";
import { Icon } from "@/components/Icon";
import { toneFor } from "@/lib/ui/tone";
import { FxIcon } from "@/components/flamme/FxIcon";
import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { useSession } from "@/hooks/useSession";
import { usePostActions } from "@/hooks/usePostActions";
import { movePostScore, usePostGestures } from "@/hooks/usePostGestures";
import { findUserByPseudo } from "@/lib/repo";
import {
  ROLE_LABEL, VISIBILITY_LABEL,
  fetchCommunityBySlug, fetchCommunityMembers, fetchCommunityPosts,
  isCommunityStaff, joinCommunity, leaveCommunity, myRole,
  removeCommunityMember, setCommunityMemberRole, toggleCommunityPostPin,
  type CommunityMemberRow, type CommunityPost,
} from "@/lib/communities";
import type { Community, CommunityRole } from "@/lib/types";
import { MemberRow, SettingsSheet } from "@/components/communities/CommunityAdmin";
import { SlideMark } from "@/components/flamme/SlideMark";
import { Swap } from "@/components/flamme/Swap";

export default function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();

  const [community, setCommunity] = useState<Community | null | undefined>(undefined);
  const [members, setMembers] = useState<CommunityMemberRow[]>([]);
  const [posts, setPosts] = useState<CommunityPost[] | null>(null);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<"new" | "top" | "active">("new");
  const [pendingNew, setPendingNew] = useState(0);

  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [invite, setInvite] = useState("");

  const role = myRole(members, profile?.id ?? null);
  const staff = isCommunityStaff(role);
  const amMember = role !== null || community?.created_by === profile?.id;
  const canPost =
    community != null &&
    (community.visibility === "public" || amMember);

  const loadPosts = async (communityId: string) => {
    const rows = await fetchCommunityPosts(communityId);
    setPosts(rows);
  };

  useEffect(() => {
    if (!slug) return;
    let alive = true;

    fetchCommunityBySlug(slug).then(async (c) => {
      if (!alive) return;
      setCommunity(c);
      if (!c) return;
      const [ms, rows] = await Promise.all([
        fetchCommunityMembers(c.id),
        fetchCommunityPosts(c.id),
      ]);
      if (!alive) return;
      setMembers(ms);
      setPosts(rows);
    });

    return () => {
      alive = false;
    };
  }, [slug, profile]);

  // Fil de communauté vivant : les nouvelles publications sont annoncées
  // sans déplacer le contenu sous le doigt. Les compteurs et suppressions
  // se resynchronisent en arrière-plan, avec une revalidation au retour.
  useEffect(() => {
    if (!community?.id) return;
    let alive = true;
    const refresh = async () => {
      const since = Date.now();
      const rows = await fetchCommunityPosts(community.id);
      if (!alive) return;
      setPosts((prev) => keepScores(rows, prev, since));
    };

    const channel = api
      .channel(`community-feed-${community.id}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "posts",
        filter: `community_id=eq.${community.id}`,
      }, ({ new: row }: { new: { author_id?: string } }) => {
        if (row?.author_id !== profile?.id) {
          setPendingNew((count) => count + 1);
        }
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "posts",
        filter: `community_id=eq.${community.id}`,
      }, () => void refresh())
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "posts",
        filter: `community_id=eq.${community.id}`,
      }, () => void refresh())
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "community_pinned_posts",
        filter: `community_id=eq.${community.id}`,
      }, () => void refresh())
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "community_pinned_posts",
        filter: `community_id=eq.${community.id}`,
      }, () => void refresh())
      .subscribe();

    // La communauté est aussi un espace partagé : les membres et le nombre
    // affiché doivent suivre les entrées/sorties des autres sans navigation.
    const memberChannel = api
      .channel(`community-members-${community.id}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "community_members",
        filter: `community_id=eq.${community.id}`,
      }, () => {
        void fetchCommunityMembers(community.id).then((rows) => {
          if (!alive) return;
          setMembers(rows);
          setCommunity((current) => current ? { ...current, member_count: rows.length } : current);
        });
      })
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "community_members",
        filter: `community_id=eq.${community.id}`,
      }, () => {
        void fetchCommunityMembers(community.id).then((rows) => {
          if (!alive) return;
          setMembers(rows);
          setCommunity((current) => current ? { ...current, member_count: rows.length } : current);
        });
      })
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      // Au retour, on affiche les nouvelles discussions immédiatement et
      // on réhydrate les gestes privés (likes, réactions, reposts, signets).
      setPendingNew(0);
      void loadPosts(community.id);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
      void api.removeChannel(channel);
      void api.removeChannel(memberChannel);
    };
    // posts intentionally excluded: a refresh caused by realtime must not
    // tear down and recreate its own channel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [community?.id, profile?.id]);

  const sortedPosts = useMemo(() => {
    const rows = [...(posts ?? [])];
    rows.sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      if (sortMode === "top") {
        return (b.likes ?? 0) - (a.likes ?? 0)
          || (b.comments ?? 0) - (a.comments ?? 0);
      }
      if (sortMode === "active") {
        return (b.comments ?? 0) - (a.comments ?? 0) || (b.likes ?? 0) - (a.likes ?? 0);
      }
      return b.created_at.localeCompare(a.created_at);
    });
    return rows;
  }, [posts, sortMode]);

  /* Un seul score par publication, le même que dans le fil : deux ▲ côte à
     côte avec deux nombres différents ne se lisaient pas. */
  const { propsFor } = usePostGestures({
    me: profile?.id,
    posts,
    onScore: (id, delta) => setPosts((prev) => (prev ? movePostScore(prev, id, delta) : prev)),
    onReposted: () => { if (community) void loadPosts(community.id); },
  });

  async function onToggleCommunityPin(postId: string) {
    if (!community || !profile || !staff) return;
    const { pinned, error } = await toggleCommunityPostPin(community.id, postId, profile.id);
    if (error) return toast("Impossible de modifier l'épingle", "err");
    await loadPosts(community.id);
    toast(pinned ? "Publication épinglée en haut du fil" : "Épingle retirée");
  }

  const postActions = usePostActions({
    meId: profile?.id,
    onDeleted: (postId) => {
      setPosts((prev) => (prev === null ? prev : prev.filter((p) => p.id !== postId)));
      if (community) void loadPosts(community.id);
    },
    onUpdated: (postId, text) => {
      setPosts((prev) =>
        (prev ?? []).map((p) => (p.id === postId ? { ...p, text } : p)),
      );
    },
  });

  async function publish() {
    if (!community || !profile) return;
    if (!title.trim() && !draft.trim()) return toast("Écris un titre ou un message", "err");

    setBusy(true);
    const { error } = await api.from("posts").insert({
      author_id: profile.id,
      title: title.trim(),
      text: draft.trim(),
      has_code: false,
      code: "",
      lang: "",
      community_id: community.id,
    });
    setBusy(false);
    if (error) return toast(`Erreur : ${error.message}`, "err");

    setTitle("");
    setDraft("");
    toast("Publié");
    await loadPosts(community.id);
  }

  /* Le compte vient de la liste elle-même : ajouter un à la main comptait deux
     fois quand le temps réel avait déjà relu les membres. */
  async function refreshMembers(id: string) {
    const rows = await fetchCommunityMembers(id);
    setMembers(rows);
    setCommunity((prev) => (prev ? { ...prev, member_count: rows.length } : prev));
  }

  async function join() {
    if (!community || !profile) return;
    const { error } = await joinCommunity(community.id, profile.id);
    if (error && !/duplicate|unique/i.test(error)) {
      return toast(`Erreur : ${error}`, "err");
    }
    await refreshMembers(community.id);
    toast("Communauté rejointe");
  }

  async function leave() {
    if (!community || !profile) return;
    const { error } = await leaveCommunity(community.id, profile.id);
    if (error) return toast(`Erreur : ${error}`, "err");
    await refreshMembers(community.id);
    toast("Tu as quitté la communauté");
  }

  /* Un seul bouton pour entrer et sortir : il change d'état sur place. Fermé
     pendant l'envoi, un double clic ne fait pas entrer puis ressortir. */
  async function toggleMembership(leaving: boolean) {
    setMoving(true);
    await (leaving ? leave() : join()).finally(() => setMoving(false));
  }

  async function changeRole(member: CommunityMemberRow, next: CommunityRole) {
    if (!community) return;
    const { error } = await setCommunityMemberRole(community.id, member.user_id, next);
    if (error) return toast(`Erreur : ${error}`, "err");
    await refreshMembers(community.id);
  }

  async function remove(member: CommunityMemberRow) {
    if (!community) return;
    const { error } = await removeCommunityMember(community.id, member.user_id);
    if (error) return toast(`Erreur : ${error}`, "err");
    await refreshMembers(community.id);
  }

  if (community === undefined) {
    return (
      <AppShell title="Communauté" path="~/communautés">
        <Loading label="Chargement de la communauté" />
      </AppShell>
    );
  }

  if (community === null) {
    return (
      <AppShell title="Communauté" path="~/communautés">
        <EmptyState
          title="Communauté introuvable" art="loupe"
          action={<PrimaryButton icon="grid" onClick={() => router.push("/communities")}>Voir les communautés</PrimaryButton>}
        />
      </AppShell>
    );
  }

  const tone = toneFor(community.slug);

  return (
    <AppShell
      title={community.name}
      path={`~/communautés/${community.slug}`}
    >
      <div>
        <header
          className="dn-hero"
          style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}
        >
          {staff && (
            <button
              type="button"
              className="ib dn-hero-set"
              aria-label="Réglages"
              onClick={() => setSettingsOpen(true)}
            >
              <FxIcon name="settings" size={20} />
            </button>
          )}
          <h2>{community.name}</h2>
          {community.description ? <p>{community.description}</p> : null}
          <div className="dn-hero-meta">
            <span>
              <FxIcon name="users" size={17} />
              {community.member_count} membre{community.member_count !== 1 ? "s" : ""}
            </span>
            <span>
              <FxIcon name={community.visibility === "private" ? "lock" : "hash"} size={17} />
              {VISIBILITY_LABEL[community.visibility]}
            </span>
            {role && (
              <span>
                <FxIcon name="star" size={17} />
                {ROLE_LABEL[role]}
              </span>
            )}
          </div>
          <div className="dn-hero-acts">
            {!(amMember && community.created_by === profile?.id) && (
              <button
                type="button"
                disabled={moving}
                onClick={() => void toggleMembership(amMember)}
                className={amMember ? "btn out" : "btn"}
              >
                <Swap>{amMember ? "Quitter" : "Rejoindre"}</Swap>
              </button>
            )}
            <button type="button" onClick={() => setMembersOpen(true)} className={amMember ? "btn" : "btn out"}>
              Voir les membres
            </button>
          </div>
        </header>

        {community.rules.trim() && (
          <details className="dn-rules">
            <summary>Règlement</summary>
            <p>{community.rules}</p>
          </details>
        )}

        {canPost && (
          <div className="rcard" style={{ margin: "0 12px 14px", display: "grid", gap: 10 }}>
            <label htmlFor="community-post-title" className="sr-only">
              Titre facultatif de la publication
            </label>
            <input
              id="community-post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="Titre facultatif"
              style={{
                height: 44,
                width: "100%",
                borderRadius: 14,
                background: "var(--raised)",
                border: 0,
                padding: "0 14px",
                fontSize: 15,
                color: "var(--tx)",
                outline: "none",
              }}
            />
            <textarea
              aria-label="Publier un message dans la communauté"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={2}
              placeholder={`Publier dans ${community.name}…`}
              style={{
                width: "100%",
                borderRadius: 14,
                background: "var(--raised)",
                border: 0,
                padding: "12px 14px",
                fontSize: 15,
                lineHeight: 1.55,
                color: "var(--tx)",
                outline: "none",
                resize: "vertical",
              }}
            />
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={publish}
                disabled={busy}
                className="btn pri"
                style={{ height: 38, padding: "0 16px", fontSize: 13 }}
              >
                <FxIcon name="send" size={15} />
                Publier
              </button>
            </div>
          </div>
        )}

        {posts !== null && posts.length > 0 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "0 16px 12px",
            }}
          >
            <div className="chips" role="group" aria-label="Trier les discussions">
          <SlideMark on={sortMode} />
              {([
                ["new", "Récentes"],
                ["top", "Populaires"],
                ["active", "Actives"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sortMode === value}
                  onClick={() => setSortMode(value)}
                  className={`chip${sortMode === value ? " on" : ""}`}
                  style={{ height: 34, fontSize: 13 }}
                >
                  {label}
                </button>
              ))}
            </div>
            {pendingNew > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPendingNew(0);
                  if (community) void loadPosts(community.id);
                }}
                className="btn pri"
                style={{ height: 34, padding: "0 13px", fontSize: 13 }}
              >
                {pendingNew} nouvelle{pendingNew > 1 ? "s" : ""} discussion{pendingNew > 1 ? "s" : ""}
              </button>
            )}
          </div>
        )}

        {posts === null && (
          <p className="meta" style={{ padding: "24px 16px" }}>Chargement des discussions…</p>
        )}

        {posts?.length === 0 && (
          <p className="meta" style={{ padding: "24px 16px" }}>Aucune publication pour l&apos;instant.</p>
        )}

        {sortedPosts.map((p) => {
          return (
          <div key={p.id} style={{ marginBottom: 14 }}>
            {p.is_pinned || staff ? (
            <div className="dn-cvote">
              {p.is_pinned && !staff && (
                <span className="dn-cvote-pin on"><FxIcon name="pin" size={15} /> Épinglé</span>
              )}
              {staff && (
                <button
                  type="button"
                  onClick={() => void onToggleCommunityPin(p.id)}
                  aria-pressed={p.is_pinned}
                  className={`dn-cvote-pin${p.is_pinned ? " on" : ""}`}
                >
                  <FxIcon name="pin" size={15} />
                  <Swap>{p.is_pinned ? "Épinglé" : "Épingler"}</Swap>
                </button>
              )}
            </div>
            ) : null}
            <PostCard
            post={p}
            meId={profile?.id ?? null}
            {...propsFor(p.id)}
            onQuoted={() => { if (community) void loadPosts(community.id); }}
            onOpenComments={setCommentsFor}
            onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)}
            isMine={postActions.isMine(p)}
            {...postActions.cardProps}
            />
          </div>
          );
        })}
      </div>

      <PostOwnerTools actions={postActions} />

      <CommentsPanel
        postId={commentsFor}
        open={commentsFor !== null}
        onClose={() => setCommentsFor(null)}
        me={profile?.id ?? null}
        canModerate={
          commentsFor !== null &&
          (
            posts?.find((p) => p.id === commentsFor)?.author_id === profile?.id ||
            staff
          )
        }
      />

      {/* Membres et rôles */}
      <Sheet open={membersOpen} onClose={() => setMembersOpen(false)}
        title={`Membres · ${community.member_count}`}>
        {staff && (
          <div className="mb-4 flex gap-2">
            <input value={invite} aria-label="Inviter par pseudo" onChange={(e) => setInvite(e.target.value)}
              placeholder="Inviter par pseudo (@…)"
              className="h-(--h-input) flex-1 rounded-(--radius-input) border border-line-3 bg-surface
                px-3.5 text-15 shadow-sh-1 placeholder:text-chalk-4" />
            <button type="button" onClick={addInvite}
              className="mo-press rounded-(--radius-input) border border-line-3 bg-signal px-4
                text-sm font-bold text-void shadow-sh-1">
              Ajouter
            </button>
          </div>
        )}

        {members.map((m) => (
          <MemberRow
            key={m.user_id}
            m={m}
            staff={staff}
            meId={profile?.id ?? null}
            onChangeRole={(next) => changeRole(m, next)}
            onRemove={() => remove(m)}
          />
        ))}
      </Sheet>

      {/* Réglages (équipe) */}
      {staff && (
        <SettingsSheet
          community={community}
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onSaved={(next) => {
            setCommunity(next);
            setSettingsOpen(false);
          }}
          onDeleted={() => router.push("/communities")}
        />
      )}
    </AppShell>
  );

  // Enveloppe locale : l'ajout par pseudo est un insert direct, pour que la
  // même politique (staff) décide. On relit la liste après coup.
  async function addInvite() {
    if (!community) return;
    const target = invite.trim().replace(/^@/, "");
    if (!target) return;
    const { user } = await findUserByPseudo(target);
    if (!user) return toast("Aucun compte trouvé", "err");
    const { error } = await api
      .from("community_members")
      .insert({ community_id: community.id, user_id: user.id, role: "member" });
    if (error) return toast(`Erreur : ${error.message}`, "err");
    setInvite("");
    await refreshMembers(community.id);
    toast("Membre ajouté");
  }
}

