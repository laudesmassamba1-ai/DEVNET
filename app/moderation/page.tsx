"use client";

import { RowsSkeleton } from "@/components/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { Motion } from "@/components/Motion";
import { Stagger } from "@/components/Motion";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import {
  classifyReport, fetchOpenReportCount, fetchReports,
  REASONS, STATUS_LABEL, TARGET_LABEL,
} from "@/lib/reports";
import type { ReportStatus, ReportWithReporter } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { SlideMark } from "@/components/flamme/SlideMark";

/**
 * La vue de modération — `/moderation`.
 *
 * **Elle n'est pas une file d'administration, et c'est un choix.**
 *
 * Depuis la migration 037, le schéma possède bien un rôle de compte
 * (`users.is_admin`) : il sert à **vérifier des comptes** et à consulter
 * la file globale des signalements sur `/admin/content`. Il ne donne pas
 * le droit de supprimer le contenu d'autrui.
 *
 * Ce que la migration 011 fait donc ici : les signalements sont visibles
 * par **l'auteur du contenu signalé** et par le créateur du groupe.
 * Autrement dit, cette vue liste **le contenu qui vous a été signalé**, et
 * vous invite à le traiter.
 *
 * C'est de l'auto-modération, et c'est ce qui rend la modération réelle
 * sans juge : l'auteur peut voir ce qu'on lui reproche et supprimer ce
 * qui est justifié. La sanction, elle, reste où elle était — la
 * politique `posts_delete`, qui n'appartient qu'à l'auteur.
 *
 * L'administration voit et classe les signalements, mais ne supprime pas
 * le contenu à la place de son auteur : la politique `posts_delete` reste
 * la seule voie de suppression.
 */
/**
 * La lecture de l'écran, hors du composant.
 *
 * Elle est partagée par le chargement initial et par le reclassement,
 * et c'est pourquoi elle vit dehors : le classement doit relire la même
 * chose que le premier rendu, sinon la vue montrerait des chiffres
 * qu'aucune requête n'a produits.
 */
async function fetchModeration(me: string) {
  const [received, count] = await Promise.all([
    fetchReports(me, "received"),
    fetchOpenReportCount(me),
  ]);
  return { received, count };
}

export default function ModerationPage() {
  const { profile } = useSession();
  const toast = useToast();

  const [rows, setRows] = useState<ReportWithReporter[] | null>(null);
  /** Filtre d'état : par défaut on ne montre que ce qui reste à traiter. */
  const [status, setStatus] = useState<ReportStatus | "all">("open");
  const [openCount, setOpenCount] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const { received, count } = await fetchModeration(profile.id);
    setRows(received);
    setOpenCount(count);
  }, [profile]);

  useEffect(() => {
    // L'appel est enveloppé dans une coroutine explicitement plutôt que
    // fait directement dans l'effet : l'écriture d'état arrive alors
    // après une attente, ce qui est le seul moment où elle est correcte.
    let alive = true;
    void (async () => {
      if (!profile) return;
      const { received, count } = await fetchModeration(profile.id);
      if (!alive) return;
      setRows(received);
      setOpenCount(count);
    })();
    return () => {
      alive = false;
    };
  }, [profile]);

  /**
   * Classe un signalement, puis relit la ligne.
   *
   * On relit plutôt que de modifier l'état localement : `resolved_at`
   * est écrit par un trigger, donc la seule version fiable de la ligne
   * est celle que la base renvoie. Deviner la date ici serait
   * réintroduire une donnée que le client contrôle.
   */
  async function classify(row: ReportWithReporter, next: Exclude<ReportStatus, "open">) {
    if (busyId) return;

    setBusyId(row.id);
    const { error } = await classifyReport(row.id, next);
    setBusyId(null);

    if (error) {
      console.error("[moderation] classement refusé :", error);
      toast("Classement impossible", "err");
      return;
    }

    await load();
    toast(next === "resolved" ? "Marqué comme traité" : "Signalement écarté");
  }

  const visible = (rows ?? []).filter((r) => status === "all" || r.status === status);

  return (
    <AppShell title="Modération" path="~/modération">
      <p className="meta" style={{ padding: "0 16px 12px" }}>
          Tes contenus signalés. Tu es seul à voir cette page.
        </p>

      <div
        role="tablist"
        aria-label="État des signalements"
        className="chips"
        style={{ padding: "0 16px 14px" }}
      >
          <SlideMark on={status} />
        {([
          ["open", "À traiter", openCount],
          ["all", "Tous", rows?.length],
        ] as [ReportStatus | "all", string, number | undefined][]).map(
          ([value, label, n]) => (
            <button
              key={value}
              role="tab"
              type="button"
              aria-selected={status === value}
              onClick={() => setStatus(value)}
              className={`chip${status === value ? " on" : ""}`}
              style={{ height: 34, fontSize: 13 }}
            >
              {label}
              {n !== undefined && (
                <span className="mono" style={{ marginLeft: 6, fontSize: 12, opacity: 0.75 }}>{n}</span>
              )}
            </button>
          ),
        )}
      </div>

      <div style={{ padding: "0 12px" }}>
        {rows === null && (
          <RowsSkeleton rows={4} label="Chargement des signalements" />
        )}

        {rows !== null && rows.length === 0 && (
          <div className="rcard" style={{ textAlign: "center", padding: "26px 16px" }}>
            <p className="disp" style={{ fontSize: 17, fontWeight: 800 }}>Aucun signalement reçu</p>
            <p className="meta" style={{ marginTop: 4 }}>Rien à examiner pour le moment.</p>
          </div>
        )}

        {rows !== null && rows.length > 0 && visible.length === 0 && (
          <div className="rcard" style={{ textAlign: "center", padding: "26px 16px" }}>
            <p className="disp" style={{ fontSize: 17, fontWeight: 800 }}>Rien dans cette catégorie</p>
            <p className="meta" style={{ marginTop: 4 }}>Change de filtre pour voir les autres signalements.</p>
          </div>
        )}

        {visible.map((r) => {
          const reason = REASONS.find((x) => x.value === r.reason);
          const done = r.status !== "open";

          return (
            <article key={r.id} className="rcard" style={{ marginBottom: 10, padding: "12px 14px" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{ marginTop: 2, flex: "none", display: "inline-flex" }}>
                  <Icon
                    name="flag"
                    size={15}
                    className={done ? "text-chalk-4" : "text-danger"}
                  />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "4px 8px" }}>
                    <b style={{ fontSize: 14 }}>{reason?.label ?? r.reason}</b>
                    <span className="meta">sur {TARGET_LABEL[r.target_type]}</span>
                    {done && (
                      <span className="chip" style={{ height: 24, fontSize: 12 }}>{STATUS_LABEL[r.status]}</span>
                    )}
                  </p>
                  {r.details && (
                    <p style={{
                      marginTop: 6, paddingLeft: 10, borderLeft: "2px solid var(--line2)",
                      fontSize: 14, lineHeight: 1.5, color: "var(--tx2)",
                    }}>
                      {r.details}
                    </p>
                  )}
                  <p className="meta" style={{ marginTop: 6, fontSize: 12 }}>
                    signalé {formatDate(r.created_at)}
                    {r.resolved_at && ` · classé le ${formatDate(r.resolved_at)}`}
                  </p>
                </div>
              </div>

              {!done && (
                <div style={{ display: "flex", gap: 8, marginTop: 10, paddingLeft: 24 }}>
                  <button
                    type="button"
                    onClick={() => classify(r, "resolved")}
                    disabled={busyId === r.id}
                    className="btn soft"
                    style={{ height: 36, flex: 1, fontSize: 13, color: "var(--gtx)" }}
                  >
                    <Icon name="check" size={13} strokeWidth={2.4} />
                    Traiter
                  </button>
                  <button
                    type="button"
                    onClick={() => classify(r, "dismissed")}
                    disabled={busyId === r.id}
                    className="btn soft"
                    style={{ height: 36, flex: 1, fontSize: 13 }}
                  >
                    <Icon name="close" size={13} strokeWidth={2.4} />
                    Écarter
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}
