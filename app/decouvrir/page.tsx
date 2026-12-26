"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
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

/**
 * Explorer — la copie de l'écran « Explorer » de la maquette validée
 * (`.impeccable/mocks/prototype/index.html`) : recherche, tags, cartes
 * « En direct » pleines de code, communautés à rejoindre. Les données
 * sont celles du site (`fetchDiscover`) : rien n'est inventé.
 */

/** Les portes du réseau : une couleur franche par destination. */
const DOORS: { href: string; label: string; icon: FxIconName; tone: number }[] = [
  { href: "/communities", label: "Communautés", icon: "users", tone: 4 },
  { href: "/projects", label: "Projets", icon: "fork", tone: 2 },
  { href: "/github", label: "Code", icon: "code", tone: 1 },
  { href: "/signets", label: "Signets", icon: "bookmark", tone: 5 },
];
const TAG_TONES = [4, 2, 1, 3, 5];

const VISIBILITY_TEXT: Record<string, string> = {
  public: "ouvert",
  restricted: "sur demande",
  private: "privé",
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

  useEffect(() => {
    let alive = true;
    fetchDiscover(profile ?? null).then((d) => {
      if (!alive) return;
      setData(d);
      setJoined(new Set(d.joined));
    });
    return () => {
      alive = false;
    };
  }, [profile]);

  /** Tags réellement présents dans les publications de code chargées. */
  const tags = useMemo(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const post of data?.proofs ?? []) {
      for (const match of (post.text ?? "").matchAll(/#([\p{L}\p{N}_-]+)/gu)) {
        const key = match[1].toLocaleLowerCase("fr");
        const current = counts.get(key);
        counts.set(key, { tag: current?.tag ?? match[1], count: (current?.count ?? 0) + 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 7);
  }, [data]);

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
          placeholder="Personnes, code, communautés"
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
            <span><FxIcon name={d.icon} size={26} /></span>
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

      {!data ? (
        <p className="meta" style={{ padding: "24px 16px" }}>
          Chargement…
        </p>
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
                <h2 className="disp">Ateliers ouverts</h2>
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
            data.cercles.map((c) => (
              <div className="row" key={c.id}>
                <Avatar handle={c.slug} name={c.name} px={48} className="sq" />
                <div className="mid">
                  <div className="l1">
                    <b>
                      <Link href={`/communities/${c.slug}`}>{c.name}</Link>
                    </b>
                  </div>
                  <div className="l2">
                    <span className="tx">
                      <span>
                        {c.member_count} membre{c.member_count > 1 ? "s" : ""} ·{" "}
                        {VISIBILITY_TEXT[c.visibility] ?? "ouvert"}
                        {c.description ? ` · ${c.description}` : ""}
                      </span>
                    </span>
                  </div>
                </div>
                {joined.has(c.id) ? (
                  <Link
                    href={`/communities/${c.slug}`}
                    className="btn out"
                   
                  >
                    Ouvrir
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="btn out"
                   
                    onClick={() => void join(c)}
                  >
                    Rejoindre
                  </button>
                )}
              </div>
            ))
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
  const title = text.length > 0 ? text.split("\n")[0].slice(0, 72) : `Extrait ${post.lang ?? "code"}`;
  const code = post.code ?? post.diff ?? post.output ?? text;

  return (
    <Link
      href={`/post/${post.id}`}
      className="show"
      aria-label={`Ouvrir la publication : ${title}`}
      style={{ textDecoration: "none" }}
    >
      <pre aria-hidden="true">{code + "\n".repeat(6) + code}</pre>
      <span className="tp">
        <Sticker tone={2} tilt={-4}>Code</Sticker>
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
