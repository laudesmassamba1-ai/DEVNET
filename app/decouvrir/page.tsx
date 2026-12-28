"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState } from "@/components/Avatar";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { LiveSection } from "@/components/live/LiveCards";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { Sticker } from "@/components/flamme/Sticker";
import { FlammeRail } from "@/components/flamme/FlammeRail";
import { fetchDiscover, type Discover } from "@/lib/discover";
import { useChallenges } from "@/hooks/useChallenges";
import { useProgress } from "@/hooks/useProgress";
import { joinCommunity } from "@/lib/communities";
import type { Community, PostWithAuthor } from "@/lib/types";
import { aroundCity, aroundLang } from "@/lib/search-more";
import { cachedQuery } from "@/lib/queryCache";
import { searchTags } from "@/lib/search";
import { LANGAGES } from "@/lib/types";
import { SpaceCard } from "@/components/flamme/SpaceCard";
import { ListSkeleton } from "@/components/Skeleton";

/**
 * Explorer — la copie de l'écran « Explorer » de la maquette validée
 * (`.impeccable/mocks/prototype/index.html`) : recherche, tags, cartes
 * « En direct » pleines de code, communautés à rejoindre. Les données
 * sont celles du site (`fetchDiscover`) : rien n'est inventé.
 */

/** Les portes du réseau : une couleur franche par destination. */
const DOORS: { href: string; label: string; icon: FxIconName; tone: number }[] = [
  { href: "/annonces", label: "Annonces", icon: "mega", tone: 1 },
  { href: "/shift180", label: "Shift180", icon: "course", tone: 3 },
  { href: "/communities", label: "Communautés", icon: "users", tone: 4 },
  { href: "/projects", label: "Projets", icon: "fork", tone: 2 },
  { href: "/github", label: "Code", icon: "code", tone: 1 },
  { href: "/signets", label: "Signets", icon: "bookmark", tone: 5 },
  { href: "/offres", label: "Offres", icon: "brief", tone: 1 },
  { href: "/hackathons", label: "Hackathons", icon: "trophy", tone: 4 },
  { href: "/mentorat", label: "Mentorat", icon: "bulb", tone: 5 },
  { href: "/classement", label: "Classement", icon: "crown", tone: 3 },
  { href: "/listes", label: "Listes", icon: "layers", tone: 2 },
  { href: "/stickers", label: "Stickers", icon: "sticker", tone: 6 },
];
const TAG_TONES = [4, 2, 1, 3, 5];

const VISIBILITY_TEXT: Record<string, string> = {
  public: "Ouverte",
  restricted: "Sur demande",
  private: "Privée",
};

export default function DiscoverPage() {
  const { profile } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<Discover | null>(null);
  const [joined, setJoined] = useState<Set<string>>(new Set());

  /* Le panneau droit est le même que sur le fil : les cartes ne
     s'affichent que si leurs données existent. Les direct sont chargés
     par FlammeRail lui-même. */
  const { progress } = useProgress(profile);
  const challenges = useChallenges(profile);

  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!profile) return;
    let alive = true;
    fetchDiscover(profile).then((d) => {
      if (!alive) return;
      setFailed(false);
      setData(d);
      setJoined(new Set(d.joined));
    }).catch(() => {
      if (alive) setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [profile, again]);

  /** Les mêmes tendances que la colonne de droite : une seule lecture, un seul compte. */
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  useEffect(() => {
    let alive = true;
    void cachedQuery("searchTags", [], () => searchTags(6), 60_000).then((result) => {
      if (alive) setTags(result.data ?? []);
    });
    return () => {
      alive = false;
    };
  }, []);

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  async function join(c: Community) {
    if (!profile) {
      router.push("/login");
      return;
    }
    const { error } = await joinCommunity(c.id, profile.id);
    // Rejoindre deux fois n'est pas une erreur d'écran : la clé primaire
    // refuse le doublon, et c'est tant mieux.
    if (error && !/duplicate|unique/i.test(error)) {
      toast(`Erreur : ${error}`, "err");
      return;
    }
    setJoined((prev) => new Set(prev).add(c.id));
    toast("Communauté rejointe");
  }

  return (
    <AppShell
      rail={
        <FlammeRail
          tags={tags}
          me={profile?.id ?? null}
          progress={progress}
          challenge={challenges[0] ?? null}
        />
      }
    >
      <form className="search" role="search" onSubmit={onSearch} style={{ marginTop: 4 }}>
        <FxIcon name="search" size={20} />
        <input
          name="q"
          type="search"
          placeholder="Personnes, offres, code"
          aria-label="Rechercher"
        />
      </form>

      <nav className="dn-doors" aria-label="Raccourcis">
        {DOORS.map((d) => (
          <Link
            key={d.href}
            href={d.href}
            className="dn-door"
            style={{ "--bgc": `var(--av-${d.tone})`, "--fgc": `var(--av-${d.tone}-fg)` } as React.CSSProperties}
          >
            <span><FxIcon name={d.icon} size={30} /></span>
            {d.label}
          </Link>
        ))}
      </nav>

      {tags.length > 0 && (
        <div className="tags" data-overflow-ok>
          {tags.map((t, i) => (
            <Link
              key={t.tag}
              href={`/search?tag=${encodeURIComponent(t.tag)}`}
              className="chip"
              style={{ "--dot": `var(--av-${TAG_TONES[i % TAG_TONES.length]})` } as React.CSSProperties}
            >
              <FxIcon name="hash" size={15} />
              {t.tag}
            </Link>
          ))}
        </div>
      )}

      <nav className="svs" aria-label="Par langage">
        {LANGAGES.map((lang) => <Link key={lang} href={aroundLang(lang)} className="chip">{lang}</Link>)}
        {profile?.ville ? <Link href={aroundCity(profile.ville)} className="chip"><FxIcon name="pin" size={15} />{profile.ville}</Link> : null}
      </nav>

      {!data && failed ? (
        <EmptyState title="Explorer est indisponible" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => setAgain((n) => n + 1)}>Réessayer</button>} />
      ) : !data ? (
        <ListSkeleton rows={4} label="Chargement d’Explorer" />
      ) : (
        <>
          <LiveSection me={profile?.id ?? null} />
          <div className="sec-t" style={{ paddingTop: 18 }}>
            <h2 className="disp">Du code tout frais</h2>
            <Link href="/search">Tout voir</Link>
          </div>
          {data.proofs.length === 0 ? (
            <p className="meta" style={{ padding: "0 16px 16px" }}>
              Aucune publication de code pour l’instant.
            </p>
          ) : (
            <div className="shows" data-overflow-ok>
              {data.proofs.slice(0, 4).map((post) => (
                <ShowCard key={post.id} post={post} />
              ))}
            </div>
          )}

          {data.ateliers.length > 0 && (
            <>
              <div className="sec-t" style={{ paddingTop: 18 }}>
                <h2 className="disp">Projets qui recrutent</h2>
                <Link href="/projects">Tout voir</Link>
              </div>
              {data.ateliers.map((p) => (
                <div className="row" key={p.id}>
                  <Avatar handle={p.id} name={p.name} px={48} className="sq" />
                  <div className="mid">
                    <div className="l1">
                      <b>
                        <Link href={`/projects/${p.id}`}>{p.name}</Link>
                      </b>
                    </div>
                    <div className="l2">
                      <span className="tx">
                        <span>
                          {p.demand_languages.length > 0
                            ? `Cherche ${p.demand_languages.slice(0, 3).join(", ")}`
                            : "Toutes les mains"}
                          {p.description ? ` · ${p.description}` : ""}
                        </span>
                      </span>
                    </div>
                  </div>
                  <Link href={`/projects/${p.id}`} className="btn out">
                    Voir
                  </Link>
                </div>
              ))}
            </>
          )}

          <div className="sec-t" style={{ paddingTop: 18 }}>
            <h2 className="disp">Communautés à rejoindre</h2>
            <Link href="/communities">Tout voir</Link>
          </div>
          {data.cercles.length === 0 ? (
            <p className="meta" style={{ padding: "0 16px 16px" }}>
              Aucune communauté pour l’instant.
            </p>
          ) : (
            <div className="sp-grid casc">
              {data.cercles.map((c) => (
                <SpaceCard
                  key={c.id}
                  seed={c.slug}
                  icon={c.icon}
                  name={c.name}
                  description={c.description}
                  members={c.member_count}
                  label={VISIBILITY_TEXT[c.visibility] ?? "Ouverte"}
                  {...(joined.has(c.id) ? { href: `/communities/${c.slug}` } : { onJoin: () => join(c) })}
                />
              ))}
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}

/** Une publication de code : le code en fond, le titre et l'auteur en bas. */
function ShowCard({ post }: { post: PostWithAuthor }) {
  const author = post.author;
  const text = (post.text ?? "").trim();
  const title = post.title?.trim() || text.split("\n")[0] || `Extrait ${post.lang ?? "de code"}`;
  const code = post.code ?? post.diff ?? post.output ?? text;

  return (
    <Link
      href={`/post/${post.id}`}
      className="show"
      aria-label={`Ouvrir la publication : ${title}`}
      style={{ textDecoration: "none" }}
    >
      <pre aria-hidden="true">{code}</pre>
      <span className="tp">
        <Sticker tone={2}>Code</Sticker>
        <span className="viewers">
          <FxIcon name="heart" size={13} />
          {post.likes}
        </span>
      </span>
      <span className="bt">
        {post.lang && (
          <span className="fchip">
            <FxIcon name="code" size={13} />
            {post.lang}
          </span>
        )}
        <b>{title}</b>
        <span className="h">
          <Avatar
            name={author?.prenom}
            handle={author?.pseudo}
            src={author?.avatar_url}
            color={author?.avatar_color}
            px={22}
          />
          {author?.prenom ?? "Anonyme"}
        </span>
      </span>
    </Link>
  );
}
