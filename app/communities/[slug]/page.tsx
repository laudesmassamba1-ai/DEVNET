"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useState } from "react";
import { AppShell, IconButton } from "@/components/AppShell";
import { Avatar, EmptyState, Loading, PrimaryButton } from "@/components/Avatar";
import { CommentsPanel } from "@/components/CommentsPanel";
import { Field } from "@/components/Field";
import { Icon, asIconName } from "@/components/Icon";
import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { useSession } from "@/hooks/useSession";
import { usePostActions } from "@/hooks/usePostActions";
import {
  fetchLikedPostIds,
  fetchMyReactions,
  fetchRepostIds,
  setReaction,
  toggleLike,
  toggleRepost,
} from "@/lib/social";
import { fetchBookmarkedPostIds, toggleBookmark } from "@/lib/signets";
import { fetchCommunityVotes, setCommunityVote, type CommunityVoteMap, type CommunityVoteValue } from "@/lib/community-votes";
import { findUserByPseudo } from "@/lib/repo";
import {
  ROLE_LABEL, VISIBILITY_HELP, VISIBILITY_LABEL, deleteCommunity,
  fetchCommunityBySlug, fetchCommunityMembers, fetchCommunityPosts,
  isCommunityStaff, joinCommunity, leaveCommunity, myRole,
  removeCommunityMember, setCommunityMemberRole, updateCommunity,
  type CommunityMemberRow, type CommunityPost,
} from "@/lib/communities";
import type { Community, CommunityRole, CommunityVisibility } from "@/lib/types";

const ICONS = ["globe", "code", "terminal", "bolt", "grid",
  "layers", "lock", "package", "star", "server"] as const;
const VISIBILITIES: CommunityVisibility[] = ["public", "restricted", "private"];

export default function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();

  const [community, setCommunity] = useState<Community | null | undefined>(undefined);
  const [members, setMembers] = useState<CommunityMemberRow[]>([]);
  const [posts, setPosts] = useState<CommunityPost[] | null>(null);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [reactions, setReactions] = useState<Record<string, string>>({});
  const [repostedIds, setRepostedIds] = useState<string[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [communityVotes, setCommunityVotes] = useState<CommunityVoteMap>({});
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<"new" | "top" | "active">("new");
  const [pendingNew, setPendingNew] = useState(0);

  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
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
    if (!profile?.id) {
      setLikedIds([]);
      setReactions({});
      setRepostedIds([]);
      setBookmarkedIds([]);
      return;
    }
    const ids = rows.map((row) => row.id);
    const voteState = await fetchCommunityVotes(communityId, ids, profile?.id ?? null);
    setCommunityVotes(voteState);
    const [likes, ownReactions, reposts, bookmarks] = await Promise.all([
      fetchLikedPostIds(profile.id, ids),
      fetchMyReactions(profile.id, ids),
      fetchRepostIds(profile.id, ids),
      fetchBookmarkedPostIds(profile.id, ids),
    ]);
    setLikedIds(likes);
    setReactions(ownReactions);
    setRepostedIds(reposts);
    setBookmarkedIds(bookmarks);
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
      const voteState = await fetchCommunityVotes(c.id, rows.map((row) => row.id), profile?.id ?? null);
      if (!alive) return;
      setCommunityVotes(voteState);
      if (profile?.id) {
        const ids = rows.map((row) => row.id);
        const [likes, ownReactions, reposts, bookmarks] = await Promise.all([
          fetchLikedPostIds(profile.id, ids),
          fetchMyReactions(profile.id, ids),
          fetchRepostIds(profile.id, ids),
          fetchBookmarkedPostIds(profile.id, ids),
        ]);
        if (alive) {
          setLikedIds(likes);
          setReactions(ownReactions);
          setRepostedIds(reposts);
          setBookmarkedIds(bookmarks);
        }
      } else {
        setLikedIds([]);
        setReactions({});
        setRepostedIds([]);
        setBookmarkedIds([]);
      }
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
      const rows = await fetchCommunityPosts(community.id);
      if (!alive) return;
      setPosts(rows);
      const voteState = await fetchCommunityVotes(community.id, rows.map((post) => post.id), profile?.id ?? null);
      if (!alive) return;
      setCommunityVotes(voteState);
      if (profile?.id) {
        setLikedIds(await fetchLikedPostIds(profile.id, rows.map((post) => post.id)));
      }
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
      .on("postgres_changes", {
        event: "*", schema: "public", table: "community_post_votes",
        filter: `community_id=eq.${community.id}`,
      }, () => {
        void fetchCommunityVotes(community.id, (posts ?? []).map((post) => post.id), profile?.id ?? null)
          .then(setCommunityVotes);
      })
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
        return (communityVotes[b.id]?.score ?? 0) - (communityVotes[a.id]?.score ?? 0)
          || (b.likes ?? 0) - (a.likes ?? 0)
          || (b.comments ?? 0) - (a.comments ?? 0);
      }
      if (sortMode === "active") {
        return (b.comments ?? 0) - (a.comments ?? 0) || (b.likes ?? 0) - (a.likes ?? 0);
      }
      return b.created_at.localeCompare(a.created_at);
    });
    return rows;
  }, [posts, sortMode, communityVotes]);

  async function onToggleLike(id: string) {
    if (!profile) return;
    const wasLiked = likedIds.includes(id);
    setLikedIds((prev) => wasLiked ? prev.filter((x) => x !== id) : [...prev, id]);
    setPosts((prev) =>
      (prev ?? []).map((p) =>
        p.id === id ? { ...p, likes: Math.max(0, (p.likes || 0) + (wasLiked ? -1 : 1)) } : p,
      ),
    );
    const { error } = await toggleLike(id, profile.id, wasLiked);
    if (error) {
      setLikedIds((prev) => wasLiked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id));
      setPosts((prev) =>
        (prev ?? []).map((p) =>
          p.id === id ? { ...p, likes: Math.max(0, (p.likes || 0) + (wasLiked ? 1 : -1)) } : p,
        ),
      );
      toast("Vote impossible", "err");
    }
  }

  async function onVote(id: string, requested: Exclude<CommunityVoteValue, 0>) {
    if (!community || !profile) return;
    const before = communityVotes[id] ?? { score: 0, ownVote: 0 as CommunityVoteValue };
    const next: CommunityVoteValue = before.ownVote === requested ? 0 : requested;
    const delta = next - before.ownVote;
    setCommunityVotes((current) => ({
      ...current,
      [id]: { score: before.score + delta, ownVote: next },
    }));
    const result = await setCommunityVote(community.id, id, profile.id, requested);
    if (result.error) {
      setCommunityVotes((current) => ({ ...current, [id]: before }));
      toast("Vote impossible", "err");
      return;
    }
    setCommunityVotes((current) => ({
      ...current,
      [id]: { score: before.score + delta, ownVote: result.vote },
    }));
  }

  async function onReact(id: string, emoji: string | null) {
    if (!profile) return;
    const before = reactions[id] ?? null;
    setReactions((prev) => {
      const next = { ...prev };
      if (emoji) next[id] = emoji;
      else delete next[id];
      return next;
    });
    const { error } = await setReaction(id, profile.id, emoji);
    if (error) {
      setReactions((prev) => {
        const next = { ...prev };
        if (before) next[id] = before;
        else delete next[id];
        return next;
      });
      toast("Réaction impossible", "err");
    }
  }

  async function onRepost(id: string) {
    if (!profile) return;
    const wasReposted = repostedIds.includes(id);
    setRepostedIds((prev) => wasReposted ? prev.filter((x) => x !== id) : [...prev, id]);
    const { reposted, error, repostId } = await toggleRepost(id, profile.id);
    if (error) {
      setRepostedIds((prev) => wasReposted ? [...new Set([...prev, id])] : prev.filter((x) => x !== id));
      toast(error, "err");
      return;
    }
    setRepostedIds((prev) => {
      const next = new Set(prev);
      if (reposted) {
        next.add(id);
        if (repostId) next.add(repostId);
      } else {
        next.delete(id);
        if (repostId) next.delete(repostId);
      }
      return [...next];
    });
    toast(reposted ? "Republié dans ton fil" : "Republication retirée");
    if (community) void loadPosts(community.id);
  }

  async function onBookmark(id: string) {
    if (!profile) return;
    const wasBookmarked = bookmarkedIds.includes(id);
    setBookmarkedIds((prev) =>
      wasBookmarked ? prev.filter((x) => x !== id) : [...prev, id],
    );
    const { bookmarked, error } = await toggleBookmark(id, profile.id, wasBookmarked);
    if (error) {
      setBookmarkedIds((prev) =>
        wasBookmarked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
      );
      toast("Enregistrement impossible", "err");
      return;
    }
    setBookmarkedIds((prev) =>
      bookmarked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );
  }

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

  async function join() {
    if (!community || !profile) return;
    const { error } = await joinCommunity(community.id, profile.id);
    if (error && !/duplicate|unique/i.test(error)) {
      return toast(`Erreur : ${error}`, "err");
    }
    setMembers(await fetchCommunityMembers(community.id));
    setCommunity((prev) =>
      prev ? { ...prev, member_count: (prev.member_count || 0) + 1 } : prev,
    );
    toast("Communauté rejointe");
  }

  async function leave() {
    if (!community || !profile) return;
    const { error } = await leaveCommunity(community.id, profile.id);
    if (error) return toast(`Erreur : ${error}`, "err");
    setMembers(await fetchCommunityMembers(community.id));
    toast("Tu as quitté la communauté");
  }

  async function changeRole(member: CommunityMemberRow, next: CommunityRole) {
    if (!community) return;
    const { error } = await setCommunityMemberRole(community.id, member.user_id, next);
    if (error) return toast(`Erreur : ${error}`, "err");
    setMembers(await fetchCommunityMembers(community.id));
  }

  async function remove(member: CommunityMemberRow) {
    if (!community) return;
    const { error } = await removeCommunityMember(community.id, member.user_id);
    if (error) return toast(`Erreur : ${error}`, "err");
    setMembers(await fetchCommunityMembers(community.id));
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
          icon={<Icon name="lock" size={20} strokeWidth={1.5} />}
          title="Communauté introuvable"
          action={<PrimaryButton icon="grid" onClick={() => router.push("/communities")}>Voir les communautés</PrimaryButton>}
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title={community.name}
      path={`~/communautés/${community.slug}`}
      action={
        <IconButton
          label="Membres"
          name="groups"
          onClick={() => setMembersOpen(true)}
        />
      }
    >
      <div className="px-(--gutter) pt-3">
        {/* En-tête : icône, nom, visibilité, compteur, et l'action join/leave. */}
        <header className="depth-card mb-4 rounded-(--radius-card) border border-edge glass-flat p-4">
          <div className="flex items-start gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-(--radius-input)
              border border-line-3 bg-surface-2 text-signal-d">
              <Icon name={asIconName(community.icon, "globe")} size={20} strokeWidth={1.6} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-17 font-extrabold text-chalk">{community.name}</h1>
                <span className="rounded-(--radius-chip) border border-line-3 px-2 py-0.5
                  text-12 font-bold uppercase tracking-[0.12em] text-chalk-3">
                  {VISIBILITY_LABEL[community.visibility]}
                </span>
              </div>
              <p className="mt-1 text-13 leading-relaxed text-chalk-2">
                {community.description || "Pas encore de description."}
              </p>
              <p className="mt-1 font-mono text-12 text-chalk-4">
                {community.member_count} membre{community.member_count !== 1 ? "s" : ""}
                {role && ` · vous êtes ${ROLE_LABEL[role]}`}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              {staff && (
                <IconButton
                  label="Réglages"
                  name="settings"
                  onClick={() => setSettingsOpen(true)}
                />
              )}
              {amMember ? (
                community.created_by !== profile?.id && (
                  <button type="button" onClick={leave}
                    className="mo-press rounded-(--radius-chip) border border-line-3 px-3.5 py-1.5
                      text-12 font-bold text-chalk-2 hover:text-chalk">
                    Quitter
                  </button>
                )
              ) : (
                <button type="button" onClick={join}
                  className="mo-press rounded-(--radius-chip) border border-line-3 bg-signal px-3.5
                    py-1.5 text-12 font-bold text-void shadow-sh-1">
                  Rejoindre
                </button>
              )}
            </div>
          </div>

          {/* Règlement intérieur : il vit dans la communauté, pas dans un
              écran à part — c'est ce qu'on lit avant de publier. */}
          {community.rules.trim() && (
            <div className="mt-4 rounded-(--radius-input) border border-line-2 bg-surface-2 px-3.5 py-3">
              <p className="mb-1.5 text-12 font-bold uppercase tracking-[0.12em] text-chalk-3">
                Règlement
              </p>
              <p className="whitespace-pre-line text-sm leading-relaxed text-chalk-2">
                {community.rules}
              </p>
            </div>
          )}
        </header>

        {/* Composeur : seulement là où la RLS autorise l'écriture. */}
        {canPost && (
          <div className="mb-4">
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
              className="mb-2 h-(--h-tap) w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5
                text-15 font-semibold tracking-tight shadow-sh-1 placeholder:font-normal
                placeholder:tracking-normal placeholder:text-chalk-4
                focus:-translate-x-px focus:-translate-y-px focus:shadow-[3px_3px_0_var(--color-signal)]"
            />
            <textarea
              aria-label="Publier un message dans la communauté"
              value={draft} onChange={(e) => setDraft(e.target.value)}
              rows={2} placeholder={`Publier dans ${community.name}…`}
              className="mb-2 w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
                text-15 leading-[1.6] shadow-sh-1 placeholder:text-chalk-4
                focus:-translate-x-px focus:-translate-y-px focus:shadow-[3px_3px_0_var(--color-signal)]"
            />
            <div className="flex justify-end">
              <button type="button" onClick={publish} disabled={busy}
                className="mo-press inline-flex h-(--h-tap) items-center gap-2 rounded-(--radius-input)
                  border border-line-3 bg-signal px-4 text-sm font-bold text-void shadow-sh-2
                  disabled:opacity-40">
                <Icon name="send" size={14} />
                Publier
              </button>
            </div>
          </div>
        )}

        {posts !== null && posts.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 border border-line-2 p-1" role="group" aria-label="Trier les discussions">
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
                  className={`min-h-8 px-2.5 text-12 font-bold transition-colors
                    ${sortMode === value ? "bg-signal text-void" : "text-chalk-3 hover:text-chalk"}`}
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
                className="min-h-8 border border-signal bg-signal px-3 text-12 font-bold text-void"
              >
                {pendingNew} nouvelle{pendingNew > 1 ? "s" : ""} discussion{pendingNew > 1 ? "s" : ""}
              </button>
            )}
          </div>
        )}

        {posts === null && <Loading />}

        {posts?.length === 0 && (
          <EmptyState
            icon={<Icon name="terminal" size={20} strokeWidth={1.5} />}
            title="Aucune publication"
          />
        )}

        {sortedPosts.map((p) => (
          <div key={p.id} className="mb-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              {p.is_pinned ? (
                <span className="inline-flex items-center gap-1.5 font-mono text-11 font-bold uppercase tracking-wider text-signal">
                  <Icon name="pin" size={12} /> Épinglé par l'équipe
                </span>
              ) : <span />}
              {staff && (
                <button
                  type="button"
                  onClick={() => void onToggleCommunityPin(p.id)}
                  className="min-h-8 inline-flex items-center gap-1.5 border border-line-2 px-2.5
                    text-12 font-semibold text-chalk-3 transition-colors hover:border-signal hover:text-signal"
                >
                  <Icon name="pin" size={12} />
                  {p.is_pinned ? "Désépingler" : "Épingler"}
                </button>
              )}
            </div>
            <div className="mb-2 flex items-center gap-1.5 border border-line-2 bg-surface/60 px-2 py-1.5">
              <button
                type="button"
                disabled={!profile}
                aria-label={communityVotes[p.id]?.ownVote === 1 ? "Retirer le vote positif" : "Vote positif"}
                aria-pressed={communityVotes[p.id]?.ownVote === 1}
                title="Cette publication mérite de remonter"
                onClick={() => void onVote(p.id, 1)}
                className={`flex size-8 items-center justify-center rounded-sm border text-base font-black transition-colors
                  disabled:cursor-not-allowed disabled:opacity-35
                  ${communityVotes[p.id]?.ownVote === 1 ? "border-signal bg-signal text-void" : "border-transparent text-chalk-3 hover:border-signal/50 hover:text-signal"}`}
              >↑</button>
              <span aria-live="polite" aria-label={`Score communautaire : ${communityVotes[p.id]?.score ?? 0}`}
                className="min-w-7 text-center font-mono text-13 font-bold tabular-nums text-chalk">
                {communityVotes[p.id]?.score ?? 0}
              </span>
              <button
                type="button"
                disabled={!profile}
                aria-label={communityVotes[p.id]?.ownVote === -1 ? "Retirer le vote négatif" : "Vote négatif"}
                aria-pressed={communityVotes[p.id]?.ownVote === -1}
                title="Cette publication mérite de redescendre"
                onClick={() => void onVote(p.id, -1)}
                className={`flex size-8 items-center justify-center rounded-sm border text-base font-black transition-colors
                  disabled:cursor-not-allowed disabled:opacity-35
                  ${communityVotes[p.id]?.ownVote === -1 ? "border-danger bg-danger text-void" : "border-transparent text-chalk-3 hover:border-danger/50 hover:text-danger"}`}
              >↓</button>
              <span className="ml-auto font-mono text-11 uppercase tracking-[0.12em] text-chalk-4">
                score de la communauté
              </span>
              {!profile && <span className="text-11 text-chalk-4">Connecte-toi pour voter</span>}
            </div>
            <PostCard
            post={p}
            meId={profile?.id ?? null}
            liked={likedIds.includes(p.id)}
            reaction={reactions[p.id] ?? null}
            onReact={onReact}
            reposted={repostedIds.includes(p.id)}
            onRepost={onRepost}
            bookmarked={bookmarkedIds.includes(p.id)}
            onBookmark={onBookmark}
            onQuoted={() => { if (community) void loadPosts(community.id); }}
            onToggleLike={onToggleLike}
            onOpenComments={setCommentsFor}
            onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)}
            isMine={postActions.isMine(p)}
            {...postActions.cardProps}
            />
          </div>
        ))}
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
    setMembers(await fetchCommunityMembers(community.id));
    toast("Membre ajouté");
  }
}

function MemberRow({ m, staff, meId, onChangeRole, onRemove }: {
  m: CommunityMemberRow;
  staff: boolean;
  meId: string | null;
  onChangeRole: (role: CommunityRole) => void;
  onRemove: () => void;
}) {
  const isMe = m.user_id === meId;
  return (
    <div className="mb-2 flex items-center gap-2.5 rounded-(--radius-input) card-flat-2
      px-2.5 py-2">
      <Avatar name={m.user?.prenom ?? "?"} color={m.user?.avatar_color} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-13 font-bold text-chalk">
          {m.user?.prenom ?? "Compte supprimé"}
        </p>
        <p className="truncate font-mono text-12 text-chalk-4">@{m.user?.pseudo ?? "—"}</p>
      </div>

      {staff && !isMe ? (
        <select value={m.role} aria-label="Rôle du membre" onChange={(e) => onChangeRole(e.target.value as CommunityRole)}
          className="h-8 cursor-pointer rounded-(--radius-chip) border border-line-3 bg-surface px-2
            text-12 font-bold outline">
          <option value="member">membre</option>
          <option value="moderator">modérateur</option>
          <option value="owner">créateur</option>
        </select>
      ) : (
        <span className={`shrink-0 font-mono text-12 font-bold uppercase tracking-[0.12em]
          ${m.role === "owner" ? "text-warn" : isCommunityStaff(m.role) ? "text-signal" : "text-chalk-4"}`}>
          {ROLE_LABEL[m.role]}
        </span>
      )}

      {staff && !isMe && m.role !== "owner" && (
        <button type="button" onClick={onRemove}
          className="shrink-0 text-12 font-bold text-danger hover:underline">
          Retirer
        </button>
      )}
    </div>
  );
}

function SettingsSheet({ community, open, onClose, onSaved, onDeleted }: {
  community: Community;
  open: boolean;
  onClose: () => void;
  onSaved: (next: Community) => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(community.name);
  const [desc, setDesc] = useState(community.description);
  const [rules, setRules] = useState(community.rules);
  const [icon, setIcon] = useState(community.icon);
  const [visibility, setVisibility] = useState<CommunityVisibility>(community.visibility);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Re-synchronise à l'ouverture : la feuille réutilisée doit refléter
  // l'état courant, pas le premier rendu.
  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(community.name);
    setDesc(community.description);
    setRules(community.rules);
    setIcon(community.icon);
    setVisibility(community.visibility);
    setConfirmDelete(false);
  }, [open, community]);

  async function save() {
    if (!name.trim()) return toast("Le nom est requis", "err");
    setBusy(true);
    const { error } = await updateCommunity(community.id, {
      name: name.trim(),
      description: desc.trim(),
      rules: rules.trim(),
      icon,
      visibility,
    });
    setBusy(false);
    if (error) return toast(`Erreur : ${error}`, "err");
    toast("Réglages enregistrés");
    onSaved({
      ...community,
      name: name.trim(),
      description: desc.trim(),
      rules: rules.trim(),
      icon,
      visibility,
    });
  }

  async function destroy() {
    setBusy(true);
    const { error } = await deleteCommunity(community.id);
    setBusy(false);
    if (error) return toast(`Erreur : ${error}`, "err");
    toast("Communauté supprimée");
    onDeleted();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Réglages">
      <Field label="Nom">
        <input value={name} onChange={(e) => setName(e.target.value)}
          className="h-(--h-input) w-full rounded-(--radius-input) border border-line-3 bg-surface
            px-3.5 text-15 shadow-sh-1" />
      </Field>

      <Field label="Description">
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2}
          className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
            text-15 shadow-sh-1 " />
      </Field>

      <Field label="Règlement intérieur">
        <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={4}
          className="w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 py-3
            text-15 shadow-sh-1 " />
      </Field>

      <Field label="Visibilité">
        <div className="grid grid-cols-3 gap-2">
          {VISIBILITIES.map((v) => (
            <button key={v} type="button" onClick={() => setVisibility(v)}
              className={`mo-press rounded-(--radius-input) border px-2 py-2.5 text-12 font-bold
                ${visibility === v
                  ? "border-line-3 bg-signal text-void"
                  : "border-line-3 bg-surface text-chalk-2"}`}>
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
              className={`flex aspect-square items-center justify-center rounded-(--radius-input)
                border border-line-3 ${icon === k ? "bg-signal text-void" : "bg-surface text-signal-d"}`}>
              <Icon name={k} size={18} strokeWidth={1.6} />
            </button>
          ))}
        </div>
      </Field>

      <button type="button" onClick={save} disabled={busy}
        className="mo-press mb-5 flex h-(--h-tap) w-full items-center justify-center
          rounded-(--radius-input) border border-line-3 bg-signal text-13 font-bold text-void
          shadow-sh-2 disabled:opacity-40">
        Enregistrer
      </button>

      <div className="rounded-(--radius-input) border border-danger/40 p-3.5">
        <p className="text-12 font-bold uppercase tracking-[0.12em] text-danger">Zone sensible</p>
        <p className="mt-1 text-12 text-chalk-3">
          Supprimer la communauté ferme le fil. Les publications survivent,
          détachées de tout rayon.
        </p>
        {confirmDelete ? (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)}
              className="flex-1 rounded-(--radius-input) border border-line-3 py-2 text-12
                font-bold text-chalk-2">
              Annuler
            </button>
            <button type="button" onClick={destroy} disabled={busy}
              className="flex-1 rounded-(--radius-input) border border-danger bg-danger py-2
                text-12 font-bold text-void disabled:opacity-40">
              Supprimer
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)}
            className="mt-3 rounded-(--radius-input) border border-danger px-3.5 py-2 text-12
              font-bold text-danger hover:bg-danger/10">
            Supprimer la communauté
          </button>
        )}
      </div>
    </Sheet>
  );
}
