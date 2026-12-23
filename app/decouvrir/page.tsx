"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { FxIcon } from "@/components/flamme/FxIcon";
import { FlammeRail } from "@/components/flamme/FlammeRail";
import { fetchDiscover, type Discover } from "@/lib/discover";
import { joinCommunity } from "@/lib/communities";
import type { Community, PostWithAuthor } from "@/lib/types";

/**
 * Explorer — la copie de l'écran « Explorer » de la maquette validée
 * (`.impeccable/mocks/prototype/index.html`) : recherche, tags, cartes
 * « En direct » pleines de code, communautés à rejoindre. Les données
 * sont celles du site (`fetchDiscover`) : rien n'est inventé.
 */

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
    <AppShell rail={<FlammeRail tags={tags} me={profile?.id ?? null} />}>
      <form className="search" role="search" onSubmit={onSearch} style={{ marginTop: 4 }}>
        <FxIcon name="search" size={20} />
        <input
          name="q"
          type="search"
          placeholder="Personnes, code, communautés"
          aria-label="Rechercher"
        />
      </form>

      {tags.length > 0 && (
        <div className="tags">
          {tags.map((t, i) => (
            <Link
              key={t.tag}
              href={`/search?tag=${encodeURIComponent(t.tag)}`}
              className={`chip${i === 0 ? " on" : ""}`}
            >
              #{t.tag}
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
          <div className="sec-t">
            <h2 className="disp">En direct</h2>
            <Link href="/search">Tout voir</Link>
          </div>
          {data.proofs.length === 0 ? (
            <p className="meta" style={{ padding: "0 16px 16px" }}>
              Aucune publication de code pour l’instant.
            </p>
          ) : (
            <div className="shows">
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
                  <span
                    className="av sq"
                    style={{ "--s": "48px", "--bgc": "var(--psoft)", "--fgc": "var(--ptx)" } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    <FxIcon name="code" size={20} />
                  </span>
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
                  <Link href={`/projects/${p.id}`} className="btn out" style={{ height: 36, padding: "0 14px", fontSize: 13 }}>
                    Voir
                  </Link>
                </div>
              ))}
            </>
          )}

          <div className="sec-t" style={{ paddingTop: 18 }}>
            <h2 className="disp">Communautés à rejoindre</h2>
          </div>
          {data.cercles.length === 0 ? (
            <p className="meta" style={{ padding: "0 16px 16px" }}>
              Aucune communauté pour l’instant.
            </p>
          ) : (
            data.cercles.map((c) => (
              <div className="row" key={c.id}>
                <span
                  className="av sq"
                  style={{ "--s": "48px", "--bgc": "var(--psoft)", "--fgc": "var(--ptx)" } as React.CSSProperties}
                  aria-hidden="true"
                >
                  {c.name.slice(0, 2).toLocaleUpperCase("fr")}
                </span>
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
                    style={{ height: 36, padding: "0 14px", fontSize: 13 }}
                  >
                    Ouvrir
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="btn out"
                    style={{ height: 36, padding: "0 14px", fontSize: 13 }}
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

/** Une carte « En direct » : le code en fond, le titre et l'auteur en bas. */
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
      style={{ textDecoration: "none", color: "inherit" }}
    >
      <pre aria-hidden="true">{code + "\n".repeat(6) + code}</pre>
      <span className="tp">
        <span className="livepill">
          <i />
          CODE
        </span>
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
