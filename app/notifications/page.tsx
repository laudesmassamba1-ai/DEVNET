"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { waitForExit } from "@/components/Motion";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { timeAgo } from "@/lib/utils";
import { WeekRecap } from "@/components/notifications/WeekRecap";
import { NOTIFICATION_KINDS, KIND_LABEL, notificationPhrase, unreadIds } from "@/lib/notify";
import {
  clearNotifications,
  dismissNotifications,
  fetchNotificationPage,
  fetchUnreadSummary,
  markAllRead,
  markRead,
  notificationHref,
  type NotificationPage,
  type UnreadSummary,
} from "@/lib/notifications";
import { markChallengeAlertSeen } from "@/lib/challengeAlert";
import { cachedQuery, invalidateCache } from "@/lib/queryCache";
import type { NotificationGroup, NotificationKindKey } from "@/lib/notify";
import { HouseArt } from "@/components/flamme/HouseArt";
import { ListSkeleton } from "@/components/Skeleton";

/**
 * Le centre de notifications — habillé par la maquette validée
 * (`.impeccable/mocks/prototype/index.html`, écran « Notifications »).
 *
 * La logique n'a pas changé : les lignes sont des groupes, pas des
 * événements ; « tout lire » marque tout le groupe ; « vider » demande
 * confirmation puis se retire. Seul le balisage suit la maquette :
 * `.nt` pour chaque ligne, `.chip` pour les filtres, `.rcard` au rail.
 */

/** L'icône d'un type, dans la famille du prototype. */
const KIND_FX: Record<NotificationKindKey, FxIconName> = {
  challenge: "zap",
  like: "heart",
  follow: "user",
  mention: "msg",
  comment: "msg",
  message: "msg",
  demande: "inbox",
  reponse: "check",
  live: "live",
  moderation: "lock",
  appeal: "lock",
};

/** La pastille posée sur l'avatar, couleur par type (jetons de la maquette). */
const KIND_TINT: Record<NotificationKindKey, { bg: string; fg: string }> = {
  challenge: { bg: "var(--av-4)", fg: "var(--av-4-fg)" },
  like: { bg: "var(--av-3)", fg: "var(--av-3-fg)" },
  follow: { bg: "var(--av-2)", fg: "var(--av-2-fg)" },
  mention: { bg: "var(--av-6)", fg: "var(--av-6-fg)" },
  comment: { bg: "var(--av-1)", fg: "var(--av-1-fg)" },
  message: { bg: "var(--av-5)", fg: "var(--av-5-fg)" },
  demande: { bg: "var(--av-4)", fg: "var(--av-4-fg)" },
  reponse: { bg: "var(--av-2)", fg: "var(--av-2-fg)" },
  live: { bg: "var(--c)", fg: "var(--av-3-fg)" },
  moderation: { bg: "var(--c)", fg: "var(--av-3-fg)" },
  appeal: { bg: "var(--c)", fg: "var(--av-3-fg)" },
};

/** Le jour d'une notification, en trois paquets : ce qui est neuf d'abord. */
function dayBucket(iso: string): string {
  const day = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const days = Math.round((day(new Date()) - day(new Date(iso))) / 86_400_000);
  return days <= 0 ? "Aujourd'hui" : days < 7 ? "Cette semaine" : "Plus tôt";
}

/**
 * Le titre d'un filtre vide.
 *
 * Écrit par type plutôt que dérivé du libellé : « Messages » mis au
 * féminin donnait « Aucune messages », et « Recours » donnait « Aucune
 * recours ». Le genre d'un mot ne se calcule pas depuis sa première
 * lettre.
 */
const EMPTY_TITLE: Record<NotificationKindKey, string> = {
  challenge: "Rien à annoncer",
  like: "Aucun like",
  follow: "Aucun abonnement",
  mention: "Aucune mention",
  comment: "Aucun commentaire",
  message: "Aucun message",
  demande: "Aucune demande",
  reponse: "Aucune réponse",
  live: "Aucun direct",
  moderation: "Aucune décision de modération",
  appeal: "Aucun recours",
};

type Filter = NotificationKindKey | "all";

export default function NotificationsPage() {
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();

  const [filter, setFilter] = useState<Filter>("all");
  /** Les groupes en cours de retrait. */
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [page, setPage] = useState<NotificationPage | null>(null);
  const [unread, setUnread] = useState<UnreadSummary | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const me = profile?.id;

  /** Recharge le compteur — c'est lui qui habille les filtres et la cloche. */
  const loadUnread = useCallback(async () => {
    if (!me) return;
    setUnread(await fetchUnreadSummary(me));
  }, [me]);

  const load = useCallback(async () => {
    if (!me) return;
    // Le compteur et la liste partent ensemble : attendre la page avant de
    // demander le compteur laissait « aucune non lue » à l'écran pendant
    // tout le chargement de la liste, alors que des non-lues existaient.
    void loadUnread();
    const first = await cachedQuery("notificationPage", [me, filter], () =>
      fetchNotificationPage(me, { kind: filter === "all" ? null : filter }),
    );
    setPage(first);
  }, [me, filter, loadUnread]);

  useEffect(() => {
    // Réinitialisation au changement de fil : la page passe vide pendant le
    // fetch, sinon les notes de l'ancien fil restent affichées sous le
    // bandeau de chargement. C'est un reset d'affichage, pas un rendu dérivé.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(null);
    void (async () => {
      await load();
    })();
  }, [load]);

  /** Ajoute la page suivante sans remplacer la précédente. */
  async function loadMore() {
    if (!me || !page?.more || loadingMore) return;
    setLoadingMore(true);

    const next = await fetchNotificationPage(me, {
      kind: filter === "all" ? null : filter,
      before: page.cursor,
    });

    setPage((prev) =>
      prev
        ? {
            groups: [...prev.groups, ...next.groups],
            more: next.more,
            cursor: next.cursor,
            excerpts: new Map([...prev.excerpts, ...next.excerpts]),
          }
        : next,
    );
    setLoadingMore(false);
  }

  /**
   * Ouvre un groupe : on marque **tout** le groupe comme lu, pas la
   * ligne cliquée. Le groupe est l'unité de lecture, donc l'unité de
   * « lu ».
   */
  async function open(group: NotificationGroup) {
    if (group.kind === "challenge") {
      // Une ligne dérivée n'a pas d'identifiant en base : « marquer lu »
      // est ici un acquittement local, pas un `read_at`.
      if (me) markChallengeAlertSeen(me);
    } else {
      const ids = unreadIds(group);
      if (ids.length > 0) await markRead(ids);
    }
    await loadUnread();
    router.push(notificationHref(group));
  }

  /** Supprime un groupe entier, sans le marquer comme lu d'abord. */
  async function dismiss(group: NotificationGroup) {
    if (group.kind === "challenge") {
      // Rien à supprimer en base — l'alerte est dérivée. L'acquitter la
      // retire du jour ; elle reviendra demain avec le nouveau tirage.
      if (me) markChallengeAlertSeen(me);
    } else {
      const ids = group.members.map((m) => m.id);
      const { error } = await dismissNotifications(ids);
      if (error) return toast(`Erreur : ${error}`, "err");
    }

    // La ligne joue d'abord son retrait, et n'est retirée de l'état
    // qu'une fois l'animation terminée.
    setLeaving((prev) => new Set(prev).add(group.key));
    await waitForExit();
    setPage((prev) =>
      prev ? { ...prev, groups: prev.groups.filter((g) => g.key !== group.key) } : prev,
    );
    setLeaving((prev) => {
      const next = new Set(prev);
      next.delete(group.key);
      return next;
    });
    invalidateCache("notificationPage");
    void loadUnread();
  }

  async function readAll() {
    if (!me) return;
    // L'alerte dérivée n'est pas dans la table : `markAllRead` ne peut
    // pas l'atteindre, et il faut l'acquitter ici.
    markChallengeAlertSeen(me);
    const { error } = await markAllRead(me);
    if (error) return toast(`Erreur : ${error}`, "err");

    setPage((prev) =>
      prev
        ? { ...prev, groups: prev.groups.map((g) => ({ ...g, unread: 0 })) }
        : prev,
    );
    invalidateCache("notificationPage");
    void loadUnread();
    toast("Tout marqué comme lu");
  }

  /** Vide le centre. Destructif, donc demandé puis confirmé sur place. */
  async function clear() {
    if (!me) return;
    markChallengeAlertSeen(me);
    const { error } = await clearNotifications(me);
    setConfirmClear(false);
    if (error) return toast(`Erreur : ${error}`, "err");

    setLeaving(new Set((page?.groups ?? []).map((g) => g.key)));
    await waitForExit();

    setPage((prev) => (prev ? { ...prev, groups: [] } : prev));
    setLeaving(new Set());
    invalidateCache("notificationPage");
    void loadUnread();
    toast("Centre vidé");
  }

  const unreadTotal = unread?.total ?? 0;
  const emptyAll = page !== null && page.groups.length === 0;

  return (
    <AppShell
      title="Notifications"
      path="~/notifications"
      action={
        <div className="dn-hdr-action">
          {unreadTotal > 0 && (
            <button
              type="button"
              onClick={readAll}
              className="ib"
              aria-label="Tout marquer comme lu"
              title="Tout marquer comme lu"
            >
              <FxIcon name="checks" size={22} />
            </button>
          )}
          {!emptyAll && (
            <button
              type="button"
              onClick={() => (confirmClear ? void clear() : setConfirmClear(true))}
              onBlur={() => setConfirmClear(false)}
              className={confirmClear ? "btn pri" : "ib"}
              style={confirmClear ? { height: 36, padding: "0 14px", fontSize: 13.5 } : undefined}
              title={confirmClear ? undefined : "Vider le centre"}
              aria-label={confirmClear ? "Confirmer : vider le centre de notifications" : "Vider le centre de notifications"}
            >
              {confirmClear ? "Tout effacer" : <FxIcon name="trash" size={21} />}
            </button>
          )}
        </div>
      }
      rail={<NotificationsRail unread={unread} unreadTotal={unreadTotal} />}
    >
      <div data-tour="notifications-list">
        <div
          className="tags"
          role="tablist"
          aria-label="Type de notification"
          data-overflow-ok
          style={{ paddingTop: 2 }}
        >
          <SlideMark on={filter} />
          {(
            [["all", "Tout"], ...NOTIFICATION_KINDS.map((k) => [k, KIND_LABEL[k]])] as [
              Filter,
              string,
            ][]
          ).map(([value, label]) => {
            const count = value === "all" ? unreadTotal : (unread?.byKind?.[value] ?? 0);
            const on = filter === value;
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(value)}
                className={`chip${on ? " on" : ""}`}
              >
                {label}
                {count > 0 && (
                  <span className="mono" style={{ fontSize: 12, opacity: 0.8 }}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {page === null && <ListSkeleton rows={5} label="Lecture des notifications" />}

        {emptyAll && (
          <div className="dn-empty" role="status" key={filter}>
            <HouseArt file="dort" />
            <b>{filter === "all" ? "Rien à signaler" : EMPTY_TITLE[filter]}</b>
            <p>{filter === "challenge" ? "De nouveaux défis arrivent à minuit." : "Tu verras ici les réponses, les mentions et les nouveaux abonnés."}</p>
          </div>
        )}

        {filter === "all" && me ? <WeekRecap me={me} /> : null}
        <div className="nt-list casc" key={filter}>
        {page?.groups.map((group, index) => {
          const latest = group.latest;
          const actor = latest.actor;
          const name = actor?.prenom ?? "Un compte supprimé";
          const unreadGroup = group.unread > 0;
          const excerpt = latest.post_id ? page.excerpts.get(latest.post_id) : undefined;
          const tint = KIND_TINT[group.kind];
          const asked = group.kind === "demande" || group.kind === "reponse";
          const isLeaving = leaving.has(group.key);

          const bucket = dayBucket(latest.created_at);
          const opens = index === 0 || dayBucket(page.groups[index - 1].latest.created_at) !== bucket;

          return (
            <Fragment key={group.key}>
            {opens ? <h2 className="disp nt-day">{bucket}</h2> : null}
            <div className={`nt${unreadGroup ? " unread" : ""}${isLeaving ? " nt--leaving" : ""}`}>
              <button
                type="button"
                className="nt-main"
                onClick={() => void open(group)}
              >
                {group.kind === "challenge" ? (
                  <span
                    className="av"
                    style={{ "--s": "48px", "--bgc": "var(--av-3)", "--fgc": "var(--av-3-fg)" } as CSSProperties}
                    aria-hidden="true"
                  >
                    <FxIcon name="zap" size={20} />
                  </span>
                ) : (
                  <Avatar
                    name={name}
                    handle={actor?.pseudo}
                    src={actor?.avatar_url}
                    color={actor?.avatar_color}
                    px={48}
                  />
                )}
                <span className="ni" style={{ background: tint.bg, color: tint.fg }} aria-hidden="true">
                  <FxIcon name={KIND_FX[group.kind]} size={13} />
                </span>
                <span className="mid">
                  {group.kind === "challenge" ? (
                    <>
                      <b>Défis du jour</b>
                      <span className="meta">
                        Tu as trois défis aujourd’hui. Ils sont sur ton profil.
                      </span>
                    </>
                  ) : (
                    <>
                      <b>{name}</b> {asked || latest.channel_id ? latest.mention_message : notificationPhrase(group.kind, group.count)}
                      {group.count > 1 && (
                        <span className="meta mono" style={{ fontSize: 12 }}>
                          ×{group.count}
                        </span>
                      )}
                      {latest.mention_message && !asked && !latest.channel_id ? (
                        <span className="meta">« {latest.mention_message} »</span>
                      ) : excerpt ? (
                        <span className="meta">« {excerpt} »</span>
                      ) : null}
                    </>
                  )}
                  <span className="meta">{timeAgo(latest.created_at)}</span>
                </span>
                <span className="dotu" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ib"
                onClick={() => void dismiss(group)}
                aria-label="Supprimer cette notification"
                style={{ color: "var(--tx3)" }}
              >
                <FxIcon name="x" size={16} />
              </button>
            </div>
            </Fragment>
          );
        })}
        </div>

        {page?.more && (
          <div style={{ display: "flex", justifyContent: "center", padding: "12px 16px" }}>
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="btn out"
            >
              {loadingMore ? "Chargement…" : "Charger plus"}
            </button>
          </div>
        )}
      </div>
    </AppShell>
  );
}

/** Le rail des notifications : la répartition des non-lues par type. */
function NotificationsRail({
  unread,
  unreadTotal,
}: {
  unread: UnreadSummary | null;
  unreadTotal: number;
}) {
  return (
    <div className="rcard">
      <h3 className="disp">Non lues par type</h3>
      {NOTIFICATION_KINDS.map((k) => {
        const n = unread?.byKind?.[k] ?? 0;
        return (
          <div
            key={k}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "5px 0",
              fontSize: 14,
            }}
          >
            <span className="t2">{KIND_LABEL[k]}</span>
            <b className="mono" style={{ color: n > 0 ? "var(--ptx)" : "var(--tx3)" }}>
              {n}
            </b>
          </div>
        );
      })}
      <span className="meta" style={{ display: "block", paddingTop: 8 }}>
        {unreadTotal > 0
          ? `${unreadTotal} non lue${unreadTotal > 1 ? "s" : ""} au total.`
          : "Aucune notification non lue."}
      </span>
    </div>
  );
}
