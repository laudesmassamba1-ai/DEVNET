"use client";

import { use, useCallback, useEffect, useState } from "react";
import { SlideMark } from "@/components/flamme/SlideMark";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { FxIcon } from "@/components/flamme/FxIcon";

import { useSession } from "@/hooks/useSession";
import {
  fetchFollowList,
  fetchProfileByPseudo,
  type FollowListKind,
  type PublicProfile,
} from "@/lib/social";

/**
 * Liste des abonnés / suivis d'un profil public — `/u/[pseudo]/followers`.
 *
 * La route est partagée : `?which=following` bascule vers la liste des
 * comptes que la personne suit, sans `which` on affiche ses abonnés. C'est
 * un choix d'URL — deux routes auraient dupliqué le composant et l'onglet
 * actif ne se serait pas partagé.
 */
export default function FollowersPage({
  params,
  searchParams,
}: {
  params: Promise<{ pseudo: string }>;
  searchParams: Promise<{ which?: string }>;
}) {
  const { pseudo } = use(params);
  const { which } = use(searchParams);
  const kind: FollowListKind = which === "following" ? "following" : "followers";
  const { profile } = useSession();

  // On ne peut pas importer `isFollowing` ici (côté serveur/client), on
  // duplique la logique pour le montage — c'est une seule requête par
  // élément affiché, et la liste reste courte.
  async function isFollowingFn(me: string, target: string): Promise<boolean> {
    const { api } = await import("@/lib/api/client");
    const { data } = await api
      .from("follows")
      .select("follower_id")
      .eq("follower_id", me)
      .eq("followee_id", target)
      .maybeSingle();
    return Boolean(data);
  }

  const [user, setUser] = useState<PublicProfile | null>(null);
  const [list, setList] = useState<PublicProfile[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    const found = await fetchProfileByPseudo(pseudo);
    setUser(found.user);
    setMissing(found.user === null);

    if (found.user) {
      const data = await fetchFollowList(found.user.id, kind);
      setList(data);

      if (profile) {
        const map: Record<string, boolean> = {};
        for (const u of data) {
          if (profile.id !== u.id) {
            map[u.id] = await isFollowingFn(profile.id, u.id);
          }
        }
        setFollowingMap(map);
      }
    }
  }, [pseudo, kind, profile]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  async function handleFollowChanged(
    targetId: string,
    next: boolean,
    previous: boolean | undefined,
  ) {
    if (previous === undefined) return;
    if (user) {
      setUser((prev: PublicProfile | null) =>
        prev
          ? {
              ...prev,
              followers:
                kind === "followers"
                  ? Math.max(0, prev.followers + (next ? 1 : -1))
                  : prev.followers,
              following:
                kind === "following"
                  ? Math.max(0, prev.following + (next ? 1 : -1))
                  : prev.following,
            }
          : prev,
      );
    }
    setFollowingMap((prev) => ({ ...prev, [targetId]: next }));
  }

  if (missing) {
    return (
      <AppShell path={`~/u/${pseudo}/followers`}>
        <div className="rcard" style={{ margin: "8px 16px", display: "grid", gap: 8, justifyItems: "start" }}>
          <h3 className="disp">Profil introuvable</h3>
          <p className="meta">Aucun compte : « {pseudo} ».</p>
        </div>
      </AppShell>
    );
  }

  const label = kind === "followers" ? "Abonnés" : "Suivis";
  const emptyHint =
    kind === "followers"
      ? "Personne ne suit encore ce compte."
      : "Ce compte ne suit personne.";

  return (
    <AppShell title={user ? `~/${user.pseudo}` : label} path={`~/u/${pseudo}/followers`}>
      <div>
        <div className="tags" data-overflow-ok role="tablist" aria-label="Type de liste">
          <SlideMark on={kind} />
          {(["followers", "following"] as FollowListKind[]).map((k) => (
            <Link
              key={k}
              href={`/u/${user?.pseudo ?? pseudo}/followers${k === "following" ? "?which=following" : ""}`}
              role="tab"
              aria-selected={kind === k}
              className={`chip${kind === k ? " on" : ""}`}
            >
              {k === "followers" ? "Abonnés" : "Suivis"}
              {user && (
                <span className="mono" style={{ fontSize: 12, opacity: 0.8 }}>
                  {k === "followers" ? user.followers : user.following}
                </span>
              )}
            </Link>
          ))}
        </div>

        {list === null && (
          <p className="meta" style={{ padding: "24px 16px" }}>
            Lecture des {label.toLowerCase()}…
          </p>
        )}

        {list?.length === 0 && (
          <p className="meta" style={{ padding: "24px 16px" }}>{emptyHint}</p>
        )}

        {list?.map((u) => (
          <div key={u.id} className="row">
            <Link href={`/u/${u.pseudo}`} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
              <Avatar name={u.prenom} color={u.avatar_color} handle={u.pseudo} px={44} />
              <div className="mid">
                <div className="l1">
                  <b>{u.prenom}</b>
                  {u.verified && (
                    <span className="meta" style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--ptx)" }}>
                      <FxIcon name="check" size={12} />
                      vérifié
                    </span>
                  )}
                </div>
                <div className="l2">
                  <span className="tx">
                    <span>
                      @{u.pseudo}
                      {(u.filiere || u.niveau)
                        ? ` · ${[u.filiere, u.niveau].filter(Boolean).join(" · ")}`
                        : ""}
                    </span>
                  </span>
                </div>
              </div>
            </Link>

            {!profile || profile.id === u.id ? null : (
              <FollowButton
                me={profile?.id ?? null}
                targetId={u.id}
                targetPseudo={u.pseudo}
                defaultFollowing={followingMap[u.id]}
                variant="compact"
                onChanged={(next, prev) => handleFollowChanged(u.id, next, prev)}
              />
            )}
          </div>
        ))}
      </div>
    </AppShell>
  );
}
