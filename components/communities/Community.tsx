"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { CommentsPanel } from "@/components/CommentsPanel";
import { About } from "@/components/communities/About";
import { Compose } from "@/components/communities/Compose";
import { FeedBar } from "@/components/communities/FeedBar";
import { FlairTag } from "@/components/communities/FlairTag";
import { Gate } from "@/components/communities/Gate";
import { Head } from "@/components/communities/Head";
import { Manage, type ManageView } from "@/components/communities/Manage";
import { Mine, Welcome } from "@/components/communities/Mine";
import { People } from "@/components/communities/People";
import { TeamTools } from "@/components/communities/TeamTools";
import { useCommunity } from "@/components/communities/useCommunity";
import { useFeed } from "@/components/communities/useFeed";
import { FxIcon } from "@/components/flamme/FxIcon";
import { HouseArt } from "@/components/flamme/HouseArt";
import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { usePostActions } from "@/hooks/usePostActions";
import { usePostGestures } from "@/hooks/usePostGestures";
import { useSession } from "@/hooks/useSession";
import { plainError } from "@/lib/api/call";
import { communitiesChanged, joinCommunity, setMine, type CommunityPost } from "@/lib/communities";
import type { PostWithAuthor } from "@/lib/types";

type Open = "" | "ecrire" | "moi" | "apropos" | "membres" | "accueil" | "equipe";

/** Une communauté : son en-tête, son fil, et ce qui se règle autour. */
export function Community({ slug, panel }: { slug: string; panel: string }) {
  const { profile, loading } = useSession();
  const me = profile?.id ?? null;
  const toast = useToast();
  const router = useRouter();
  const api = useCommunity(slug, me);
  const { place, card, mine, parts, staff, canManageContent, inside } = api;
  const banned = Boolean(card?.ban);
  const readable = Boolean(place) && !(place?.visibility === "private" && !inside);
  const feed = useFeed(place?.id, me, readable);
  const [open, setOpen] = useState<Open>(panel === "file" ? "equipe" : "");
  const [view, setView] = useState<ManageView>("file");
  const [busy, setBusy] = useState(false);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [handled, setHandled] = useState<CommunityPost | null>(null);
  const close = () => setOpen("");
  const canPost = Boolean(place && me && !banned && (inside || place.visibility === "public"));

  const { propsFor } = usePostGestures({
    me: me ?? undefined, posts: feed.posts,
    onScore: (id, delta) => feed.patch(id, (post) => ({ ...post, likes: (post.likes ?? 0) + delta })),
  });
  const actions = usePostActions({
    meId: me, onDeleted: (id) => feed.patch(id, () => null), onUpdated: (id, text) => feed.patch(id, (post) => ({ ...post, text, edited_at: new Date().toISOString() })),
  });
  const onTeam = useCallback((post: PostWithAuthor) => setHandled(post), []);

  async function join() {
    if (!place || !me) return;
    setBusy(true);
    const { error } = await joinCommunity(place.id, me);
    if (error) toast(plainError(error, "Tu n'as pas pu entrer, réessaie"), "err");
    else { communitiesChanged(); await api.reload(); if (place.welcome || parts.rules.length > 0 || parts.flairs.some((one) => one.kind === "member" && !one.staff_only)) setOpen("accueil"); else toast(`Tu es dans ${place.name}`); }
    setBusy(false);
  }
  function notify() {
    if (!place || !mine || !me) return;
    const on = !mine.notify;
    api.changeMine({ notify: on });
    void setMine(place.id, me, { notify: on }).then((error) => {
      if (error) { api.changeMine({ notify: !on }); return toast("Alerte non changée, réessaie", "err"); }
      toast(on ? "Tu seras prévenu de chaque publication" : "Plus d'alerte pour les publications");
    });
  }

  if (loading || place === undefined) return <AppShell title="Communauté" path="~/communautés"><Loading label="Chargement de la communauté" /></AppShell>;
  if (!place || !readable) {
    return (
      <AppShell title="Communauté" path="~/communautés">
        {card && me ? <Gate card={card} me={me} onChange={async () => { communitiesChanged(); await api.reload(); }} /> : <EmptyState title="Communauté introuvable" hint="Elle a été supprimée, ou l'adresse est incomplète." art="loupe" action={<Link className="btn pri" href="/communities">Voir les communautés</Link>} />}
      </AppShell>
    );
  }

  const { ask, posts } = feed;
  const plain = !ask.words && !ask.flair;
  const postFlairs = parts.flairs.filter((one) => one.kind === "post");
  const line = (post: CommunityPost) => post.title?.trim() || post.text.split("\n")[0] || "Publication sans texte";
  const about = <About api={api} onMembers={() => setOpen("membres")} />;

  return (
    <AppShell title={place.name} path={`~/communautés/${place.slug}`} rail={about}>
      <div className="cm">
        <Head api={api} canPost={canPost} busy={busy} onWrite={() => setOpen("ecrire")} onJoin={() => void join()} onNotify={notify} onMine={() => setOpen("moi")} onAbout={() => setOpen("apropos")} onTeam={(next) => { setView(next === "file" ? "file" : ""); setOpen("equipe"); }} />
        {banned ? <p className="cm-note"><FxIcon name="hand" size={18} /><span>Tu peux lire cette communauté, mais l&apos;équipe t&apos;a retiré le droit d&apos;y écrire{card?.ban?.reason ? ` : ${card.ban.reason}` : ""}.</span></p> : !canPost && place.visibility === "restricted" ? <p className="cm-note"><FxIcon name="users" size={18} /><span>Rejoins la communauté pour y publier.</span></p> : null}

        {feed.waiting.length > 0 ? (
          <section className="cm-mine" aria-label="Tes publications en attente ou retirées">
            {feed.waiting.map((post) => <Link key={post.id} href={`/post/${post.id}`}><FxIcon name={post.state === "retire" ? "shield" : "timer"} size={18} /><span><b>{line(post)}</b><small>{post.state === "retire" ? `Retirée par l'équipe${post.state_note ? ` : ${post.state_note}` : ""}` : "L'équipe la relit avant de la publier"}</small></span></Link>)}
          </section>
        ) : null}

        <FeedBar feed={feed} flairs={postFlairs} />
        {feed.fresh > 0 ? <button type="button" className="cm-fresh" onClick={() => void feed.reload()}><FxIcon name="up" size={17} />{feed.fresh} nouvelle{feed.fresh > 1 ? "s" : ""} publication{feed.fresh > 1 ? "s" : ""}</button> : null}

        {plain && feed.pinned.length > 0 ? (
          <ul className="cm-pins" aria-label="Publications épinglées">
            {feed.pinned.map((post) => (
              <li key={post.id}><Link href={`/post/${post.id}`}><FxIcon name="pin" size={18} /><span><b>{line(post)}</b><small>{post.author?.prenom ?? "Compte supprimé"}, {post.comments ?? 0} commentaire{(post.comments ?? 0) > 1 ? "s" : ""}</small></span>{post.flair ? <FlairTag flair={post.flair} /> : null}</Link></li>
            ))}
          </ul>
        ) : null}

        {posts === null ? <div role="status" aria-label="Chargement des publications"><div className="cm-ghost skel" /><div className="cm-ghost skel" /></div>
          : feed.failed ? <div className="dn-empty"><HouseArt file="prise" /><b>Le fil ne s&apos;est pas chargé</b><button type="button" className="btn soft" onClick={() => void feed.reload()}>Réessayer</button></div>
            : posts.length === 0 ? (
              <div className="dn-empty" role="status">
                <HouseArt file={plain ? "coucou" : "loupe"} />
                <b>{ask.words ? "Aucune publication avec ce mot" : ask.flair ? "Rien sous cette étiquette" : (ask.sort === "top" || ask.sort === "discute") && ask.days ? "Rien sur cette période" : "Personne n'a encore publié"}</b>
                {plain && canPost ? <button type="button" className="btn pri" onClick={() => setOpen("ecrire")}>Écrire la première publication</button> : null}
              </div>
            ) : (
              <div className="cm-feed" aria-busy={feed.busy}>
                {posts.map((post) => <PostCard key={post.id} post={post} here={place.id} meId={me} {...propsFor(post.id)} onQuoted={() => void feed.reload()} onOpenComments={setCommentsFor} onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)} isMine={actions.isMine(post)} onTeam={staff ? onTeam : undefined} {...actions.cardProps} />)}
                {feed.more ? <button type="button" className="btn soft cm-more" disabled={feed.busy} onClick={() => void feed.next()}>{feed.busy ? "Chargement…" : "Voir la suite"}</button> : null}
              </div>
            )}
      </div>

      <PostOwnerTools actions={actions} />
      <CommentsPanel postId={commentsFor} open={commentsFor !== null} onClose={() => setCommentsFor(null)} me={me} canModerate={posts?.some((post) => post.id === commentsFor && post.author_id === me) ?? false} />
      {open === "ecrire" && me ? <Compose place={place} parts={parts} staff={staff} me={me} onClose={close} onPublished={() => { close(); if (ask.sort === "nouveau" || ask.sort === "chaud") void feed.reload(); else feed.set({ sort: "nouveau", flair: null, words: "" }); }} /> : null}
      {open === "moi" && me ? <Mine api={api} me={me} onNotify={notify} onClose={close} onLeft={() => { close(); if (place.visibility === "private") router.push("/communities"); else void api.reload(); }} /> : null}
      {open === "accueil" && me ? <Welcome api={api} me={me} onClose={close} /> : null}
      {open === "apropos" ? <Sheet open onClose={close} title={place.name}>{about}</Sheet> : null}
      {open === "membres" && me ? <People api={api} me={me} onClose={close} /> : null}
      {open === "equipe" && (staff || canManageContent) ? <Manage api={api} start={view} onClose={() => { close(); void api.reloadMine(); }} onMembers={() => setOpen("membres")} onFeed={() => void feed.reload()} onDeleted={() => router.push("/communities")} /> : null}
      {handled && me ? <TeamTools post={handled} parts={parts} me={me} onClose={() => setHandled(null)} onDone={(next) => {
        const id = handled.id;
        feed.patch(id, (post) => (next.state === "retire" ? null : { ...post, ...next }));
        if ("is_pinned" in next || next.state !== undefined) void feed.reload();
        void api.reloadMine();
      }} /> : null}
    </AppShell>
  );
}
