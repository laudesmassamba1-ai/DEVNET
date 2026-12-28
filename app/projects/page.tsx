"use client";

import { CardsSkeleton } from "@/components/Skeleton";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/AppShell";

import { Icon } from "@/components/Icon";
import { toneFor } from "@/lib/ui/tone";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { ApplyAction, CompatibilityBadge } from "@/components/projects/ProjectMatchBits";
import { ProjectsFilterBar as FilterBar } from "@/components/projects/ProjectsFilterBar";

import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import {
  activeFilterCount,
  applyFilters,
  compatibility,
  EMPTY_FILTERS,
  PROJECT_STAGES,
  roleLabel,
  SEEKING_ROLES,
  stageSpec,
  type Candidate,
  type ProjectDemand,
  type ProjectFilters,
  type ProjectStage,
  type SeekingRole,
} from "@/lib/match";
import { applyToProject, candidateFrom, loadProofsForUser } from "@/lib/reputation";
import {
  createProject,
  fetchDiscoverProjects,
  fetchProjects,
  summarizeRepoScores,
  type RepoScoreSummary,
} from "@/lib/repo";
import { ScoreTrajectory } from "@/components/ScoreTrajectory";
import { focusOnMount } from "@/lib/focus-on-mount";
import { cachedQuery, peekCachedQuery } from "@/lib/queryCache";
import { timeAgo } from "@/lib/utils";
import type { Project } from "@/lib/types";

/**
 * Les projets.
 *
 * Un projet est un **dépôt** : des fichiers, des révisions, des
 * contributeurs. Ce n'est pas une collection de liens, et c'est
 * volontairement le seul écran où l'on crée quelque chose de
 * construction — parce que c'est le seul endroit où l'on crée un dépôt.
 *
 * Depuis le §6, cet écran est aussi celui du **rapprochement** : un projet
 * s'y publie avec son stade et ce qu'il cherche, les autres le filtrent,
 * voient un pourcentage de compatibilité calculé sur leurs **preuves**, et
 * postulent. Le pourcentage ne se décore pas : il se lit dans
 * `lib/match.ts`, et il ne pèse une déclaration qu'à 15 %.
 */
export default function ProjectsPage() {
  const { profile } = useSession();
  const router = useRouter();
  const toast = useToast();

  const [projects, setProjects] = useState<Project[] | null>(() => typeof window === "undefined" ? null : peekCachedQuery<Project[]>("projectsDiscover"));
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [filters, setFilters] = useState<ProjectFilters>(EMPTY_FILTERS);
  /**
   * « découvrir » ou « mes projets ».
   *
   * La découverte est l'état par défaut depuis le §6 : c'est là qu'on
   * filtre et qu'on postule. « Mes projets » reste à un geste, parce
   * qu'on revient souvent travailler sur le sien.
   */
  const [scope, setScope] = useState<"discover" | "mine">("discover");

  // Nouveau projet
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("");
  const [stage, setStage] = useState<ProjectStage>("idea");
  const [seeking, setSeeking] = useState(false);
  const [demandLanguages, setDemandLanguages] = useState("");
  const [demandRoles, setDemandRoles] = useState<SeekingRole[]>([]);
  const [busy, setBusy] = useState(false);

  // Candidature
  const [applyTo, setApplyTo] = useState<Project | null>(null);
  const [applyRole, setApplyRole] = useState("");
  const [applyMessage, setApplyMessage] = useState("");
  const [applying, setApplying] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    const key = scope === "mine" ? "projectsMine" : "projectsDiscover";
    setProjects(peekCachedQuery<Project[]>(key));
    const [list, proofs] = await Promise.all([
      cachedQuery(key, [profile.id],
        () => scope === "mine" ? fetchProjects(profile.id) : fetchDiscoverProjects(), 60_000),
      loadProofsForUser(profile.id),
    ]);
    setProjects(list); setCandidate(candidateFrom(profile, proofs));
  }, [profile, scope]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /**
   * La trajectoire des **dépôts de l'utilisateur**, calculée à part.
   *
   * Elle se calcule après l'affichage, et uniquement sur « mes projets » :
   * noter des dépôts demande de lire leurs fichiers, et faire attendre la
   * liste — qui doit s'ouvrir vite — sur un chiffre de synthèse serait un
   * mauvais échange. Sur « découvrir », il n'y a rien à tracer : la
   * trajectoire de dépôts qui ne sont pas les siens ne veut rien dire.
   *
   * Le résultat est attaché à sa clé de requête plutôt que réinitialisé en
   * début d'effet — même raison que le panneau de score : un `setState`
   * synchrone dans un effet déclenche des rendus en cascade, et une réponse
   * tardive d'une autre liste ne peut pas s'afficher sous la liste courante.
   */
  const [ownScores, setOwnScores] = useState<
    { key: string; value: RepoScoreSummary } | null
  >(null);
  const scoresKey = `${scope}#${(projects ?? []).map((p) => p.id).join(",")}`;

  useEffect(() => {
    if (scope !== "mine" || !projects || projects.length < 2) return;

    let alive = true;
    void summarizeRepoScores(projects)
      .then((value) => {
        if (alive) setOwnScores({ key: scoresKey, value });
      })
      .catch(() => {
        // Une trajectoire illisible ne doit pas casser la liste : elle
        // n'apparaît pas, et c'est tout.
      });

    return () => {
      alive = false;
    };
  }, [scope, projects, scoresKey]);

  const currentScores = ownScores && ownScores.key === scoresKey ? ownScores.value : null;

  /**
   * La liste filtrée.
   *
   * `applyFilters` travaille sur la forme de `lib/match.ts` — un langage de
   * projet **ou** un langage demandé, un stade en seuil, un rôle. On lui
   * donne donc la projection des colonnes, puis on retrouve le projet.
   */
  const visible = useMemo(() => {
    if (!projects) return [];
    const rows = projects.map((p) => ({
      project: p,
      language: p.language,
      stage: p.stage,
      seeking: p.seeking,
      demandLanguages: p.demand_languages,
      demandRoles: p.demand_roles,
    }));
    return applyFilters(rows, filters);
  }, [projects, filters]);

  /** Tous les langages cités par un projet — pour proposer un filtre juste. */
  const languageOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of projects ?? []) {
      if (p.language) set.add(p.language);
      for (const l of p.demand_languages) set.add(l);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const active = activeFilterCount(filters);

  function demandOf(p: Project): ProjectDemand {
    return {
      stage: p.stage,
      languages: p.demand_languages,
      roles: p.demand_roles,
      seeking: p.seeking,
    };
  }

  function toggleFilter<K extends keyof ProjectFilters>(key: K, value: ProjectFilters[K]) {
    setFilters((f) => ({ ...f, [key]: f[key] === value ? EMPTY_FILTERS[key] : value }));
  }

  /* « Publier une annonce, un projet qui recrute » arrive ici, case cochée. */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("nouveau") !== "1") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- action demandée par l'adresse
    setSeeking(true);
    setOpen(true);
    window.history.replaceState(null, "", "/projects");
  }, []);

  async function submit() {
    if (!profile) return;

    setBusy(true);
    const { project, error } = await createProject({
      name,
      description,
      language,
      stage,
      seeking,
      demandLanguages: demandLanguages
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean),
      demandRoles,
      owner: profile,
    });
    setBusy(false);

    if (error || !project) {
      toast(error ?? "Création impossible.", "err");
      return;
    }

    setOpen(false);
    setName("");
    setDescription("");
    setLanguage("");
    setStage("idea");
    setSeeking(false);
    setDemandLanguages("");
    setDemandRoles([]);
    // On entre directement dans le dépôt : un projet vide n'a rien à
    // montrer, et le lecteur veut immédiatement écrire quelque chose.
    router.push(`/projects/${project.id}`);
  }

  async function submitApplication() {
    if (!profile || !applyTo) return;
    setApplying(true);
    const { error } = await applyToProject({
      projectId: applyTo.id,
      userId: profile.id,
      role: applyRole || applyTo.demand_roles[0] || "developpement",
      message: applyMessage,
    });
    setApplying(false);

    if (error) {
      toast(error, "err");
      return;
    }
    toast("Candidature envoyée.", "ok");
    setApplyTo(null);
    setApplyMessage("");
    setApplyRole("");
  }

  return (
    <AppShell
      title="Projets"
      wide
      path="~/projets"
      action={
        <button
          type="button"
          className="btn pri"
          style={{ height: 36, padding: "0 14px", fontSize: 13 }}
          data-tour="projects-new"
          onClick={() => setOpen(true)}
        >
          <FxIcon name="plus" size={16} />
          Nouveau
        </button>
      }
    >
      <div data-tour="projects-list">
        <div className="chips" style={{ padding: "4px 16px 10px" }}>
          <SlideMark on={scope} />
          {([["discover", "Découvrir"], ["mine", "Mes projets"]] as const).map(
            ([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setScope(value)}
                aria-pressed={scope === value}
                className={`chip${scope === value ? " on" : ""}`}
              >
                {label}
              </button>
            ),
          )}
        </div>

        {projects && projects.length > 0 && (
          <FilterBar
            filters={filters}
            active={active}
            languages={languageOptions}
            onToggle={toggleFilter}
            onReset={() => setFilters(EMPTY_FILTERS)}
            onSet={(key, value) => setFilters((f) => ({ ...f, [key]: value }))}
          />
        )}

        {projects === null && (
          <CardsSkeleton label="Chargement des projets" />
        )}

        {projects?.length === 0 && (
          <div className="rcard" style={{ margin: "0 16px", display: "grid", gap: 10, justifyItems: "start" }}>
            <h3 className="disp">Aucun projet</h3>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="btn pri"
            >
              <FxIcon name="plus" size={18} />
              Nouveau projet
            </button>
          </div>
        )}

        {scope === "mine" && currentScores && (
          <div style={{ marginBottom: 14 }}>
            <ScoreTrajectory series={currentScores.series} stats={currentScores.trajectory} />
          </div>
        )}

        {projects && projects.length > 0 && visible.length === 0 && (
          <div className="rcard" style={{ margin: "0 16px", display: "grid", gap: 10, justifyItems: "start" }}>
            <h3 className="disp">Aucun projet ne correspond</h3>
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="btn out"
            >
              <FxIcon name="x" size={18} />
              Effacer les filtres
            </button>
          </div>
        )}

        <div className="dn-proj-grid">
          {visible.map(({ project: p }) => {
            const match = candidate ? compatibility(candidate, demandOf(p)) : null;
            const spec = stageSpec(p.stage);
            const tone = toneFor(p.id);

            return (
              <article key={p.id} className="dn-proj">
                <Link
                  href={`/projects/${p.id}`}
                  className="dn-proj-top"
                  style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}
                >
                  <span className="dn-proj-meta">
                    {p.created_by === profile?.id ? <span>Ton projet</span> : null}
                    <span>{spec.label}</span>
                    {p.language && <span>{p.language}</span>}
                    <time>{timeAgo(p.created_at)}</time>
                  </span>
                  <b>{p.name}</b>
                  {p.description && <span className="dn-proj-desc">{p.description}</span>}
                </Link>

                {p.seeking && (p.demand_languages.length > 0 || p.demand_roles.length > 0) && (
                  <div className="dn-proj-want">
                    <span className="meta">Cherche</span>
                    {p.demand_roles.map((r) => (
                      <span key={`dr-${r}`} className="chip">{roleLabel(r)}</span>
                    ))}
                    {p.demand_languages.map((l) => (
                      <span key={`dl-${l}`} className="chip">{l}</span>
                    ))}
                  </div>
                )}

                {/* Le pied n'existe que s'il porte quelque chose : il laissait
                    une bande vide sous ses propres projets. */}
                {p.seeking && (match || p.created_by !== profile?.id) ? <div className="dn-proj-foot">
                  {match ? (
                    <CompatibilityBadge score={match.score} tone={match.verdict.tone} label={match.verdict.label} />
                  ) : <span />}
                  <ApplyAction
                    seeking={p.seeking}
                    mine={p.created_by === profile?.id}
                    onClick={() => {
                      setApplyTo(p);
                      setApplyRole(p.demand_roles[0] ?? "developpement");
                      setApplyMessage("");
                    }}
                  />
                </div> : null}
              </article>
            );
          })}
        </div>
      </div>

      {/* ── Nouveau projet ──
          Le nom suffit à créer un dépôt fonctionnel. Le stade et ce que le
          projet cherche se déclarent ici parce que sans eux il n'entre dans
          aucun filtre et n'a de compatibilité avec personne : publier un
          projet muet, c'est le publier pour rien. */}
      <Sheet open={open} onClose={() => setOpen(false)} title="Nouveau projet">
        <label htmlFor="proj-name" className="prompt-label mb-1.5 block text-chalk-2">
          nom du projet
        </label>
        <input
          id="proj-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="registre-cooperatives"
          ref={focusOnMount}
          className="mb-4 h-(--h-input) w-full rounded-(--radius-input)
            border border-line-3 bg-surface px-3.5 text-15 shadow-sh-1
            transition-[transform,box-shadow] duration-(--d-base)
            ease-(--ease-spring) placeholder:text-chalk-4"
        />

        <label htmlFor="proj-desc" className="prompt-label mb-1.5 block text-chalk-2">
          description <span className="text-chalk-4">(facultatif)</span>
        </label>
        <textarea
          id="proj-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          placeholder="À quoi sert ce projet ?"
          className="mb-4 w-full rounded-(--radius-input) border border-line-3
            bg-surface px-3.5 py-3 text-15 shadow-sh-1
            transition-[transform,box-shadow] placeholder:text-chalk-4"
        />

        <div className="mb-4 grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="proj-lang" className="prompt-label mb-1.5 block text-chalk-2">
              langage principal
            </label>
            <input
              id="proj-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="Python"
              className="h-(--h-input) w-full rounded-(--radius-input)
                border border-line-3 bg-surface px-3.5 text-15 shadow-sh-1
                placeholder:text-chalk-4"
            />
          </div>
          <div>
            <label htmlFor="proj-stage" className="prompt-label mb-1.5 block text-chalk-2">
              stade
            </label>
            <select
              id="proj-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as ProjectStage)}
              className="h-(--h-input) w-full rounded-(--radius-input)
                border border-line-3 bg-surface px-3 text-15 shadow-sh-1"
            >
              {PROJECT_STAGES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        <span className="mb-1.5 block prompt-label text-chalk-2">recherche des membres</span>
        <label className="mb-4 flex items-center gap-2.5 text-13 text-chalk-2">
          <input
            type="checkbox"
            checked={seeking}
            onChange={(e) => setSeeking(e.target.checked)}
            className="size-4 accent-(--color-signal)"
          />
          Ce projet recrute.
        </label>

        {seeking && (
          <>
            <label htmlFor="proj-demand-langs" className="prompt-label mb-1.5 block text-chalk-2">
              langages recherchés <span className="text-chalk-4">— séparés par des virgules</span>
            </label>
            <input
              id="proj-demand-langs"
              value={demandLanguages}
              onChange={(e) => setDemandLanguages(e.target.value)}
              placeholder="Python, SQL"
              className="mb-4 h-(--h-input) w-full rounded-(--radius-input)
                border border-line-3 bg-surface px-3.5 text-15 shadow-sh-1
                placeholder:text-chalk-4"
            />

            <span className="mb-1.5 block prompt-label text-chalk-2">rôles recherchés</span>
            <div className="mb-5 flex flex-wrap gap-1.5">
              {SEEKING_ROLES.map((r) => {
                const on = demandRoles.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      setDemandRoles((prev) =>
                        on ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                      )
                    }
                    className={`mo-press rounded-(--radius-chip) border px-2.5 py-1 text-12 transition-colors
                      ${on
                        ? "border-signal bg-signal/15 text-signal-d"
                        : "border-line-2 text-chalk-3 hover:border-signal"}`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mo-press h-(--h-tap) flex-1 rounded-(--radius-input)
              border border-transparent text-13 font-bold text-chalk-2
              transition-colors hover:bg-surface-2 hover:text-chalk"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="mo-press flex h-(--h-tap) flex-1 items-center justify-center gap-2
              rounded-(--radius-input) border border-signal bg-signal
              text-13 font-bold text-void shadow-sh-2 disabled:opacity-40"
          >
            Créer le projet
          </button>
        </div>
      </Sheet>

      {/* ── Postuler ──
          Une candidature dit **quel rôle** on vient tenir et **un mot** :
          c'est ce que le mainteneur lit pour décider, et ce qui distingue
          une candidature d'un clic. */}
      <Sheet
        open={applyTo !== null}
        onClose={() => setApplyTo(null)}
        title={applyTo ? `Postuler — ${applyTo.name}` : "Postuler"}
      >
        {applyTo && (
          <>
            <p className="mb-4 text-sm leading-relaxed text-chalk-2">
              {applyTo.demand_languages.length > 0 || applyTo.demand_roles.length > 0
                ? "Ce projet cherche : " +
                  [...applyTo.demand_languages, ...applyTo.demand_roles.map(roleLabel)].join(", ")
                : "Recrute, sans rôle précisé."}
            </p>

            <label htmlFor="apply-role" className="prompt-label mb-1.5 block text-chalk-2">
              rôle visé
            </label>
            <select
              id="apply-role"
              value={applyRole}
              onChange={(e) => setApplyRole(e.target.value)}
              className="mb-4 h-(--h-input) w-full rounded-(--radius-input)
                border border-line-3 bg-surface px-3 text-15 shadow-sh-1"
            >
              {(applyTo.demand_roles.length > 0
                ? applyTo.demand_roles
                : SEEKING_ROLES.map((r) => r.id)
              ).map((r) => (
                <option key={r} value={r}>{roleLabel(r)}</option>
              ))}
            </select>

            <label htmlFor="apply-message" className="prompt-label mb-1.5 block text-chalk-2">
              message
            </label>
            <textarea
              id="apply-message"
              value={applyMessage}
              onChange={(e) => setApplyMessage(e.target.value)}
              rows={3}
              placeholder="Présente-toi et dis pourquoi tu veux participer."
              className="mb-5 w-full rounded-(--radius-input) border border-line-3
                bg-surface px-3.5 py-3 text-15 shadow-sh-1
                placeholder:text-chalk-4"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setApplyTo(null)}
                className="mo-press h-(--h-tap) flex-1 rounded-(--radius-input)
                  border border-transparent text-13 font-bold text-chalk-2
                  transition-colors hover:bg-surface-2 hover:text-chalk"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={submitApplication}
                disabled={applying}
                className="mo-press flex h-(--h-tap) flex-1 items-center justify-center gap-2
                  rounded-(--radius-input) border border-signal bg-signal
                  text-13 font-bold text-void shadow-sh-2 disabled:opacity-40"
              >
                <Icon name="send" size={14} strokeWidth={2} />
                Envoyer
              </button>
            </div>
          </>
        )}
      </Sheet>
    </AppShell>
  );
}


/* ------------------------------------------------------------------ */
/* Compatibilité                                                       */
/* ------------------------------------------------------------------ */

/**
 * L'action d'une carte de projet, toujours présente.
 *
 * Trois états, un seul emplacement : postuler, ou la raison pour laquelle
 * on ne peut pas. Un bouton qui disparaît laisse un blanc que le visiteur
 * interprète comme « carte mal chargée » ; un bouton désactivé avec son
 * motif lui répond sans qu'il ait à chercher.
 */
